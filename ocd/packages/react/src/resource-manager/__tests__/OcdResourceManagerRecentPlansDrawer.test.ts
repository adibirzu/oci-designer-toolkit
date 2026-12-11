import { describe, expect, it } from 'vitest'
import { formatResourceManagerRecentPlanJobCount, resourceManagerDrawerReadyMessage } from '../OcdResourceManagerRecentPlansDrawer'

describe('OcdResourceManagerRecentPlansDrawer', () => {
    it('formats local Resource Manager PLAN job counts', () => {
        expect(formatResourceManagerRecentPlanJobCount(0)).toBe('0 local jobs')
        expect(formatResourceManagerRecentPlanJobCount(1)).toBe('1 local job')
        expect(formatResourceManagerRecentPlanJobCount(3)).toBe('3 local jobs')
    })

    it('never points a Discovery PLAN at an export dialog that cannot apply it', () => {
        expect(resourceManagerDrawerReadyMessage('discovery', 'current')).not.toMatch(/export dialog/i)
        expect(resourceManagerDrawerReadyMessage('discovery', 'current')).toMatch(/review only/i)
        expect(resourceManagerDrawerReadyMessage('designer', 'current')).toMatch(/export dialog/i)
        expect(resourceManagerDrawerReadyMessage('discovery', 'unknown')).toMatch(/unavailable/i)
        expect(resourceManagerDrawerReadyMessage(undefined, 'stale')).toMatch(/unavailable/i)
    })
})
