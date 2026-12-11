import { describe, expect, it } from 'vitest'
import { OcdDesign, OciModelResources } from '@ocd/model'
import {
    buildArchitectureAgentReadiness,
    buildArchitectureRelationGraph,
    buildDesignFromArchitecturePlan,
    createArchitecturePlanFromPrompt,
} from '../../architecture-agent/OcdArchitectureAgent'
import { OcdDocument } from '../OcdDocument'

function nestedDocument() {
    const plan = createArchitecturePlanFromPrompt('Build a three tier web application.')
    const document = new OcdDocument(buildDesignFromArchitecturePlan(plan))
    const { subnet, vcn, compartment } = document.design.model.oci.resources
    const child = subnet[0]
    const network = vcn[0]
    const routeTable = OciModelResources.OciRouteTable.newResource()
    routeTable.vcnId = network.id
    routeTable.compartmentId = compartment[0].id
    document.design.model.oci.resources.route_table = [routeTable]
    child.routeTableId = routeTable.id
    const childCoords = {
        ...OcdDesign.newCoords(),
        id: 'child',
        ocid: child.id,
        pgid: 'container',
        pocid: network.id,
        x: 30,
        y: 40,
        container: true,
        coords: [],
    }
    const containerCoords = {
        ...OcdDesign.newCoords(),
        id: 'container',
        ocid: network.id,
        x: 100,
        y: 200,
        container: true,
        coords: [childCoords],
    }
    document.getActivePage().coords = [containerCoords]
    const drop = { ...childCoords, x: 60, y: 80, pgid: '', pocid: '' }
    return { document, drop, plan, network, child, routeTable, compartment: compartment[0], containerCoords }
}

describe('canvas drag-out', () => {
    it('moves a subnet to the root and recomputes relation and readiness output from the new design', () => {
        const { document, drop, plan, network, child, routeTable, compartment } = nestedDocument()
        const before = structuredClone(document.design)
        const result = document.detachCoords(drop, document.getActivePage().id)

        expect(result.status).toBe('detached')
        if (result.status !== 'detached') return
        const after = result.document
        expect(after.getActivePage().coords).toMatchObject([
            { id: 'container', coords: [] },
            { id: 'child', pgid: '', pocid: '', x: 160, y: 280 },
        ])
        expect(after.getResource(child.id)).toMatchObject({
            vcnId: '',
            compartmentId: compartment.id,
            routeTableId: routeTable.id,
        })
        const graph = buildArchitectureRelationGraph(after.design)
        expect(graph.edges).not.toContainEqual(expect.objectContaining({ sourceId: child.id, targetId: network.id }))
        expect(graph.edges).toContainEqual(expect.objectContaining({ kind: 'association', sourceId: child.id, targetId: routeTable.id }))
        expect(graph.edges).toContainEqual(expect.objectContaining({ kind: 'parent', sourceId: child.id, targetId: compartment.id }))
        const readiness = buildArchitectureAgentReadiness(plan, after.design)
        expect(after.design.userDefined.architectureAgent.relationGraph).toEqual(graph)
        expect(after.design.userDefined.architectureAgent.readiness).toEqual(readiness)
        expect(document.design).toEqual(before)
    })

    it('keeps both trees unchanged when the current parent has no detach policy', () => {
        const { document, containerCoords, compartment, child, drop } = nestedDocument()
        containerCoords.ocid = compartment.id
        containerCoords.coords[0].pocid = compartment.id
        child.vcnId = ''
        const before = structuredClone(document.design)

        expect(document.detachCoords(drop, document.getActivePage().id)).toMatchObject({ status: 'unsupported' })
        expect(document.design).toEqual(before)
    })

    it('moves a resource out of a visual frame without clearing its separate model parent', () => {
        const { document, containerCoords, network, child, drop } = nestedDocument()
        const frame = OciModelResources.OciSubnet.newResource()
        document.design.model.oci.resources.subnet.push(frame)
        containerCoords.ocid = frame.id
        containerCoords.coords[0].pocid = frame.id
        const result = document.detachCoords(drop, document.getActivePage().id)

        expect(result.status).toBe('detached')
        if (result.status !== 'detached') return
        expect(result.document.getResource(child.id)?.vcnId).toBe(network.id)
        expect(result.document.getActivePage().coords).toHaveLength(2)
    })

    it('keeps the original design when the view parent cannot be resolved', () => {
        const { document, containerCoords, drop } = nestedDocument()
        containerCoords.coords[0].pgid = 'missing-container'
        const before = structuredClone(document.design)

        expect(document.detachCoords(drop, document.getActivePage().id)).toMatchObject({ status: 'unsupported' })
        expect(document.design).toEqual(before)
    })

    it('visually detaches a non-OCI resource from a non-OCI container', () => {
        const { document, network, child, drop } = nestedDocument()
        ;(network as any).provider = 'aws'
        ;(child as any).provider = 'aws'
        const result = document.detachCoords(drop, document.getActivePage().id)

        expect(result.status).toBe('detached')
        if (result.status !== 'detached') return
        expect(result.document.getActivePage().coords).toHaveLength(2)
        expect(result.document.getResource(child.id)?.vcnId).toBe(network.id)
    })
})
