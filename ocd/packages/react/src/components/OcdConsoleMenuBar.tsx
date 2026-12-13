/*
** Copyright (c) 2021, Andrew Hopkinson.
** Licensed under the GNU GENERAL PUBLIC LICENSE v 3.0 as shown at https://www.gnu.org/licenses/.
*/

import { useContext, useState } from 'react'
import { menuItems, MenuItem, createMenuContext } from './Menu'
import OcdDocument from './OcdDocument'
import { ConsoleMenuProps, OcdActiveFile } from '../types/Console'
import OcdConsoleConfig from './OcdConsoleConfiguration'
import { ActiveFileContext } from '../pages/OcdConsole'
import { useTheme } from '../contexts/OcdThemeContext'
import GuidedIntakeDialog from '../intake/GuidedIntakeDialog'
import { IntakeSource } from '../intake/GuidedIntake'

const OcdConsoleMenuItem = ({ menuItem, depth, ocdDocument, setOcdDocument, ocdConsoleConfig, setOcdConsoleConfig }: any): JSX.Element => {
    const {activeFile, setActiveFile} = useContext(ActiveFileContext)
    const [dropdown, setDropdown] = useState(false)
    const onMouseEnter = () => {setDropdown(true)}
    const onMouseLeave = () => {setDropdown(false)}
    const closeDropdown = () => {setDropdown(!dropdown)}
    const context = createMenuContext({ ocdDocument, setOcdDocument, ocdConsoleConfig, setOcdConsoleConfig, activeFile, setActiveFile })
    const onClick = () => {menuItem.click(context)}
    // console.debug('OcdConsoleMenuItem:', menuItem.label, menuItem.click)
    return (
        <li
        className={`${depth > 0 ? 'ocd-submenu-item' : 'ocd-menu-item'}`}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onClick={closeDropdown}
        aria-hidden
        >
            {menuItem.submenu && Array.isArray(menuItem.submenu) ? (
                <>
                <a href='#' className={`${menuItem.submenu && depth > 0 ? 'ocd-submenu-item-has-submenu' : ''}`} onClick={() => console.info(`Clicked ${menuItem.label}`)}>{menuItem.label}</a>
                <OcdConsoleSubMenu
                    submenus={menuItem.submenu}
                    dropdown={dropdown}
                    depth={depth}
                    ocdConsoleConfig={ocdConsoleConfig} 
                    setOcdConsoleConfig={(ocdConsoleConfig: OcdConsoleConfig) => setOcdConsoleConfig(ocdConsoleConfig)} 
                    ocdDocument={ocdDocument} 
                    setOcdDocument={(ocdDocument: OcdDocument) => setOcdDocument(ocdDocument)}
                />
                </>
            ) : menuItem.submenu && menuItem.submenu(context).length > 0 ? (
                <>
                <a href='#' className={`${menuItem.submenu && depth > 0 ? 'ocd-submenu-item-has-submenu' : ''}`} onClick={() => console.info(`Clicked ${menuItem.label}`)}>{menuItem.label}</a>
                <OcdConsoleSubMenu
                    submenus={menuItem.submenu(context)}
                    dropdown={dropdown}
                    depth={depth}
                    ocdConsoleConfig={ocdConsoleConfig} 
                    setOcdConsoleConfig={(ocdConsoleConfig: OcdConsoleConfig) => setOcdConsoleConfig(ocdConsoleConfig)} 
                    ocdDocument={ocdDocument} 
                    setOcdDocument={(ocdDocument: OcdDocument) => setOcdDocument(ocdDocument)}
                />
                </>
            ) : menuItem.click ? (
                <a href='#' onClick={onClick} className={menuItem.class ? `ocd-menu-item-icon  ${menuItem.class}` : ''}>{menuItem.label}</a>
            ) : (
                <a href='#' onClick={() => console.info(`Clicked ${menuItem.label}`)}>{menuItem.label}</a>
            )}
        </li>
    )
}

const OcdConsoleSubMenu = ({ submenus, dropdown, depth, ocdDocument, setOcdDocument, ocdConsoleConfig, setOcdConsoleConfig }: any): JSX.Element => {
    depth += 1
    return (
        <ul 
        className={`ocd-dropdown-menu ${depth > 1 ? 'ocd-dropdown-submenu' : ''} ${dropdown ? 'show' : ''}`}
        >
            {submenus.map((menuItem: MenuItem, idx: number): any => {
                return (<OcdConsoleMenuItem 
                            menuItem={menuItem} 
                            depth={depth} 
                            ocdConsoleConfig={ocdConsoleConfig} 
                            setOcdConsoleConfig={(ocdConsoleConfig: OcdConsoleConfig) => setOcdConsoleConfig(ocdConsoleConfig)} 
                            ocdDocument={ocdDocument} 
                            setOcdDocument={(ocdDocument: OcdDocument) => setOcdDocument(ocdDocument)}
                            key={idx}
                        />)
            })}
        </ul>
    )
}

const INTAKE_SOURCE_BY_LABEL: Record<string, IntakeSource> = { 'Terraform': 'terraform', 'OKIT Json': 'design', 'OCI Landing Zone (LZNG)': 'lz', 'draw.io Diagram': 'drawio' }

/**
 * Route File > Import entries through the guided intake dialog. File > Open is
 * deliberately left on the native handler: it keeps the absolute save path,
 * Open Recent bookkeeping and the discard prompt that a browser File lacks.
 */
export const routeImportsToIntake = (items: MenuItem[], openIntake: (source: IntakeSource) => void): MenuItem[] => items.map(item => {
    if (item.label !== 'File' || !Array.isArray(item.submenu)) return item
    return { ...item, submenu: item.submenu.map(child => {
        if (child.label !== 'Import' || !Array.isArray(child.submenu)) return child
        return { ...child, submenu: child.submenu.map(entry => INTAKE_SOURCE_BY_LABEL[entry.label] ? { ...entry, label: entry.label === 'OKIT Json' ? 'Design (.okit / OKIT JSON)' : entry.label, click: () => openIntake(INTAKE_SOURCE_BY_LABEL[entry.label]) } : entry) }
    }) }
})

const OcdConsoleMenu = ({ ocdDocument, setOcdDocument, ocdConsoleConfig, setOcdConsoleConfig }: ConsoleMenuProps): JSX.Element => {
    const { setActiveFile } = useContext(ActiveFileContext)
    const [intakeSource, setIntakeSource] = useState<IntakeSource | null>(null)
    const routedItems = routeImportsToIntake(menuItems, setIntakeSource)
    return (
        <>
        {intakeSource && <GuidedIntakeDialog initialSource={intakeSource} onClose={() => setIntakeSource(null)} setOcdDocument={setOcdDocument} ocdConsoleConfig={ocdConsoleConfig} setOcdConsoleConfig={setOcdConsoleConfig} setActiveFile={setActiveFile} />}
        <ul className='ocd-console-main-menu'>
            {routedItems.filter((menuItem: MenuItem, idx: number) => !menuItem.view || menuItem.view === ocdConsoleConfig.config.displayPage).map((menuItem: MenuItem, idx: number): any => {
                const depth = 0
                return (
                    <OcdConsoleMenuItem 
                        menuItem={menuItem} 
                        depth={depth} 
                        ocdConsoleConfig={ocdConsoleConfig} 
                        setOcdConsoleConfig={(ocdConsoleConfig: OcdConsoleConfig) => setOcdConsoleConfig(ocdConsoleConfig)} 
                        ocdDocument={ocdDocument} 
                        setOcdDocument={(ocdDocument: OcdDocument) => setOcdDocument(ocdDocument)}
                        key={idx} 
                    />
                )
            })}
        </ul>
        </>
    )
}

const OcdConsoleMenuBar = ({ ocdDocument, setOcdDocument, ocdConsoleConfig, setOcdConsoleConfig }: ConsoleMenuProps): JSX.Element => {
    const theme = useTheme()
    const divClassName = `ocd-console-menu-bar ocd-console-menubar-default-theme ocd-console-menubar-${theme}-theme`
    return (
        <div className={divClassName}>
            <OcdConsoleMenu 
                ocdConsoleConfig={ocdConsoleConfig} 
                setOcdConsoleConfig={(ocdConsoleConfig: OcdConsoleConfig) => setOcdConsoleConfig(ocdConsoleConfig)} 
                ocdDocument={ocdDocument} 
                setOcdDocument={(ocdDocument: OcdDocument) => setOcdDocument(ocdDocument)}
            />
        </div>
    )
}

export default OcdConsoleMenuBar