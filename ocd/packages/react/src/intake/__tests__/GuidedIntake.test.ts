import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { intakeSources, prepareIntake, initialIntakeState, intakeReducer, placeIntake, createIntakeDocument, intakeActiveFile, rootTerraformFiles } from '../GuidedIntake'

const fixture = (name: string) => readFileSync(new URL(`../../components/__tests__/fixtures/${name}`, import.meta.url), 'utf8')

describe('guided intake', () => {
    it('offers source-specific labels and file filters', () => {
        expect(intakeSources.design).toMatchObject({ label: expect.stringMatching(/design/i), accept: '.okit,.json' })
        expect(intakeSources.terraform).toMatchObject({ label: expect.stringMatching(/terraform/i), accept: '.tf' })
        expect(intakeSources.lz).toMatchObject({ label: expect.stringMatching(/landing zone/i), accept: '.json' })
        expect(intakeSources.drawio).toMatchObject({ label: expect.stringMatching(/draw\.io/i), accept: '.drawio,.xml' })
    })

    it.each(['design', 'terraform', 'lz', 'drawio'] as const)('rejects empty or malformed %s and returns to source selection', (source) => {
        const active = vi.fn()
        for (const content of ['', 'not a valid input']) {
            let state = intakeReducer(initialIntakeState, { type: 'select', source })
            try {
                const preview = prepareIntake(source, [{ name: source === 'lz' ? 'network.json' : 'input', content }])
                state = intakeReducer(state, { type: 'preview', preview })
            } catch (error) {
                state = intakeReducer(state, { type: 'failure', message: String(error) })
            }
            expect(state.step).toBe('select')
            expect(state.error).toMatch(new RegExp(intakeSources[source].label, 'i'))
            expect(active).not.toHaveBeenCalled()
        }
    })

    it.each([
        ['design', 'design.okit'], ['terraform', 'network.tf'], ['lz', 'network.json'],
    ] as const)('previews %s resources before explicit placement', (source, filename) => {
        const setDocument = vi.fn()
        const preview = prepareIntake(source, [{ name: filename, content: fixture(filename) }])
        let state = intakeReducer(initialIntakeState, { type: 'select', source })
        state = intakeReducer(state, { type: 'preview', preview })
        expect(state.step).toBe('preview')
        expect(preview.resourceCount).toBeGreaterThan(0)
        expect(setDocument).not.toHaveBeenCalled()
        placeIntake(state, setDocument)
        expect(setDocument).toHaveBeenCalledOnce()
    })

    it('accepts // and /* */ Terraform comments the importer supports', () => {
        const content = `// network\n/* block */\n${fixture('network.tf')}`
        const preview = prepareIntake('terraform', [{ name: 'network.tf', content }])
        expect(preview.resourceCount).toBeGreaterThan(0)
    })

    it('does not import resources that are commented out with // or /* */', () => {
        const live = fixture('network.tf')
        const baseline = prepareIntake('terraform', [{ name: 'network.tf', content: live }]).resourceCount
        const disabled = live.replace(/resource\s+"oci_core_vcn"\s+"(\w+)"/, 'resource "oci_core_vcn" "$1_disabled"')
        const content = `${live}\n/*\n${disabled}\n*/\n${disabled.split('\n').map((line) => `// ${line}`).join('\n')}\n`
        expect(prepareIntake('terraform', [{ name: 'network.tf', content }]).resourceCount).toBe(baseline)
    })

    it('lays out a design file that has resources but no canvas coordinates', () => {
        const design = prepareIntake('design', [{ name: 'design.okit', content: fixture('design.okit') }])
        design.design.view.pages.forEach((page) => { page.coords = [] })
        const document = createIntakeDocument(design, 'dynamic-columns')
        expect(document.design.view.pages.some((page) => page.coords.length > 0)).toBe(true)
    })

    it('never binds an intake result to a save path it cannot know', () => {
        // Browser File objects carry only a basename; saving to it could overwrite a different file.
        expect(intakeActiveFile('design')).toEqual({ name: '', modified: true })
        expect(intakeActiveFile('terraform')).toEqual({ name: '', modified: true })
    })

    it('imports only root-level .tf files from a selected directory, not nested modules', () => {
        const file = (path: string) => ({ name: path.split('/').pop()!, webkitRelativePath: path })
        const picked = rootTerraformFiles([file('stack/main.tf'), file('stack/modules/net/main.tf'), file('stack/vars.tf'), file('stack/README.md')])
        expect(picked.map((f) => f.webkitRelativePath)).toEqual(['stack/main.tf', 'stack/vars.tf'])
    })

    it('creates imported layers only for the imported compartments', () => {
        const preview = prepareIntake('terraform', [{ name: 'network.tf', content: fixture('network.tf') }])
        const doc = createIntakeDocument(preview, 'dynamic-columns')
        const compartmentIds = new Set((preview.design.model.oci.resources.compartment ?? []).map(resource => resource.id))
        expect(doc.getActivePage().layers.every(layer => compartmentIds.has(layer.id))).toBe(true)
        expect(new Set(doc.getActivePage().layers.map(layer => layer.id)).size).toBe(doc.getActivePage().layers.length)
    })

    it('previews a draw.io diagram before placement', () => {
        const preview = prepareIntake('drawio', [{ name: 'diagram.drawio', content: '<mxGraphModel><root><mxCell id="vcn" value="VCN" vertex="1" parent="1"/></root></mxGraphModel>' }])
        expect(preview.resourceCount).toBeGreaterThan(0)
        const place = vi.fn()
        const state = intakeReducer(intakeReducer(initialIntakeState, { type: 'select', source: 'drawio' }), { type: 'preview', preview })
        expect(place).not.toHaveBeenCalled()
        placeIntake(state, place)
        expect(place).toHaveBeenCalledOnce()
    })

    it('rejects malformed draw.io XML before importing', () => {
        class InvalidXmlParser { parseFromString() { return { getElementsByTagName: () => ({ length: 1 }) } } }
        const parser = InvalidXmlParser
        vi.stubGlobal('DOMParser', parser)
        try {
            expect(() => prepareIntake('drawio', [{ name: 'broken.xml', content: '<mxGraphModel><mxCell vertex="1" value="VCN" />' }])).toThrow(/invalid xml/i)
        } finally { vi.unstubAllGlobals() }
    })

    it('rejects design files missing required page data', () => {
        const design = JSON.parse(fixture('design.okit'))
        delete design.view.pages[0].coords
        expect(() => prepareIntake('design', [{ name: 'invalid.okit', content: JSON.stringify(design) }])).toThrow(/invalid design/i)
    })

    it('rejects empty or incomplete structured sources', () => {
        expect(() => prepareIntake('lz', [{ name: 'network.json', content: '{}' }])).toThrow(/no supported resources/i)
        expect(() => prepareIntake('drawio', [{ name: 'empty.xml', content: '<mxGraphModel><root/></mxGraphModel>' }])).toThrow(/no .*resources/i)
        expect(() => prepareIntake('terraform', [{ name: 'bad.tf', content: 'resource \"oci_core_vcn\" \"test\" { display_name = \"x\"' }])).toThrow(/terraform/i)
    })

    it('cannot place without a preview', () => {
        const setDocument = vi.fn()
        placeIntake(initialIntakeState, setDocument)
        expect(setDocument).not.toHaveBeenCalled()
    })
})
