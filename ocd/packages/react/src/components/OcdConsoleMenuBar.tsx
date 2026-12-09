/*
** Copyright (c) 2021, Andrew Hopkinson.
** Licensed under the GNU GENERAL PUBLIC LICENSE v 3.0 as shown at https://www.gnu.org/licenses/.
*/

import { useContext, useState } from 'react'
import { menuItems, MenuItem } from './Menu'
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
    const onClick = () => {menuItem.click(ocdDocument, (ocdDocument: OcdDocument) => setOcdDocument(ocdDocument), ocdConsoleConfig, (ocdConsoleConfig: OcdConsoleConfig) => setOcdConsoleConfig(ocdConsoleConfig), activeFile, (activeFile: OcdActiveFile) => setActiveFile(activeFile))}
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
            ) : menuItem.submenu && menuItem.submenu(ocdConsoleConfig, ocdDocument).length > 0 ? (
                <>
                <a href='#' className={`${menuItem.submenu && depth > 0 ? 'ocd-submenu-item-has-submenu' : ''}`} onClick={() => console.info(`Clicked ${menuItem.label}`)}>{menuItem.label}</a>
                <OcdConsoleSubMenu
                    submenus={menuItem.submenu(ocdConsoleConfig, ocdDocument)}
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

const OcdConsoleMenu = ({ ocdDocument, setOcdDocument, ocdConsoleConfig, setOcdConsoleConfig }: ConsoleMenuProps): JSX.Element => {
    const { setActiveFile } = useContext(ActiveFileContext)
    const [intakeSource, setIntakeSource] = useState<IntakeSource | null>(null)
    const sourceByLabel: Record<string, IntakeSource> = { 'Terraform': 'terraform', 'OKIT Json': 'design', 'OCI Landing Zone (LZNG)': 'lz', 'draw.io Diagram': 'drawio' }
    const routedItems = menuItems.map(item => {
        if (item.label !== 'File' || !Array.isArray(item.submenu)) return item
        return { ...item, submenu: item.submenu.map(child => {
            if (child.label === 'Open') return { ...child, click: () => setIntakeSource('design') }
            if (child.label !== 'Import' || !Array.isArray(child.submenu)) return child
            return { ...child, submenu: child.submenu.map(entry => sourceByLabel[entry.label] ? { ...entry, label: entry.label === 'OKIT Json' ? 'Design (.okit / OKIT JSON)' : entry.label, click: () => setIntakeSource(sourceByLabel[entry.label]) } : entry) }
        }) }
    })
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