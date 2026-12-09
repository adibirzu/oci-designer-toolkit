import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { OcdResourceManagerApplyButton } from '../OcdResourceManagerApplyButton'

const render = (freshness: 'missing' | 'unknown' | 'stale' | 'current', ready: boolean) =>
    renderToStaticMarkup(<OcdResourceManagerApplyButton freshness={freshness} ready={ready} approval='APPLY' onApply={vi.fn()} />)

describe('review apply action', () => {
    it('does not offer apply when the plan is stale, missing, unknown or unavailable', () => {
        expect(render('stale', true)).not.toContain('Apply Reviewed Plan')
        expect(render('unknown', true)).not.toContain('Apply Reviewed Plan')
        expect(render('missing', true)).not.toContain('Apply Reviewed Plan')
        expect(render('current', false)).not.toContain('Apply Reviewed Plan')
    })
    it('offers apply for a ready current plan', () => {
        expect(render('current', true)).toContain('Apply Reviewed Plan')
    })
})
