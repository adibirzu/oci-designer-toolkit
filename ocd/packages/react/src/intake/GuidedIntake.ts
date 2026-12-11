import { OcdDesign } from '@ocd/model'
import OcdDocument from '../components/OcdDocument'
import { OcdOKITImporter, OcdTerraformImporter } from '@ocd/import'
import { buildDesignFromLzUpload } from '../landingzone/OcdLzFileImport'
import { buildDesignFromDrawio } from '../import/OcdDrawioImport'
import { adoptDesignIntoLandingZone } from '../landingzone/OcdLzFromDesign'

export type IntakeSource = 'design' | 'terraform' | 'lz' | 'drawio'
export const intakeSources: Record<IntakeSource, { label: string; accept: string; multiple: boolean }> = {
    design: { label: 'Design', accept: '.okit,.json', multiple: false },
    terraform: { label: 'Terraform', accept: '.tf', multiple: true },
    lz: { label: 'Landing Zone JSON', accept: '.json', multiple: true },
    drawio: { label: 'draw.io', accept: '.drawio,.xml', multiple: false },
}
export interface IntakeFile { name: string; content: string }
export interface IntakePreview { source: IntakeSource; filename: string; design: OcdDesign; resourceCount: number; topCompartmentIds: string[] }
export interface IntakeState { step: 'select' | 'preview'; source: IntakeSource | null; preview: IntakePreview | null; error: string | null }
export const initialIntakeState: IntakeState = { step: 'select', source: null, preview: null, error: null }
type IntakeAction = { type: 'select'; source: IntakeSource } | { type: 'preview'; preview: IntakePreview } | { type: 'failure'; message: string } | { type: 'back' }
export function intakeReducer(state: IntakeState, action: IntakeAction): IntakeState {
    switch (action.type) {
        case 'select': return { step: 'select', source: action.source, preview: null, error: null }
        case 'preview': return { ...state, step: 'preview', preview: action.preview, error: null }
        case 'failure': return { ...initialIntakeState, error: action.message }
        case 'back': return { ...initialIntakeState }
    }
}
// The existing Terraform lexer does not terminate on an unclosed quoted string.
// Check delimiters before calling it so malformed input cannot hang the UI.
/**
 * Validate delimiters and blank out comments. The Terraform lexer only knows
 * `#` comments, so `//` and `/* *\/` bodies must be removed here, or resources
 * the author disabled would be imported as live resources. Newlines are kept
 * so parser line numbers still match the source file.
 */
function normalizeTerraformSource(text: string): string {
    const stack: string[] = []
    const out: string[] = []
    let quoted = false
    let escaped = false
    let lineComment = false
    let blockComment = false
    const blank = (ch: string) => out.push(ch === '\n' ? '\n' : ' ')
    for (let i = 0; i < text.length; i++) {
        const ch = text[i], next = text[i + 1]
        if (lineComment) { if (ch === '\n') { lineComment = false; out.push(ch) } else blank(ch); continue }
        if (blockComment) {
            if (ch === '*' && next === '/') { blockComment = false; out.push('  '); i++ } else blank(ch)
            continue
        }
        if (quoted) {
            out.push(ch)
            if (escaped) escaped = false
            else if (ch === '\\') escaped = true
            else if (ch === '"') {
                if (text[i - 1] === '\\') throw new Error('Unsupported escaped string ending.')
                quoted = false
            }
            continue
        }
        if (ch === '#') { lineComment = true; blank(ch); continue }
        if (ch === '/' && next === '/') { lineComment = true; out.push('  '); i++; continue }
        if (ch === '/' && next === '*') { blockComment = true; out.push('  '); i++; continue }
        if (ch === '<' && next === '<') throw new Error('Terraform heredoc is not supported by this importer.')
        out.push(ch)
        if (ch === '"') { quoted = true; continue }
        if (ch === '{' || ch === '[' || ch === '(') stack.push(ch)
        else if (ch === '}' || ch === ']' || ch === ')') {
            const expected = ch === '}' ? '{' : ch === ']' ? '[' : '('
            if (stack.pop() !== expected) throw new Error('Unbalanced delimiters.')
        }
    }
    if (quoted || blockComment || stack.length) throw new Error('Incomplete input.')
    return out.join('')
}

export function prepareIntake(source: IntakeSource, files: IntakeFile[]): IntakePreview {
    try {
        if (!files.length || files.some(file => !file.content.trim())) throw new Error('Select non-empty files.')
        let design: OcdDesign
        let topCompartmentIds: string[] = []
        if (source === 'design') {
            const parsed = JSON.parse(files[0].content)
            if (parsed && typeof parsed === 'object' && parsed.model && parsed.view) design = parsed as OcdDesign
            else design = new OcdOKITImporter().parse(files[0].content)
        } else if (source === 'terraform') {
            const sources = files.map(file => normalizeTerraformSource(file.content))
            design = adoptDesignIntoLandingZone(new OcdTerraformImporter().import(sources.join('\n') + '\n'))
        } else if (source === 'lz') {
            const result = buildDesignFromLzUpload(files)
            if (Object.values(result.counts).reduce((total, count) => total + count, 0) <= (result.notes.some(note => note.startsWith('Synthesized a root compartment')) ? 1 : 0)) throw new Error('No supported resources found.')
            design = result.design
            topCompartmentIds = result.topCompartmentIds
        } else {
            if (typeof DOMParser !== 'undefined' && new DOMParser().parseFromString(files[0].content, 'application/xml').getElementsByTagName('parsererror').length) throw new Error('Invalid XML.')
            const result = buildDesignFromDrawio(files[0].content, `Imported ${files[0].name.replace(/\.(drawio|xml)$/i, '')}`)
            if (!Object.values(result.counts).some(count => count > 0)) throw new Error('No supported resources found.')
            design = result.design
            topCompartmentIds = result.topCompartmentIds
        }
        if (!design?.metadata || !design.model || !Array.isArray(design.view?.pages) || !design.view.pages.length) throw new Error('Invalid design structure.')
        if (design.view.pages.some(page => !page || typeof page.id !== 'string' || !Array.isArray(page.coords) || !Array.isArray(page.layers) || !Array.isArray(page.connectors))) throw new Error('Invalid design page data.')
        const lists = OcdDesign.getResourceLists(design)
        if (Object.values(lists).some(list => !Array.isArray(list))) throw new Error('Invalid resource lists.')
        const resourceCount = OcdDesign.getResources(design).length
        if (!resourceCount || (source === 'terraform' && resourceCount <= OcdDesign.getResources(OcdDesign.newDesign()).length)) throw new Error('No supported resources found.')
        return { source, filename: files[0].name, design, resourceCount, topCompartmentIds }
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Invalid input.'
        throw new Error(`${intakeSources[source].label}: ${message}`)
    }
}
export function placeIntake(state: IntakeState, place: (preview: IntakePreview) => void): void {
    if (state.step === 'preview' && state.preview) place(state.preview)
}

export function createIntakeDocument(preview: IntakePreview, layoutStyle: string): OcdDocument {
    const document = new OcdDocument(preview.design)
    if (preview.source !== 'design') {
        document.design.view.pages.forEach(page => { page.layers = [] })
        const ids = preview.topCompartmentIds.length ? preview.topCompartmentIds : (document.design.model.oci?.resources.compartment ?? []).map(resource => resource.id)
        ids.forEach((id, index) => document.addLayer(id, index === 0))
        document.autoLayout(document.getActivePage().id, true, layoutStyle)
    } else if (!document.design.view.pages.some(page => page.coords.length > 0) && OcdDesign.getResources(document.design).length > 0) {
        // Legacy OKIT JSON (and layout-less .okit) carries resources but no canvas coordinates.
        document.autoLayout(document.getActivePage().id, true, layoutStyle)
    }
    return document
}

/**
 * Intake reads browser File objects, which expose only a basename. Binding that
 * name as the active file would let Save write to a same-named file elsewhere,
 * so every intake result starts unsaved and Save prompts for a destination.
 */
export function intakeActiveFile(_source: IntakeSource): { name: string; modified: boolean } {
    return { name: '', modified: true }
}

/**
 * Directory intake imports the selected root module only. Nested module files
 * would be concatenated into one scope, letting a child resource replace a root
 * resource with the same address.
 */
export function rootTerraformFiles<T extends { name: string; webkitRelativePath?: string }>(files: T[]): T[] {
    return files.filter((file) => file.name.toLowerCase().endsWith('.tf') && (file.webkitRelativePath ?? file.name).split('/').length <= 2)
}
