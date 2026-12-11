/*
** Copyright (c) 2021, Andrew Hopkinson.
** Licensed under the GNU GENERAL PUBLIC LICENSE v 3.0 as shown at https://www.gnu.org/licenses/.
*/

import { describe, expect, it } from 'vitest'
import { OcdDesign } from '@ocd/model'
import { OcdTerraformExporter } from '@ocd/export'
import { OcdTerraformImporter } from '@ocd/import'
import { applyCrossTenancyHubSpokeOverlay, LZ_CROSSTENANCY_HUBSPOKE_ENABLED_KEY } from '../../OcdLzCrossTenancyHubSpoke'
import { findTemplate, ocdArchitectureTemplates } from '../OcdArchitectureTemplates'

function ociList(design: OcdDesign, key: string): Record<string, unknown>[] {
    return (design.model.oci.resources?.[key] ?? []) as Record<string, unknown>[]
}

describe('OcdArchitectureTemplates', () => {
    it('every registered template builds a non-empty design with a title', () => {
        for (const template of ocdArchitectureTemplates) {
            const design = template.build()
            expect(design.metadata.title, `${template.id} title`).toBeTruthy()
            expect(Object.keys(design.model.oci.resources).length, `${template.id} resources`).toBeGreaterThan(0)
        }
    })

    describe('cross-tenancy-hub-spoke template', () => {
        it('is registered and discoverable by id', () => {
            const template = findTemplate('cross-tenancy-hub-spoke')
            expect(template).toBeDefined()
            expect(template?.tags).toContain('cross-tenancy')
        })

        it('builds the symmetric two-tenancy DRG + RPC topology', () => {
            const design = findTemplate('cross-tenancy-hub-spoke')!.build()
            // Two DRGs (hub + peer) and the RPC pair.
            expect(ociList(design, 'drg')).toHaveLength(2)
            expect(ociList(design, 'remote_peering_connection')).toHaveLength(2)
            expect(ociList(design, 'vcn')).toHaveLength(2)
            expect(ociList(design, 'drg_attachment').length).toBeGreaterThanOrEqual(2)
        })

        it('expresses cross-tenancy via peerTenancyId on the RPCs', () => {
            const design = findTemplate('cross-tenancy-hub-spoke')!.build()
            const rpcs = ociList(design, 'remote_peering_connection')
            const peerTenancies = rpcs.map((r) => r.peerTenancyId)
            expect(peerTenancies).toContain('<peer-tenancy-ocid>')
            expect(peerTenancies).toContain('<hub-tenancy-ocid>')
        })
    })

    describe('connected landing zone template', () => {
        it('starts from a connected hub-and-spoke foundation with platform add-ons', () => {
            const template = findTemplate('connected-landing-zone')
            expect(template).toBeDefined()
            expect(template?.tags).toEqual(expect.arrayContaining(['landing-zone', 'hub-spoke', 'oke', 'observability']))

            const design = template!.build()
            expect(ociList(design, 'vcn').length).toBeGreaterThanOrEqual(3)
            expect(ociList(design, 'drg_attachment').length).toBeGreaterThanOrEqual(2)
            expect(ociList(design, 'oke_cluster')).toHaveLength(1)
            expect(ociList(design, 'autonomous_database')).toHaveLength(1)
            expect(ociList(design, 'opsi_database_insight')[0]?.databaseId).toBeTruthy()
            expect(design.userDefined?.lzOrigin).toBe(true)
            expect(design.userDefined?.lzOkeNativeEnabled).toBe(true)
            expect(design.userDefined?.lzObservabilityEnabled).toBe(true)
            expect(design.userDefined?.lzIamBlueprintEnabled).toBe(true)
        })
    })

    it('places every subnet inside its VCN CIDR range', () => {
        const toInt = (ip: string) => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0)
        const range = (cidr: string) => {
            const [ip, bits] = cidr.split('/')
            const size = 2 ** (32 - Number(bits))
            const start = Math.floor(toInt(ip) / size) * size
            return { start, end: start + size - 1, aligned: toInt(ip) === start }
        }
        for (const template of ocdArchitectureTemplates) {
            const design = template.build()
            const vcns = ociList(design, 'vcn')
            for (const subnet of ociList(design, 'subnet')) {
                const vcn = vcns.find((v) => v.id === subnet.vcnId)
                if (!vcn || !subnet.cidrBlock) continue
                const s = range(String(subnet.cidrBlock))
                const ok = (vcn.cidrBlocks as string[]).some((c) => { const v = range(c); return v.aligned && s.start >= v.start && s.end <= v.end })
                expect(ok, `${template.id}: ${subnet.displayName} ${subnet.cidrBlock} not in ${vcn.cidrBlocks}`).toBe(true)
            }
            const subnets = ociList(design, 'subnet').filter((s) => s.cidrBlock)
            subnets.forEach((a, i) => subnets.slice(i + 1).forEach((b) => {
                if (a.vcnId !== b.vcnId) return
                const x = range(String(a.cidrBlock)), y = range(String(b.cidrBlock))
                expect(x.end < y.start || y.end < x.start, `${template.id}: ${a.displayName} ${a.cidrBlock} overlaps ${b.displayName} ${b.cidrBlock}`).toBe(true)
            }))
        }
    })

    it.each(['hub-spoke-network', 'connected-landing-zone'])('%s attaches the hub and every spoke VCN to the DRG with exportable network details', (id) => {
        const design = findTemplate(id)!.build()
        const vcns = ociList(design, 'vcn')
        const attachments = ociList(design, 'drg_attachment')
        const exporter = new OcdTerraformExporter()
        exporter.export(design)
        const blocks = exporter.terraform.split(/(?=resource ")/)
        for (const vcn of vcns.filter((v) => /^(Hub|Spoke-[AB]) VCN$/.test(String(v.displayName)))) {
            const attachment = attachments.find((a) => (a.networkDetails as { ids?: string[] })?.ids?.includes(String(vcn.id)))
            expect(attachment, `${vcn.displayName} attachment`).toBeDefined()
            expect((attachment!.networkDetails as { type: string }).type).toBe('VCN')
            const hcl = blocks.find((block) => block.startsWith('resource "oci_core_drg_attachment"') && block.includes(String(attachment!.displayName)))
            expect(hcl, `${attachment!.displayName} HCL`).toBeDefined()
            expect(hcl).toMatch(/network_details\s*{/)
            expect(hcl).toMatch(/type\s*=\s*"VCN"/)
            // OCI provider: network_details.id is the input; ids is computed-only.
            expect(hcl).toMatch(/\bid\s*=\s*local\.\w+_id/)
            expect(hcl).not.toMatch(/\bids\s*=/)
            // Computed-only provider attributes must not be assigned.
            expect(hcl).not.toMatch(/^\s*(compartment_id|is_cross_tenancy|transport_only_mode)\s*=/m)
        }
    })

    it('gives every template resource a unique Terraform address', () => {
        for (const template of ocdArchitectureTemplates) {
            const names = Object.values(template.build().model.oci.resources).flat().map((r) => (r as { terraformResourceName: string }).terraformResourceName)
            expect(new Set(names).size, template.id).toBe(names.length)
        }
    })

    it('round-trips Connected LZ DRG attachment targets through Terraform export and import', () => {
        const design = findTemplate('connected-landing-zone')!.build()
        const exporter = new OcdTerraformExporter()
        exporter.export(design)
        const reimported = new OcdTerraformImporter().import(exporter.terraform)
        const vcnByName = new Map(ociList(reimported, 'vcn').map((v) => [v.displayName, v.id]))
        const targets = ociList(reimported, 'drg_attachment').map((a) => ({ name: a.displayName, ids: (a.networkDetails as { ids?: string[] })?.ids }))
        expect(targets).toHaveLength(3)
        expect(targets.find((t) => t.name === 'Hub DRG Attachment')?.ids).toEqual([vcnByName.get('Hub VCN')])
        expect(targets.find((t) => t.name === 'Spoke-A DRG Attachment')?.ids).toEqual([vcnByName.get('Spoke-A VCN')])
    })

    it('exports external VCN targets and cross-tenancy attachments with a valid type', () => {
        const design = findTemplate('hub-spoke-network')!.build()
        const external = ociList(design, 'drg_attachment')[0] as { networkDetails: { ids: string[] } }
        external.networkDetails.ids = ['<EXTERNAL_VCN_OCID>']
        design.userDefined = { ...(design.userDefined ?? {}), lzOrigin: true, [LZ_CROSSTENANCY_HUBSPOKE_ENABLED_KEY]: true }
        const exporter = new OcdTerraformExporter()
        exporter.export(applyCrossTenancyHubSpokeOverlay(design))
        const blocks = exporter.terraform.split(/(?=resource ")/).filter((b) => b.startsWith('resource "oci_core_drg_attachment"'))
        expect(blocks.join('\n')).toMatch(/^\s*id\s*=\s*"<EXTERNAL_VCN_OCID>"/m)
        blocks.forEach((block) => expect(block).toMatch(/type\s*=\s*"VCN"/))
        expect(blocks.join('\n')).not.toMatch(/"undefined"/)
    })

    it('exports the Connected LZ OKE cluster and node pool with provider-valid arguments', () => {
        const exporter = new OcdTerraformExporter()
        exporter.export(findTemplate('connected-landing-zone')!.build())
        const blocks = exporter.terraform.split(/(?=resource ")/)
        const cluster = blocks.find((b) => b.startsWith('resource "oci_containerengine_cluster"'))!
        const pool = blocks.find((b) => b.startsWith('resource "oci_containerengine_node_pool"'))!
        expect(cluster).toMatch(/^\s*name\s*=\s*"/m)
        expect(cluster).not.toMatch(/^\s*display_name\s*=/m)
        expect(cluster).toMatch(/^\s*kubernetes_version\s*=\s*var\.oke_kubernetes_version/m)
        expect(pool).toMatch(/^\s*name\s*=\s*"/m)
        expect(exporter.terraform).toMatch(/variable "oke_kubernetes_version"/)
    })
})
