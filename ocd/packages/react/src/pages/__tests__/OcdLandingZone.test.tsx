import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import OcdLandingZone from '../OcdLandingZone'
import { UPSTREAM_LZ_STUDIO_URL } from '../../landingzone/OcdLzSources'

vi.mock('../../components/Menu', () => ({ importFromLandingZoneFiles: vi.fn() }))
vi.mock('../../landingzone/OcdLzWizardContext', () => ({ WizardProvider: ({ children }: { children: React.ReactNode }) => children, consumeWizardSeed: () => undefined, useWizard: () => ({ data: {}, reset: vi.fn(), setField: vi.fn() }) }))

describe('Landing Zone Studio', () => {
    it('opens the canonical upstream site with reload and offline controls', () => {
        expect(UPSTREAM_LZ_STUDIO_URL).toBe('https://oci-landing-zones.github.io/oci-landing-zone-operating-entities/')
        const html = renderToStaticMarkup(<OcdLandingZone {...({} as any)} />)
        expect(html).toContain('data-testid="lzng-wizard"')
        expect(html).toContain(`src="${UPSTREAM_LZ_STUDIO_URL}"`)
        expect(html).toContain('title="OCI Landing Zone Studio"')
        expect(html).toContain('referrerPolicy="no-referrer"')
        expect(html).toContain(`href="${UPSTREAM_LZ_STUDIO_URL}"`)
        expect(html).toContain('target="_blank"')
        expect(html).toContain('rel="noopener noreferrer"')
        expect(html).toContain('Reload iframe')
        expect(html).toContain('aria-pressed="false"')
        expect(html).toContain('Offline / Local Legacy Wizard')
        expect(html).toContain('Import LZ JSON to Designer')
    })
})
