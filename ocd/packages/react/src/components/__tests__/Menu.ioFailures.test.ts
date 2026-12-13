/*
** Copyright (c) 2021, Andrew Hopkinson.
** Licensed under the GNU GENERAL PUBLIC LICENSE v 3.0 as shown at https://www.gnu.org/licenses/.
*/
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OcdConsoleConfig } from '../OcdConsoleConfiguration'
import { loadDesign, importFromTerraform, importFromLandingZoneFiles } from '../Menu'
import { OcdDesignFacade } from '../../facade/OcdDesignFacade'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('file operation failure isolation', () => {
    it.each([
        ['design', 'loadDesign'],
        ['Terraform', 'importFromTerraform'],
    ] as const)('reports a %s failure without replacing the active document', async (source, method) => {
        vi.spyOn(OcdDesignFacade, method).mockRejectedValue(new Error('Invalid source'))
        const alert = vi.fn()
        vi.stubGlobal('alert', alert)
        const setDocument = vi.fn()
        const setConfig = vi.fn()
        const setFile = vi.fn()
        const config = new OcdConsoleConfig()
        if (source === 'design') await loadDesign('', setDocument, config, setConfig, setFile)
        else await importFromTerraform(setDocument, config, setConfig, setFile)
        expect(setDocument).not.toHaveBeenCalled()
        expect(setFile).not.toHaveBeenCalled()
        expect(alert).toHaveBeenCalledWith(expect.stringMatching(/invalid source/i))
    })
})

describe('design file transitions', () => {
    it('replaces the document only after a successful load', async () => {
        const { OcdDesign } = await import('@ocd/model')
        const design = OcdDesign.newDesign()
        vi.spyOn(OcdDesignFacade, 'loadDesign').mockResolvedValue({ canceled: false, filename: '', design })
        const setDocument = vi.fn()
        const setFile = vi.fn()
        await loadDesign('', setDocument, new OcdConsoleConfig(), vi.fn(), setFile)
        expect(setDocument).toHaveBeenCalledOnce()
        expect(setDocument.mock.calls[0][0].design).toEqual(design)
        expect(setFile).toHaveBeenCalledWith({ name: '', modified: false })
    })

    it('retains the document and file when the picker is cancelled', async () => {
        vi.spyOn(OcdDesignFacade, 'loadDesign').mockResolvedValue({ canceled: true })
        const setDocument = vi.fn()
        const setFile = vi.fn()
        await loadDesign('', setDocument, new OcdConsoleConfig(), vi.fn(), setFile)
        expect(setDocument).not.toHaveBeenCalled()
        expect(setFile).not.toHaveBeenCalled()
    })
})


describe('Landing Zone file failures', () => {
    it('reports the invalid filename and retains the active document', async () => {
        vi.stubGlobal('window', { showOpenFilePicker: vi.fn().mockResolvedValue([{
            getFile: async () => ({ name: 'network.json', text: async () => '{bad json' }),
        }]) })
        const alert = vi.fn()
        vi.stubGlobal('alert', alert)
        const setDocument = vi.fn()
        const setConfig = vi.fn()
        await importFromLandingZoneFiles(setDocument, new OcdConsoleConfig(), setConfig)
        expect(setDocument).not.toHaveBeenCalled()
        expect(setConfig).not.toHaveBeenCalled()
        expect(alert).toHaveBeenCalledWith(expect.stringMatching(/invalid json in network\.json/i))
    })
})

describe('Landing Zone import file safety', () => {
    const network = readFileSync(new URL('./fixtures/network.json', import.meta.url), 'utf8')
    const stubPicker = () => {
        const picker = vi.fn().mockResolvedValue([{ getFile: async () => ({ name: 'network.json', text: async () => network }) }])
        vi.stubGlobal('window', { showOpenFilePicker: picker })
        return picker
    }

    it('detaches the imported design from the previous filename so Save cannot overwrite it', async () => {
        stubPicker()
        const setDocument = vi.fn(), setConfig = vi.fn(), setActiveFile = vi.fn()
        await importFromLandingZoneFiles(setDocument, new OcdConsoleConfig(), setConfig, { activeFile: { name: '/designs/original.okit', modified: false }, setActiveFile })
        expect(setDocument).toHaveBeenCalledOnce()
        expect(setActiveFile).toHaveBeenCalledWith({ name: '', modified: true })
    })

    it('asks before discarding unsaved changes and keeps the design when declined', async () => {
        const picker = stubPicker()
        const confirm = vi.spyOn(OcdDesignFacade, 'discardConfirmation').mockResolvedValue(false)
        const setDocument = vi.fn(), setActiveFile = vi.fn()
        await importFromLandingZoneFiles(setDocument, new OcdConsoleConfig(), vi.fn(), { activeFile: { name: '/designs/original.okit', modified: true }, setActiveFile })
        expect(confirm).toHaveBeenCalledOnce()
        expect(picker).not.toHaveBeenCalled()
        expect(setDocument).not.toHaveBeenCalled()
        expect(setActiveFile).not.toHaveBeenCalled()
    })
})

describe('menu file failures', () => {
    it.each([
        ['Save', 'saveDesign'],
        ['Save As', 'saveDesign'],
        ['Terraform export', 'exportToTerraform'],
    ] as const)('reports %s failures without changing the active document or file', async (action, method) => {
        const { menuItems, createMenuContext } = await import('../Menu')
        const fileMenu = menuItems.find(item => item.label === 'File')!.submenu as import('../Menu').MenuItem[]
        const items = action === 'Terraform export'
            ? fileMenu.find(item => item.label === 'Export')!.submenu as import('../Menu').MenuItem[]
            : fileMenu
        const item = items.find(candidate => candidate.label === (action === 'Terraform export' ? 'Terraform' : action))!
        vi.spyOn(OcdDesignFacade, method).mockRejectedValue(new Error('File operation failed'))
        const alert = vi.fn()
        vi.stubGlobal('alert', alert)
        const { OcdDocument } = await import('../OcdDocument')
        const document = OcdDocument.new()
        const setDocument = vi.fn()
        const setFile = vi.fn()
        item.click!(createMenuContext({ ocdDocument: document, setOcdDocument: setDocument, ocdConsoleConfig: new OcdConsoleConfig(), setOcdConsoleConfig: vi.fn(), activeFile: { name: 'design.okit', modified: true }, setActiveFile: setFile }))
        await vi.waitFor(() => expect(alert).toHaveBeenCalledWith(expect.stringMatching(/file operation failed/i)))
        expect(setDocument).not.toHaveBeenCalled()
        expect(setFile).not.toHaveBeenCalled()
    })
})
