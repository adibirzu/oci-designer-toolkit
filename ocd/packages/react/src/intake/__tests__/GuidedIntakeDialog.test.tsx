import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { OcdConsoleConfig } from '../../components/OcdConsoleConfiguration'
import GuidedIntakeDialog from '../GuidedIntakeDialog'
import { IntakeSource } from '../GuidedIntake'

const render = (initialSource?: IntakeSource) => renderToStaticMarkup(<GuidedIntakeDialog initialSource={initialSource} onClose={vi.fn()} setOcdDocument={vi.fn()} ocdConsoleConfig={new OcdConsoleConfig()} setOcdConsoleConfig={vi.fn()} setActiveFile={vi.fn()} />)

describe('guided intake dialog', () => {
    it('shows the source choices and disables preview until a file is selected', () => {
        const html = render()
        expect(html).toContain('Select a source to choose files.')
        expect(html).toContain('disabled=""')
        for (const label of ['Design', 'Terraform', 'Landing Zone JSON', 'draw.io']) expect(html).toContain(label)
    })
    it.each([
        ['design', '.okit,.json'], ['terraform', '.tf'], ['lz', '.json'], ['drawio', '.drawio,.xml'],
    ] as const)('renders the %s picker filter and empty state', (source, accept) => {
        const html = render(source)
        expect(html).toContain(`accept="${accept}"`)
        expect(html).toContain('No files selected.')
        expect(html).toContain('disabled=""')
        if (source === 'terraform') expect(html).toContain('Terraform directory')
    })
})
