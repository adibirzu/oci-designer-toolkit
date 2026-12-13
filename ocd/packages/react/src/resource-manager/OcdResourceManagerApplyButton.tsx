import type { MouseEventHandler } from 'react'
import type { ResourceManagerHandoffFreshness } from './OcdResourceManagerHandoff'

export const OcdResourceManagerApplyButton = ({ freshness, ready, approval, onApply }: {
    freshness: ResourceManagerHandoffFreshness
    ready: boolean
    approval: string
    onApply: MouseEventHandler<HTMLButtonElement>
}): JSX.Element | null => freshness === 'current' && ready ? (
    <div className='ocd-dialog-button ocd-dialog-cancel-button'>
        <button onClick={onApply} disabled={approval.trim() !== 'APPLY'}>Apply Reviewed Plan</button>
    </div>
) : null
