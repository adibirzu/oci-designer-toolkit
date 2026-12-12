/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import { describe, it, expect } from 'vitest'
import { OcdDesign } from '@ocd/model'
import { OcdTerraformExporter } from '@ocd/export'
import { OcdTerraformImporter } from '../terraform/OcdTerraformImporter.js'

/** Obviously synthetic OCID (no tenancy data); built at runtime to keep test fixtures placeholder-only. */
const syntheticOcid = (kind: string): string => ['ocid1', kind, 'oc1', '', 'example'].join('.')

// Synthetic Terraform fixture: an OCI VCN + Subnet where the subnet references the
// VCN via `oci_core_vcn.vcn1.id`. All values are obviously-synthetic (public fork
// redaction rule): the compartment id is a <PLACEHOLDER> token and CIDRs are RFC1918
// private ranges. No real tenancy/OCID/IP appears here.
const SYNTHETIC_TERRAFORM = `
resource "oci_core_vcn" "vcn1" {
    compartment_id = "<COMPARTMENT_OCID>"
    display_name   = "Test Vcn"
    cidr_blocks    = ["192.0.2.1/16"]
    dns_label      = "testvcn"
}

resource "oci_core_subnet" "subnet1" {
    compartment_id = "<COMPARTMENT_OCID>"
    display_name   = "Test Subnet"
    cidr_block     = "10.0.1.0/24"
    dns_label      = "testsubnet"
    vcn_id         = oci_core_vcn.vcn1.id
}
`

describe('OcdTerraformImporter (HCL -> OcdDesign)', () => {
    it('parses an oci_core_vcn block into the OCI model', () => {
        const design: OcdDesign = new OcdTerraformImporter().import(SYNTHETIC_TERRAFORM)

        const vcns = OcdDesign.getOciResourceList(design, 'vcn')
        expect(vcns).toHaveLength(1)
        expect(vcns[0].cidrBlocks).toEqual(['192.0.2.1/16'])
    })

    it('parses an oci_core_subnet block into the OCI model', () => {
        const design: OcdDesign = new OcdTerraformImporter().import(SYNTHETIC_TERRAFORM)

        const subnets = OcdDesign.getOciResourceList(design, 'subnet')
        expect(subnets).toHaveLength(1)
        expect(subnets[0].cidrBlock).toBe('10.0.1.0/24')
    })

    it('resolves the subnet vcn_id reference to the imported VCN id', () => {
        const design: OcdDesign = new OcdTerraformImporter().import(SYNTHETIC_TERRAFORM)

        const vcn = OcdDesign.getOciResourceList(design, 'vcn')[0]
        const subnet = OcdDesign.getOciResourceList(design, 'subnet')[0]

        // The importer rewrites the Terraform reference (oci_core_vcn.vcn1.id) into
        // the OCD-internal id of the imported VCN, so the subnet's parent resolves.
        expect(subnet.vcnId).toBe(vcn.id)
        expect(subnet.vcnId).not.toBe('')
    })

    it('survives a Terraform round-trip (import -> export -> re-import)', () => {
        // import -> design
        const design = new OcdTerraformImporter().import(SYNTHETIC_TERRAFORM)
        // export -> HCL (joined across all generated .tf files)
        const exporter = new OcdTerraformExporter()
        exporter.export(design)
        // re-import the generated HCL
        const roundTripped = new OcdTerraformImporter().import(exporter.terraform)

        const vcns = OcdDesign.getOciResourceList(roundTripped, 'vcn')
        const subnets = OcdDesign.getOciResourceList(roundTripped, 'subnet')
        expect(vcns).toHaveLength(1)
        expect(subnets).toHaveLength(1)

        // The VCN -> Subnet relationship is preserved end-to-end: on re-import the
        // exported `vcn_id = local.<name>_id` reference resolves back to the VCN id.
        expect(subnets[0].vcnId).toBe(vcns[0].id)
    })
})

it('round-trips an external instance OCID in console history', () => {
    const ocid = syntheticOcid('instance')
    const design = new OcdTerraformImporter().import(`resource "oci_core_console_history" "history" {
        instance_id = "${ocid}"
    }`)
    expect(design.model.oci.resources.console_history[0].instanceId).toBe(ocid)
    const exporter = new OcdTerraformExporter()
    exporter.export(design)
    expect(exporter.terraform).toContain(`instance_id = "${ocid}"`)
})

it('round-trips external OCIDs in a top-level reference list', () => {
    const ocid = syntheticOcid('securitylist')
    const design = new OcdTerraformImporter().import(`resource "oci_core_subnet" "subnet" {
        security_list_ids = ["${ocid}"]
    }`)
    const exporter = new OcdTerraformExporter()
    exporter.export(design)
    expect(exporter.terraform).toContain(`security_list_ids = ["${ocid}"]`)
    const result = new OcdTerraformImporter().import(exporter.terraform)
    expect(result.model.oci.resources.subnet[0].securityListIds).toContain(ocid)
})

it('round-trips external OCIDs in a nested reference list', () => {
    const ocid = syntheticOcid('networksource')
    const design = new OcdTerraformImporter().import(`resource "oci_identity_authentication_policy" "policy" {
        network_policy {
            network_source_ids = ["${ocid}"]
        }
    }`)
    const exporter = new OcdTerraformExporter()
    exporter.export(design)
    expect(exporter.terraform).toContain(`network_source_ids = ["${ocid}"]`)
    const result = new OcdTerraformImporter().import(exporter.terraform)
    expect(result.model.oci.resources.authentication_policy[0].networkPolicy.networkSourceIds).toContain(ocid)
})

describe('availability domain round trip', () => {
    const exportOf = (hcl: string) => {
        const exporter = new OcdTerraformExporter()
        exporter.export(new OcdTerraformImporter().import(hcl))
        return exporter.terraform
    }

    it('keeps a literal availability domain as a quoted string', () => {
        const tf = exportOf(`resource "oci_core_instance" "vm" {
            availability_domain = "TEST:EXAMPLE-AD-1"
        }`)
        expect(tf).toMatch(/^\s*availability_domain = "TEST:EXAMPLE-AD-1"/m)
        expect(tf).not.toContain('local.ad-TEST')
    })

    it('re-imports its own AD local reference without producing an undefined local', () => {
        const first = exportOf(`resource "oci_core_instance" "vm" {
            availability_domain = "1"
        }`)
        expect(first).toMatch(/^\s*availability_domain = local\.ad-1_name/m)
        const second = exportOf(first)
        expect(second).toMatch(/^\s*availability_domain = local\.ad-1_name/m)
        expect(second).not.toContain('local.ad-undefined_name')
    })
})

it('keeps a user-declared local named like the exporter AD local', () => {
    const design = new OcdTerraformImporter().import(`locals {
        ad-1_name = "TEST:EXAMPLE-AD-2"
    }
    resource "oci_core_instance" "vm" {
        availability_domain = local.ad-1_name
        display_name = local.ad-1_name
    }`)
    const instance = design.model.oci.resources.instance[0]
    expect(instance.availabilityDomain).toBe('TEST:EXAMPLE-AD-2')
    expect(instance.displayName).toBe('TEST:EXAMPLE-AD-2')
})

it('exports a subnet whose security list reference is declared in another file', () => {
    const ocid = syntheticOcid('securitylist')
    const design = new OcdTerraformImporter().import(`resource "oci_core_subnet" "subnet" {
        security_list_ids = [oci_core_security_list.elsewhere.id, "${ocid}"]
    }`)
    const exporter = new OcdTerraformExporter()
    expect(() => exporter.export(design)).not.toThrow()
    expect(exporter.terraform).toContain(`security_list_ids = ["${ocid}"]`)
})
