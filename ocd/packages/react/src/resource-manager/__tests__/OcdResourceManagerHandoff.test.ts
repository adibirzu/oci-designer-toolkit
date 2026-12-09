import { afterEach, describe, expect, it, vi } from 'vitest'
import { resourceManagerHandoffFreshness, publishResourceManagerPlanContext, clearResourceManagerPlanContext, getResourceManagerPlanContext, canApplyResourceManagerPlan, openResourceManagerPlanReview, RESOURCE_MANAGER_HANDOFF_EVENT, resourceManagerPlanMatchesRequest } from '../OcdResourceManagerHandoff'
import { saveResourceManagerRecentPlan, findLatestResourceManagerRecentPlan } from '../OcdResourceManagerPlanRegistry'
import type { OcdResourceManagerRecentPlan } from '../OcdResourceManagerPlanRegistry'

const plan: OcdResourceManagerRecentPlan = {
    id: 'test', origin: 'discovery', profile: 'test', region: 'test-region',
    stackName: 'test-stack', jobId: 'test-job', packageDigest: 'digest-a', submittedAt: '2026-01-01T00:00:00Z',
}
afterEach(() => { clearResourceManagerPlanContext(); vi.unstubAllGlobals() })
describe('Resource Manager handoff', () => {
    it('saves and resumes a discovery job with its request context', () => {
        let stored = ''
        vi.stubGlobal('localStorage', { getItem: () => stored || null, setItem: (_key: string, value: string) => { stored = value } })
        const created = saveResourceManagerRecentPlan({ ...plan, targetCompartmentId: 'test-compartment' })
        expect(findLatestResourceManagerRecentPlan({ origin: 'discovery', profile: 'test', region: 'test-region' })).toEqual(created)
        expect(created).toMatchObject({ jobId: 'test-job', targetCompartmentId: 'test-compartment' })
    })
    it('exposes current and stale states to both consumers and blocks stale apply', () => {
        publishResourceManagerPlanContext(plan, 'digest-a')
        expect(resourceManagerHandoffFreshness(plan, getResourceManagerPlanContext(plan))).toBe('current')
        expect(canApplyResourceManagerPlan(plan, getResourceManagerPlanContext(plan), true)).toBe(true)
        publishResourceManagerPlanContext(plan, 'digest-b')
        expect(resourceManagerHandoffFreshness(plan, getResourceManagerPlanContext(plan))).toBe('stale')
        expect(canApplyResourceManagerPlan(plan, getResourceManagerPlanContext(plan), true)).toBe(false)
    })
    it('blocks unavailable, missing, and unknown plans', () => {
        expect(resourceManagerHandoffFreshness(undefined, 'digest-a')).toBe('missing')
        expect(resourceManagerHandoffFreshness(plan, '')).toBe('unknown')
        expect(resourceManagerHandoffFreshness({ ...plan, packageDigest: undefined }, 'digest-a')).toBe('unknown')
        expect(canApplyResourceManagerPlan(plan, 'digest-a', false)).toBe(false)
        expect(canApplyResourceManagerPlan(plan, '', true)).toBe(false)
        expect(canApplyResourceManagerPlan(undefined, 'digest-a', true)).toBe(false)
    })
    it('rejects a job when the active request profile or region differs', () => {
        expect(resourceManagerPlanMatchesRequest(plan, 'test', 'test-region')).toBe(true)
        expect(resourceManagerPlanMatchesRequest(plan, 'other', 'test-region')).toBe(false)
        expect(resourceManagerPlanMatchesRequest(plan, 'test', 'other-region')).toBe(false)
    })
    it('opens the same selected job in Resource Manager review', () => {
        const dispatchEvent = vi.fn()
        class TestEvent { constructor(public type: string, public options: { detail: unknown }) {} }
        vi.stubGlobal('window', { dispatchEvent })
        vi.stubGlobal('CustomEvent', TestEvent)
        openResourceManagerPlanReview(plan)
        expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: RESOURCE_MANAGER_HANDOFF_EVENT, options: { detail: plan } }))
    })
    it('does not reuse freshness from another plan or after context closes', () => {
        publishResourceManagerPlanContext(plan, 'digest-a')
        expect(getResourceManagerPlanContext({ ...plan, id: 'other' })).toBe('')
        clearResourceManagerPlanContext()
        expect(getResourceManagerPlanContext(plan)).toBe('')
    })
})
