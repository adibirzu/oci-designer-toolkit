import { expect, it } from 'vitest'
import { OciModelResources, OciResourceValidation } from '../index.js'

it.each([
    ['OciCaptureFilter', ['filterType', 'flowLogCaptureFilterRules', 'vtapCaptureFilterRules']],
    ['OciComputeCapacityTopology', ['availabilityDomain', 'capacitySource']],
    ['OciConsoleHistory', ['displayName', 'instanceId']],
    ['OciAuthenticationPolicy', ['networkPolicy', 'passwordPolicy']],
    ['OciCustomerSecretKey', ['displayName', 'userId']],
] as const)('%s constructs an editable OCI model and exposes its validator', (name, keys) => {
    const models: Record<string, { newResource: () => object }> = OciModelResources
    const validators: Record<string, object> = OciResourceValidation
    expect(models[name], 'missing OCI model factory').toHaveProperty('newResource')
    const resource = models[name].newResource()
    expect(resource).toMatchObject({ provider: 'oci', resourceType: name.slice(3) })
    for (const key of keys) expect(resource).toHaveProperty(key)
    if (name === 'OciCustomerSecretKey') expect(resource).not.toHaveProperty('key')
    expect(validators[name]).toHaveProperty('validateResource')
})
