import { describe, expect, it, vi } from 'vitest'
import { createMenuContext, menuItems, type MenuItem } from '../Menu'
import { OcdConsoleConfig } from '../OcdConsoleConfiguration'
import { OcdDocument } from '../OcdDocument'

describe('menu context', () => {
    it('takes an immutable snapshot of the supplied bindings', () => {
        const input = { ocdDocument: OcdDocument.new(), setOcdDocument: vi.fn(), ocdConsoleConfig: new OcdConsoleConfig(), setOcdConsoleConfig: vi.fn(), activeFile: { name: '', modified: false }, setActiveFile: vi.fn() }
        const context = createMenuContext(input)
        expect(Object.isFrozen(context)).toBe(true)
        expect(context).not.toBe(input)
        input.setActiveFile = vi.fn()
        expect(context.setActiveFile).not.toBe(input.setActiveFile)
    })
    it('limits static menu handler arity and preserves the Library action', () => {
        const check = (items: MenuItem[]) => items.forEach(item => {
            if (item.click) expect(item.click.length, item.label).toBeLessThanOrEqual(2)
            if (Array.isArray(item.submenu)) check(item.submenu)
        })
        check(menuItems)
        const config = new OcdConsoleConfig()
        const setConfig = vi.fn()
        const context = createMenuContext({ ocdDocument: OcdDocument.new(), setOcdDocument: vi.fn(), ocdConsoleConfig: config, setOcdConsoleConfig: setConfig, activeFile: { name: '', modified: false }, setActiveFile: vi.fn() })
        menuItems.find(item => item.label === 'Library')!.click!(context)
        expect(config.config.displayPage).toBe('library')
        expect(setConfig).toHaveBeenCalledOnce()
    })
})

describe('menu action behavior', () => {
    const makeContext = (modified = false) => {
        const config = new OcdConsoleConfig()
        const setDocument = vi.fn(), setFile = vi.fn(), setConfig = vi.fn()
        const context = createMenuContext({ ocdDocument: OcdDocument.new(), setOcdDocument: setDocument, ocdConsoleConfig: config, setOcdConsoleConfig: setConfig, activeFile: { name: 'sample.okit', modified }, setActiveFile: setFile })
        return { context, config, setDocument, setFile, setConfig }
    }
    const item = (label: string) => (menuItems.find(entry => entry.label === 'File')!.submenu as MenuItem[]).find(entry => entry.label === label)!

    it('generates recent items and opens the selected filename', async () => {
        const { OcdDesignFacade } = await import('../../facade/OcdDesignFacade')
        const { context, config, setDocument, setFile } = makeContext()
        config.config.recentDesigns = ['first.okit', 'second.okit']
        const load = vi.spyOn(OcdDesignFacade, 'loadDesign').mockResolvedValue({ canceled: true })
        const submenu = item('Open Recent').submenu as (ctx: typeof context) => MenuItem[]
        const entries = submenu(context)
        expect(entries.map(entry => entry.label)).toEqual(['first.okit', 'second.okit'])
        expect(entries.every(entry => entry.click!.length <= 2)).toBe(true)
        entries[1].click!(context)
        await vi.waitFor(() => expect(load).toHaveBeenCalledWith('second.okit'))
        expect(setDocument).not.toHaveBeenCalled()
        expect(setFile).not.toHaveBeenCalled()
        load.mockRestore()
    })

    it('opens a recent design after discard is confirmed', async () => {
        const { OcdDesignFacade } = await import('../../facade/OcdDesignFacade')
        const { OcdConfigFacade } = await import('../../facade/OcdConfigFacade')
        const { OcdDesign } = await import('@ocd/model')
        const { context, config, setDocument, setFile } = makeContext(true)
        config.config.recentDesigns = ['first.okit']
        const confirm = vi.spyOn(OcdDesignFacade, 'discardConfirmation').mockResolvedValue(true)
        const design = OcdDesign.newDesign()
        const load = vi.spyOn(OcdDesignFacade, 'loadDesign').mockResolvedValue({ canceled: false, filename: 'first.okit', design })
        const loadConfig = vi.spyOn(OcdConfigFacade, 'loadConsoleConfig').mockRejectedValue(new Error('unavailable'))
        const saveConfig = vi.spyOn(OcdConfigFacade, 'saveConsoleConfig').mockResolvedValue(undefined as never)
        const submenu = item('Open Recent').submenu as (ctx: typeof context) => MenuItem[]
        submenu(context)[0].click!(context)
        await vi.waitFor(() => expect(setFile).toHaveBeenCalledWith({ name: 'first.okit', modified: false }))
        expect(load).toHaveBeenCalledWith('first.okit')
        expect(setDocument.mock.calls[0][0].design).toEqual(design)
        expect(config.config.displayPage).toBe('designer')
        await vi.waitFor(() => expect(saveConfig).toHaveBeenCalled())
        confirm.mockRestore(); load.mockRestore(); loadConfig.mockRestore(); saveConfig.mockRestore()
    })

    it('generates empty recent menus when there are no recent designs', () => {
        const { context, config } = makeContext()
        config.config.recentDesigns = []
        const submenu = item('Open Recent').submenu as (ctx: typeof context) => MenuItem[]
        expect(submenu(context)).toEqual([])
    })

    it('does not open a recent file when discard is declined', async () => {
        const { OcdDesignFacade } = await import('../../facade/OcdDesignFacade')
        const { context, config } = makeContext(true)
        config.config.recentDesigns = ['first.okit']
        const confirm = vi.spyOn(OcdDesignFacade, 'discardConfirmation').mockResolvedValue(false)
        const load = vi.spyOn(OcdDesignFacade, 'loadDesign')
        const submenu = item('Open Recent').submenu as (ctx: typeof context) => MenuItem[]
        submenu(context)[0].click!(context)
        await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce())
        await Promise.resolve()
        expect(load).not.toHaveBeenCalled()
        confirm.mockRestore(); load.mockRestore()
    })

    it('creates a new document and clears the active file', () => {
        const { context, config, setDocument, setFile, setConfig } = makeContext()
        item('New').click!(context)
        expect(setDocument).toHaveBeenCalledOnce()
        expect(setFile).toHaveBeenCalledWith({ name: '', modified: false })
        expect(config.config.displayPage).toBe('designer')
        expect(setConfig).toHaveBeenCalledOnce()
    })

    it('uses the existing filename when saving and updates the active file on success', async () => {
        const { OcdDesignFacade } = await import('../../facade/OcdDesignFacade')
        const { OcdConfigFacade } = await import('../../facade/OcdConfigFacade')
        const { context, setFile } = makeContext()
        const save = vi.spyOn(OcdDesignFacade, 'saveDesign').mockResolvedValue({ canceled: false, filename: 'saved.okit' })
        const loadConfig = vi.spyOn(OcdConfigFacade, 'loadConsoleConfig').mockRejectedValue(new Error('unavailable'))
        const saveConfig = vi.spyOn(OcdConfigFacade, 'saveConsoleConfig').mockResolvedValue(undefined as never)
        item('Save').click!(context)
        await vi.waitFor(() => expect(setFile).toHaveBeenCalledWith({ name: 'saved.okit', modified: false }))
        expect(save).toHaveBeenCalledWith(context.ocdDocument.design, 'sample.okit')
        await vi.waitFor(() => expect(saveConfig).toHaveBeenCalled())
        save.mockRestore(); loadConfig.mockRestore(); saveConfig.mockRestore()
    })
})
