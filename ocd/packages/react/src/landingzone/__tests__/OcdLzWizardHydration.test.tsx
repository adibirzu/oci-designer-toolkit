import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { WizardProvider, useWizard, WIZARD_STORAGE_KEY } from '../OcdLzWizardContext'

describe('wizard draft hydration', () => {
    it('provides the saved draft to the form on first render after clearing the seed', () => {
        const saved = { data: { title: 'Saved draft', config: { region: 'eu-frankfurt-1' }, okeNativeEnabled: true } }
        vi.stubGlobal('window', { localStorage: { getItem: (key: string) => key === WIZARD_STORAGE_KEY ? JSON.stringify(saved) : null } })
        function Form() {
            const { data } = useWizard()
            const [initial] = React.useState(data)
            return <span>{JSON.stringify(initial)}</span>
        }
        try {
            const html = renderToStaticMarkup(<WizardProvider><Form /></WizardProvider>)
            expect(html).toContain('Saved draft')
            expect(html).toContain('eu-frankfurt-1')
            expect(html).toContain('okeNativeEnabled')
        } finally { vi.unstubAllGlobals() }
    })
})
