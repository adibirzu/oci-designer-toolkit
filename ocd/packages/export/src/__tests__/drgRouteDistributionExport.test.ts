/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OcdDesign, OciModelResources } from '@ocd/model'
import { OcdResourceManagerExporter } from '../resourcemanager/OcdResourceManagerExporter.js'
import { OcdTerraformExporter } from '../terraform/OcdTerraformExporter.js'

const statementFile = 'oci_unspecified.tf'
const syntheticAttachmentId = ['ocid1', 'drgattachment', 'oc1', '', 'synthetic'].join('.')
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
    .replace('<SYNTHETIC_DRG_ATTACHMENT_ID>', syntheticAttachmentId)

const buildDesign = () => {
    const design = OcdDesign.newDesign()
    design.metadata.separateIdentity = false
    const statement = OciModelResources.OciDrgRouteDistributionStatement.newResource()
    statement.terraformResourceName = 'accept_attachment'
    statement.drgRouteDistributionId = 'var.distribution_id'
    statement.action = 'ACCEPT'
    statement.priority = 10
    statement.matchCriteria = { matchType: 'DRG_ATTACHMENT_ID', drgAttachmentId: syntheticAttachmentId }
    design.model.oci.resources.drg_route_distribution_statement = [statement]
    return { design, statement }
}

describe('DRG route distribution export', () => {
    it('matches the HCL golden for an external attachment ID', () => {
        const { design } = buildDesign()
        const files = new OcdTerraformExporter().export(design)
        expect(files[statementFile].slice(1).join('\n').replace(/[ \t]+$/gm, '').trim()).toBe(
            fixture('drg-route-distribution-statement.tf').trim(),
        )
    })

    it('matches the Resource Manager JSON package entry for the statement', () => {
        const { design } = buildDesign()
        const files = new OcdResourceManagerExporter().export(design)
        expect(JSON.stringify({ [statementFile]: files[statementFile] }, null, 2) + '\n').toBe(
            fixture('drg-route-distribution-statement.rm.json'),
        )
    })

    it('emits an attachment type and an in-design distribution reference', () => {
        const { design, statement } = buildDesign()
        const distribution = OciModelResources.OciDrgRouteDistribution.newResource()
        distribution.terraformResourceName = 'test_distribution'
        distribution.displayName = 'Test Distribution'
        distribution.distributionType = 'IMPORT'
        distribution.drgId = 'var.drg_id'
        design.model.oci.resources.drg_route_distribution = [distribution]
        statement.drgRouteDistributionId = distribution.id
        statement.matchCriteria = { matchType: 'DRG_ATTACHMENT_TYPE', attachmentType: 'VCN' }

        const files = new OcdTerraformExporter().export(design)
        const hcl = files[statementFile].join('\n')
        expect(hcl).toContain('drg_route_distribution_id = local.test_distribution_id')
        expect(hcl).toContain('attachment_type = "VCN"')
        expect(hcl).toContain('match_type = "DRG_ATTACHMENT_TYPE"')
        expect(hcl).not.toContain('compartment_id = ')
    })

    it('retains the local reference for an attachment in the design', () => {
        const { design, statement } = buildDesign()
        const attachment = OciModelResources.OciDrgAttachment.newResource()
        attachment.terraformResourceName = 'test_attachment'
        design.model.oci.resources.drg_attachment = [attachment]
        statement.matchCriteria = { matchType: 'DRG_ATTACHMENT_ID', drgAttachmentId: attachment.id }

        const files = new OcdTerraformExporter().export(design)
        expect(files[statementFile].join('\n')).toContain('drg_attachment_id = local.test_attachment_id')
    })

    it('retains a Terraform variable reference for an external attachment', () => {
        const { design, statement } = buildDesign()
        statement.matchCriteria = { matchType: 'DRG_ATTACHMENT_ID', drgAttachmentId: 'var.attachment_id' }

        const files = new OcdTerraformExporter().export(design)
        expect(files[statementFile].join('\n')).toContain('drg_attachment_id = var.attachment_id')
    })

    it('emits MATCH_ALL without an attachment filter', () => {
        const { design, statement } = buildDesign()
        statement.matchCriteria = { matchType: 'MATCH_ALL' }

        const files = new OcdTerraformExporter().export(design)
        expect(files[statementFile].join('\n')).toMatch(/match_criteria \{\s*match_type = "MATCH_ALL"\s*\}/)
    })

    describe.each([OcdTerraformExporter, OcdResourceManagerExporter])('%s', Exporter => {
        it.each([
            [undefined, 'match_criteria'],
            [{ attachmentType: 'VCN' }, 'match_criteria.match_type'],
            [{ matchType: 'UNKNOWN' }, 'match_criteria.match_type'],
            [{ matchType: 'MATCH_ALL', attachmentType: 'VCN' }, 'match_criteria.attachment_type'],
            [{ matchType: 'DRG_ATTACHMENT_TYPE' }, 'match_criteria.attachment_type'],
            [{ matchType: 'DRG_ATTACHMENT_TYPE', attachmentType: 'UNKNOWN' }, 'match_criteria.attachment_type'],
            [{ matchType: 'DRG_ATTACHMENT_ID', drgAttachmentId: 'var.attachment_id', attachmentType: 'VCN' }, 'match_criteria.attachment_type'],
            [{ matchType: 'DRG_ATTACHMENT_ID', drgAttachmentId: 'missing-attachment' }, 'match_criteria.drg_attachment_id'],
        ] as const)('rejects %j and preserves the previous artifact', (matchCriteria, path) => {
            const exporter = new Exporter()
            const { design, statement } = buildDesign()
            const previousFiles = exporter.export(design)
            const previousPackage = JSON.stringify(previousFiles)
            const previousHcl = exporter.terraform
            statement.matchCriteria = matchCriteria

            expect(() => exporter.export(design)).toThrow(`oci_core_drg_route_distribution_statement.accept_attachment.${path}:`)
            expect(exporter.terraform).toBe(previousHcl)
            expect(JSON.stringify(previousFiles)).toBe(previousPackage)
        })
    })
})
