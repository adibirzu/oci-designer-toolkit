import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import OcdLandingZone, { wizardSeedAfterToggle } from '../OcdLandingZone'
import { UPSTREAM_LZ_STUDIO_URL } from '../../landingzone/OcdLzSources'

vi.mock('../../components/Menu', () => ({ importFromLandingZoneFiles: vi.fn() }))
vi.mock('../OcdConsole', async () => {
    const { createContext } = await import('react')
    return { ActiveFileContext: createContext({ activeFile: { name: '', modified: false }, setActiveFile: () => {} }) }
})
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

    it('sandboxes the cross-origin frame so it cannot navigate the Designer tab', () => {
        const html = renderToStaticMarkup(<OcdLandingZone {...({} as any)} />)
        const sandbox = /sandbox="([^"]*)"/.exec(html)?.[1]
        expect(sandbox).toBeDefined()
        expect(sandbox!.split(' ')).toEqual(expect.arrayContaining(['allow-scripts', 'allow-same-origin', 'allow-downloads']))
        expect(sandbox).not.toMatch(/allow-top-navigation/)
    })

    it('applies an edit-in-wizard seed only on first open so later toggles keep the persisted draft', () => {
        const seed = { title: 'saved' } as never
        expect(wizardSeedAfterToggle(seed, true)).toBe(seed)
        expect(wizardSeedAfterToggle(seed, false)).toBeNull()
    })
})
