import { describe, expect, it } from 'vitest'
import { OcdUtils } from '../OcdUtils'

describe('terraform resource names', () => {
    it('stay unique when many resources are created within one millisecond', () => {
        const names = Array.from({ length: 200 }, () => OcdUtils.toTerraformResourceName('vcn'))
        expect(new Set(names).size).toBe(names.length)
        names.forEach((name) => expect(name).toMatch(/^OkitVcn\d+$/))
    })
})
