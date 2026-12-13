import { expect, it } from 'vitest'
import { OcdDesign } from '@ocd/model'
import { OcdTerraformExporter } from '@ocd/export'
import { OcdTerraformImporter } from '../terraform/OcdTerraformImporter.js'

const compartment = `resource "oci_identity_compartment" "catalog_scope" {
    compartment_id = var.parent_compartment
    name = "catalog_scope"
    description = "Catalog test compartment"
}`

const cases = [
    {
        type: 'oci_core_capture_filter',
        model: 'capture_filter',
        args: `compartment_id = oci_identity_compartment.catalog_scope.id
            display_name = "Catalog capture filter"
            filter_type = "VTAP"
            vtap_capture_filter_rules {
                traffic_direction = "INGRESS"
                rule_action = "INCLUDE"
                protocol = "6"
                tcp_options {
                    destination_port_range {
                        min = 443
                        max = 443
                    }
                }
            }
            vtap_capture_filter_rules {
                traffic_direction = "EGRESS"
                rule_action = "EXCLUDE"
                protocol = "1"
                icmp_options {
                    type = 0
                    code = 0
                }
            }`,
        editable: {
            displayName: 'Catalog capture filter',
            filterType: 'VTAP',
            vtapCaptureFilterRules: [
                { trafficDirection: 'INGRESS', ruleAction: 'INCLUDE', protocol: '6', tcpOptions: { destinationPortRange: { min: 443, max: 443 } } },
                { trafficDirection: 'EGRESS', ruleAction: 'EXCLUDE', protocol: '1', icmpOptions: { type: 0, code: 0 } },
            ],
        },
        references: { compartmentId: 'compartment' },
    },
    {
        type: 'oci_core_compute_capacity_topology',
        model: 'compute_capacity_topology',
        args: `compartment_id = oci_identity_compartment.catalog_scope.id
            display_name = "Catalog topology"
            availability_domain = var.topology_ad
            capacity_source {
                capacity_type = "ON_DEMAND"
                compartment_id = oci_identity_compartment.catalog_scope.id
            }`,
        editable: { displayName: 'Catalog topology', availabilityDomain: 'var.topology_ad', capacitySource: { capacityType: 'ON_DEMAND' } },
        references: { compartmentId: 'compartment', 'capacitySource.compartmentId': 'compartment' },
    },
    {
        type: 'oci_core_console_history',
        model: 'console_history',
        dependency: `resource "oci_core_instance" "catalog_instance" {
            compartment_id = oci_identity_compartment.catalog_scope.id
            availability_domain = "TEST-AD"
            shape = "TEST-SHAPE"
        }`,
        args: `display_name = "Catalog history"
            instance_id = oci_core_instance.catalog_instance.id`,
        editable: { displayName: 'Catalog history' },
        references: { instanceId: 'instance' },
    },
    {
        type: 'oci_identity_authentication_policy',
        model: 'authentication_policy',
        dependency: `resource "oci_identity_network_source" "catalog_source" {
            compartment_id = oci_identity_compartment.catalog_scope.id
            name = "catalog_source"
        }`,
        args: `compartment_id = oci_identity_compartment.catalog_scope.id
            network_policy {
                network_source_ids = [oci_identity_network_source.catalog_source.id]
            }
            password_policy {
                minimum_password_length = 16
                is_username_containment_allowed = false
                is_numeric_characters_required = true
            }`,
        editable: {
            passwordPolicy: { minimumPasswordLength: 16, isUsernameContainmentAllowed: false, isNumericCharactersRequired: true },
        },
        references: { compartmentId: 'compartment', 'networkPolicy.networkSourceIds.0': 'network_source' },
    },
    {
        type: 'oci_identity_customer_secret_key',
        model: 'customer_secret_key',
        dependency: `resource "oci_identity_user" "catalog_user" {
            compartment_id = oci_identity_compartment.catalog_scope.id
            name = "catalog_user"
            description = "Catalog test user"
        }`,
        args: `display_name = "Catalog key label"
            user_id = oci_identity_user.catalog_user.id`,
        editable: { displayName: 'Catalog key label' },
        references: { userId: 'user' },
    },
] as const

it.each(cases)('$type preserves editable values and references through a Terraform round-trip', entry => {
    const terraform = `
        ${compartment}
        ${'dependency' in entry ? entry.dependency : ''}
        resource "${entry.type}" "catalog_test" {
            ${entry.args}
        }`
    const checkResource = (design: OcdDesign) => {
        const resources = OcdDesign.getOciResourceList(design, entry.model)
        expect(resources).toHaveLength(1)
        expect(resources[0]).toMatchObject(entry.editable)
        for (const [path, target] of Object.entries(entry.references)) {
            const targets = OcdDesign.getOciResourceList(design, target)
                .filter(resource => target !== 'compartment' || resource.terraformResourceName === 'catalog_scope')
            expect(targets).toHaveLength(1)
            expect(resources[0]).toHaveProperty(path, targets[0].id)
        }
    }

    const design = new OcdTerraformImporter().import(terraform)
    checkResource(design)
    design.metadata.separateIdentity = false
    const exporter = new OcdTerraformExporter()
    exporter.export(design)
    expect(exporter.terraform).toContain(`resource "${entry.type}" "catalog_test"`)
    checkResource(new OcdTerraformImporter().import(exporter.terraform))
})
