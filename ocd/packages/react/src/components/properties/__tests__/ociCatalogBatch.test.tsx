import { renderToStaticMarkup } from 'react-dom/server'
import { OciResource } from '@ocd/model'
import { expect, it } from 'vitest'
import { OcdDocument } from '../../OcdDocument'
import { getResourceProperties } from '../../OcdPropertiesResourceProxy'

it.each([
    ['capture_filter', { filterType: 'VTAP', vtapCaptureFilterRules: [{ trafficDirection: 'INGRESS' }], flowLogCaptureFilterRules: [] }, ['Filter Type', 'Traffic Direction', 'Add Icmp Options']],
    ['compute_capacity_topology', { availabilityDomain: 'TEST-AD', capacitySource: { capacityType: 'ON_DEMAND' } }, ['Availability Domain', 'Capacity Type']],
    ['console_history', { instanceId: '' }, ['Instance']],
    ['authentication_policy', { networkPolicy: {}, passwordPolicy: { minimumPasswordLength: 16 } }, ['Network Source', 'Minimum Password Length']],
    ['customer_secret_key', { userId: '' }, ['User']],
] as const)('%s has an editable property sheet', async (type, fields, labels) => {
    const resource = { ...OciResource.newResource(type), ...fields }
    const Properties = await getResourceProperties(resource)
    expect(Properties, 'missing registered property sheet').toBeTypeOf('function')
    if (!Properties) throw new Error(`Missing property sheet for ${type}`)
    const document = new OcdDocument()
    document.design.model.oci.resources.network_source = [OciResource.newResource('network_source')]
    const markup = renderToStaticMarkup(
        <Properties ocdDocument={document} setOcdDocument={() => {}} resource={resource} rootResource={resource} />,
    )
    expect(markup).toMatch(/<(input|select)\b/)
    for (const label of labels) expect(markup).toContain(label)
    if (type === 'capture_filter') {
        expect(resource).not.toHaveProperty('vtapCaptureFilterRules.0.icmpOptions')
    }
})
