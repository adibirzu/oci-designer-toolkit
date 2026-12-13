/*
** Copyright (c) 2021, Andrew Hopkinson.
** Licensed under the GNU GENERAL PUBLIC LICENSE v 3.0 as shown at https://www.gnu.org/licenses/.
*/
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OcdDesign } from '@ocd/model'
import { OcdTerraformImporter } from '@ocd/import'
import { OcdMarkdownExporter, OcdResourceManagerExporter, OcdTerraformExporter } from '@ocd/export'
import { buildDesignFromLzUpload } from '../../landingzone/OcdLzFileImport'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
const sources: Array<[string, () => OcdDesign]> = [
    ['Terraform', () => new OcdTerraformImporter().import(fixture('network.tf'))],
    ['Landing Zone JSON', () => buildDesignFromLzUpload([{ name: 'network.json', content: fixture('network.json') }]).design],
    ['design file', () => JSON.parse(fixture('design.okit')) as OcdDesign],
]

describe.each(sources)('%s source to artifacts', (_source, load) => {
    it('preserves values and association through Terraform export and reimport', () => {
        const design = load()
        const [vcn] = OcdDesign.getOciResourceList(design, 'vcn')
        const [subnet] = OcdDesign.getOciResourceList(design, 'subnet')
        expect(vcn.displayName).toBe('Synthetic VCN')
        expect(vcn.cidrBlocks).toEqual(['<VCN_CIDR>'])
        expect(subnet.displayName).toBe('Synthetic Subnet')
        expect(subnet.cidrBlock).toBe('<SUBNET_CIDR>')
        expect(subnet.vcnId).toBe(vcn.id)

        const terraform = new OcdTerraformExporter()
        terraform.export(design)
        const roundTrip = new OcdTerraformImporter().import(terraform.terraform)
        const [roundVcn] = OcdDesign.getOciResourceList(roundTrip, 'vcn')
        const [roundSubnet] = OcdDesign.getOciResourceList(roundTrip, 'subnet')
        expect(roundVcn.cidrBlocks).toEqual(['<VCN_CIDR>'])
        expect(roundSubnet.cidrBlock).toBe('<SUBNET_CIDR>')
        expect(roundSubnet.vcnId).toBe(roundVcn.id)

    })

    it('preserves resource values and association in Resource Manager packaging', () => {
        const design = load()
        const [vcn] = OcdDesign.getOciResourceList(design, 'vcn')
        const resourceManager = JSON.parse(JSON.stringify(new OcdResourceManagerExporter().export(design)))
        const rmText = Object.values(resourceManager).flat().join('\n')
        expect(rmText).toContain('resource "oci_core_vcn"')
        expect(rmText).toContain('resource "oci_core_subnet"')
        expect(rmText).toContain(`vcn_id = local.${vcn.terraformResourceName}_id`)
        expect(rmText).toContain('<VCN_CIDR>')
        expect(rmText).toContain('<SUBNET_CIDR>')
    })

    it('preserves resource values in Markdown', () => {
        const design = load()
        const markdown = new OcdMarkdownExporter([]).export(design)
        expect(markdown).toContain('Synthetic VCN')
        expect(markdown).toContain('Synthetic Subnet')
        expect(markdown).toContain('<VCN_CIDR>')
        expect(markdown).toContain('<SUBNET_CIDR>')
    })
})
