import { describe, expect, it } from 'vitest'
import * as Model from '../provider/oci/resources.js'
import { OciResource } from '../provider/oci/OciResource.js'
import { detachResourceParent } from '../index.js'

describe('detachResourceParent', () => {
    const scalarParents = [
        [Model.OciAutonomousDatabase, 'Subnet', 'subnetId'],
        [Model.OciBastion, 'Subnet', 'targetSubnetId'],
        [Model.OciDatascienceNotebookSession, 'DatascienceProject', 'projectId'],
        [Model.OciDbSystem, 'Subnet', 'subnetId'],
        [Model.OciDhcpOptions, 'Vcn', 'vcnId'],
        [Model.OciDrgAttachment, 'Drg', 'drgId'],
        [Model.OciInternetGateway, 'Vcn', 'vcnId'],
        [Model.OciKey, 'Vault', 'vaultId'],
        [Model.OciLoadBalancerBackend, 'LoadBalancerBackendSet', 'backendSetId', { loadBalancerId: 'load-balancer' }],
        [Model.OciLoadBalancerBackendSet, 'LoadBalancer', 'loadBalancerId'],
        [Model.OciLoadBalancerListener, 'LoadBalancer', 'loadBalancerId'],
        [Model.OciLocalPeeringGateway, 'Vcn', 'vcnId'],
        [Model.OciNatGateway, 'Vcn', 'vcnId'],
        [Model.OciNetworkLoadBalancer, 'Subnet', 'subnetId'],
        [Model.OciNetworkSecurityGroup, 'Vcn', 'vcnId'],
        [Model.OciNetworkSecurityGroupSecurityRule, 'NetworkSecurityGroup', 'networkSecurityGroupId'],
        [Model.OciRouteTable, 'Vcn', 'vcnId'],
        [Model.OciSecret, 'Vault', 'vaultId', { keyId: 'key' }],
        [Model.OciSecurityList, 'Vcn', 'vcnId'],
        [Model.OciServiceGateway, 'Vcn', 'vcnId'],
        [Model.OciSubnet, 'Vcn', 'vcnId'],
        [Model.OciVolumeAttachment, 'Instance', 'instanceId', { volumeId: 'volume' }],
    ] as const

    for (const [model, parentType, field, associations] of scalarParents) {
        const fixture = model.newResource()
        it(`clears only ${fixture.resourceType}.${field}`, () => {
            const parent = { ...OciResource.newResource('parent'), resourceType: parentType, id: 'parent' }
            const resource = Object.freeze({
                ...fixture,
                compartmentId: 'compartment',
                [field]: parent.id,
                routeTableId: 'route-table',
                kmsKeyId: 'key',
                ...associations,
                // An association can point to the same target as the parent.
                relatedId: parent.id,
            })

            const result = detachResourceParent(resource, parent)

            expect(result).toEqual({ status: 'detached', resource: { ...resource, [field]: '' } })
            if (result.status === 'detached') expect(OciResource.getParentId(result.resource)).toBe('compartment')
            expect(resource[field as keyof typeof resource]).toBe(parent.id)
        })
    }

    it('detaches an instance from its primary VNIC subnet without clearing other VNIC or source references', () => {
        const parent = { ...Model.OciSubnet.newResource(), id: 'subnet' }
        const original = Model.OciInstance.newResource()
        const createVnicDetails = Object.freeze({
            ...original.createVnicDetails!,
            subnetId: parent.id,
            nsgIds: ['network-security-group'],
            vlanId: 'vlan',
        })
        const resource = Object.freeze({
            ...original,
            createVnicDetails,
            sourceDetails: { ...original.sourceDetails!, sourceId: 'image' },
        })

        expect(detachResourceParent(resource, parent)).toEqual({
            status: 'detached',
            resource: { ...resource, createVnicDetails: { ...createVnicDetails, subnetId: '' } },
        })
        expect(resource.createVnicDetails.subnetId).toBe(parent.id)
    })

    it('clears only the load balancer’s first subnet slot and keeps secondary subnets as associations', () => {
        const parent = { ...Model.OciSubnet.newResource(), id: 'primary-subnet' }
        const resource = {
            ...Model.OciLoadBalancer.newResource(),
            compartmentId: 'compartment',
            subnetIds: [parent.id, 'secondary-subnet'],
            networkSecurityGroupIds: ['network-security-group'],
        }
        Object.freeze(resource.subnetIds)
        Object.freeze(resource)

        const result = detachResourceParent(resource, parent)

        expect(result).toEqual({
            status: 'detached',
            resource: { ...resource, subnetIds: ['', 'secondary-subnet'] },
        })
        if (result.status !== 'detached') return
        expect(OciResource.getParentId(result.resource)).toBe('compartment')
        expect(OciResource.getAssociationIds(result.resource, {})).toEqual(['secondary-subnet', 'network-security-group'])
        expect(resource.subnetIds).toEqual([parent.id, 'secondary-subnet'])
    })

    it('keeps compartment membership when a compartment is the model parent', () => {
        const parent = Model.OciCompartment.newResource()
        const resource = Object.freeze({ ...Model.OciVcn.newResource(), compartmentId: parent.id })

        expect(detachResourceParent(resource, parent)).toEqual({ status: 'unsupported' })
        expect(resource.compartmentId).toBe(parent.id)
    })

    it('does not clear a parent field for a mismatched source container', () => {
        const parent = { ...Model.OciVcn.newResource(), id: 'another-vcn' }
        const resource = Object.freeze({ ...Model.OciSubnet.newResource(), vcnId: 'original-vcn' })

        expect(detachResourceParent(resource, parent)).toEqual({ status: 'unsupported' })
        expect(resource.vcnId).toBe('original-vcn')
    })

    it('returns unsupported for a legacy load balancer without its subnet list', () => {
        const parent = Model.OciSubnet.newResource()
        const resource = Object.freeze({ ...Model.OciLoadBalancer.newResource(), subnetIds: undefined })

        expect(detachResourceParent(resource, parent)).toEqual({ status: 'unsupported' })
    })

    it('does not guess at relationships for unknown resource types or other providers', () => {
        const parent = Model.OciSubnet.newResource()
        const instance = Model.OciInstance.newResource()

        expect(detachResourceParent({ ...instance, resourceType: 'Unknown' }, parent)).toEqual({ status: 'unsupported' })
        expect(detachResourceParent({ ...instance, provider: 'aws' }, parent)).toEqual({ status: 'unsupported' })
    })
})
