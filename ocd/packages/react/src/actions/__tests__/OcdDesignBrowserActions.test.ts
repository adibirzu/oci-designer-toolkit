import { afterEach, describe, expect, it, vi } from 'vitest'
import { OcdDesignerBrowserActions } from '../OcdDesignBrowserActions'

afterEach(() => { vi.unstubAllGlobals() })

describe('browser discard confirmation', () => {
    it.each([true, false])('resolves the user choice (%s) instead of always discarding', async (choice) => {
        const confirm = vi.fn().mockReturnValue(choice)
        vi.stubGlobal('confirm', confirm)
        vi.stubGlobal('alert', vi.fn())
        await expect(OcdDesignerBrowserActions.discardConfirmation()).resolves.toBe(choice)
        expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/modified/i))
    })
})
