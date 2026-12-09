import type { OcdResource } from './OcdResource.js'
import type { OciResource } from './provider/oci/OciResource.js'
import * as Oci from './provider/oci/resources.js'

export type ResourceParentDetachResult =
    | { status: 'detached'; resource: OciResource }
    | { status: 'unsupported' }

interface ParentModel<T extends OciResource> {
    allowedParentTypes(): string[]
    getParentId(resource: T): string
    setParentId(resource: T, parentId: string): T
}

type ParentDetachPolicy = (resource: OcdResource, parent: OcdResource) => ResourceParentDetachResult

function fromParentModel<T extends OciResource>(model: ParentModel<T>): ParentDetachPolicy {
    return (resource, parent) => {
        // The registry selects T by the resource's OCI model type.
        const child = resource as T
        if (!model.allowedParentTypes().includes(parent.resourceType) || model.getParentId(child) !== parent.id) {
            return { status: 'unsupported' }
        }

        // The model setters edit their input, including nested VNICs and subnet arrays.
        const updated = model.setParentId(structuredClone(child), '')
        return model.getParentId(updated) === parent.id
            ? { status: 'unsupported' }
            : { status: 'detached', resource: updated }
    }
}

// Explicit opt-in for model setters with a defined empty parent link.
const ociPolicies: Readonly<Record<string, ParentDetachPolicy>> = {
    AutonomousDatabase: fromParentModel(Oci.OciAutonomousDatabase),
    Bastion: fromParentModel(Oci.OciBastion),
    DatascienceNotebookSession: fromParentModel(Oci.OciDatascienceNotebookSession),
    DbSystem: fromParentModel(Oci.OciDbSystem),
    DhcpOptions: fromParentModel(Oci.OciDhcpOptions),
    DrgAttachment: fromParentModel(Oci.OciDrgAttachment),
    Instance: fromParentModel(Oci.OciInstance),
    InternetGateway: fromParentModel(Oci.OciInternetGateway),
    Key: fromParentModel(Oci.OciKey),
    LoadBalancer: fromParentModel(Oci.OciLoadBalancer),
    LoadBalancerBackend: fromParentModel(Oci.OciLoadBalancerBackend),
    LoadBalancerBackendSet: fromParentModel(Oci.OciLoadBalancerBackendSet),
    LoadBalancerListener: fromParentModel(Oci.OciLoadBalancerListener),
    LocalPeeringGateway: fromParentModel(Oci.OciLocalPeeringGateway),
    NatGateway: fromParentModel(Oci.OciNatGateway),
    NetworkLoadBalancer: fromParentModel(Oci.OciNetworkLoadBalancer),
    NetworkSecurityGroup: fromParentModel(Oci.OciNetworkSecurityGroup),
    NetworkSecurityGroupSecurityRule: fromParentModel(Oci.OciNetworkSecurityGroupSecurityRule),
    RouteTable: fromParentModel(Oci.OciRouteTable),
    Secret: fromParentModel(Oci.OciSecret),
    SecurityList: fromParentModel(Oci.OciSecurityList),
    ServiceGateway: fromParentModel(Oci.OciServiceGateway),
    Subnet: fromParentModel(Oci.OciSubnet),
    VolumeAttachment: fromParentModel(Oci.OciVolumeAttachment),
}

export function detachResourceParent(resource: OcdResource, parent: OcdResource): ResourceParentDetachResult {
    if (resource.provider !== 'oci' || parent.provider !== 'oci' || !parent.id || !Object.hasOwn(ociPolicies, resource.resourceType)) {
        return { status: 'unsupported' }
    }

    try {
        return ociPolicies[resource.resourceType](resource, parent)
    } catch {
        // Older designs can lack fields required by the current model contract.
        return { status: 'unsupported' }
    }
}
