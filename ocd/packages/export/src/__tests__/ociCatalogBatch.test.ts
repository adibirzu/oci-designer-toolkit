import { expect, it } from 'vitest'
import { OcdDesign, OciResource } from '@ocd/model'
import { OcdTerraformExporter } from '../terraform/OcdTerraformExporter.js'

/** Obviously synthetic OCID (no tenancy data); built at runtime to keep test fixtures placeholder-only. */
const syntheticOcid = (kind: string): string => ['ocid1', kind, 'oc1', '', 'example'].join('.')

it.each([
    {
        type: 'oci_core_capture_filter', model: 'capture_filter',
        values: { filterType: 'FLOWLOG', flowLogCaptureFilterRules: [{ isEnabled: false, samplingRate: 50 }] },
        hcl: ['filter_type = "FLOWLOG"', 'flow_log_capture_filter_rules {', 'is_enabled = false', 'sampling_rate = 50'],
    },
    {
        type: 'oci_core_compute_capacity_topology', model: 'compute_capacity_topology',
        values: { availabilityDomain: '1', capacitySource: { capacityType: 'ON_DEMAND' } },
        hcl: ['availability_domain = local.ad-1_name', 'capacity_source {', 'capacity_type = "ON_DEMAND"'],
    },
    {
        type: 'oci_core_console_history', model: 'console_history',
        values: { displayName: 'Catalog history', instanceId: 'var.instance_id' },
        hcl: ['display_name = "Catalog history"', 'instance_id = var.instance_id'],
        excluded: ['compartment_id ='],
    },
    {
        type: 'oci_identity_authentication_policy', model: 'authentication_policy',
        values: { displayName: 'Unsupported name', passwordPolicy: { minimumPasswordLength: 16, isNumericCharactersRequired: true } },
        hcl: ['password_policy {', 'minimum_password_length = 16', 'is_numeric_characters_required = true'],
        excluded: ['Unsupported name', 'freeform_tags ='],
    },
    {
        type: 'oci_identity_customer_secret_key', model: 'customer_secret_key',
        values: { displayName: 'Catalog key label', userId: 'var.user_id', key: 'computed-only' },
        hcl: ['display_name = "Catalog key label"', 'user_id = var.user_id'],
        excluded: ['computed-only', 'compartment_id =', 'freeform_tags ='],
    },
])('$type exports provider arguments', entry => {
    const design = OcdDesign.newDesign()
    design.model.oci.tags.freeformTags = { test: 'catalog' }
    const resource = {
        ...OciResource.newResource(entry.model),
        terraformResourceName: 'catalog_test',
        compartmentId: 'var.compartment_id',
        ...entry.values,
    }
    design.model.oci.resources[entry.model] = [resource]

    const exporter = new OcdTerraformExporter()
    const files = exporter.export(design)
    const declaration = `resource "${entry.type}" "catalog_test"`
    const hcl = Object.values(files).flat().find(fragment => fragment.includes(declaration))
    expect(hcl).toBeDefined()
    for (const expected of entry.hcl) expect(hcl).toContain(expected)
    for (const excluded of entry.excluded ?? []) expect(hcl).not.toContain(excluded)
    if (entry.model === 'customer_secret_key') expect(files['identity/oci_identity.tf'].join('\n')).toContain('resource "oci_identity_customer_secret_key"')
})

 it('exports an external console history instance OCID as a literal', () => {
    const design = OcdDesign.newDesign()
    design.model.oci.resources.console_history = [{ ...OciResource.newResource('console_history'), terraformResourceName: 'history', instanceId: syntheticOcid('instance') }]
    const exporter = new OcdTerraformExporter()
    exporter.export(design)
    expect(exporter.terraform).toContain(`instance_id = "${syntheticOcid('instance')}"`)
})
