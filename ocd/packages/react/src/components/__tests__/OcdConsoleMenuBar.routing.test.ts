import { describe, expect, it, vi } from 'vitest'
import { menuItems, type MenuItem } from '../Menu'
import { routeImportsToIntake } from '../OcdConsoleMenuBar'

const fileMenu = (items: MenuItem[]) => items.find(item => item.label === 'File')!.submenu as MenuItem[]

describe('guided intake menu routing', () => {
    it('keeps File > Open on the native handler so save path and Open Recent survive', () => {
        const openIntake = vi.fn()
        const routed = routeImportsToIntake(menuItems, openIntake)
        const nativeOpen = fileMenu(menuItems).find(item => item.label === 'Open')!
        const routedOpen = fileMenu(routed).find(item => item.label === 'Open')!
        expect(routedOpen.click).toBe(nativeOpen.click)
    })

    it('routes each Import entry to its source-specific intake', () => {
        const openIntake = vi.fn()
        const imports = fileMenu(routeImportsToIntake(menuItems, openIntake)).find(item => item.label === 'Import')!.submenu as MenuItem[]
        const pick = (label: string) => imports.find(item => item.label === label)!.click!({} as never)
        pick('Terraform'); pick('Design (.okit / OKIT JSON)'); pick('OCI Landing Zone (LZNG)'); pick('draw.io Diagram')
        expect(openIntake.mock.calls.map(call => call[0])).toEqual(['terraform', 'design', 'lz', 'drawio'])
    })
})
