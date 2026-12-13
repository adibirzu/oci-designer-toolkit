import { useCallback, useEffect, useState } from 'react'
import { OcdResourceManagerPlanReviewPanel, useResourceManagerPlanReview } from './OcdResourceManagerPlanReview'
import {
    loadResourceManagerRecentPlans,
    removeResourceManagerRecentPlan,
    type OcdResourceManagerRecentPlan,
} from './OcdResourceManagerPlanRegistry'
import { resourceManagerHandoffFreshness, useResourceManagerPlanContext } from './OcdResourceManagerHandoff'
import { OcdResourceManagerRecentPlans } from './OcdResourceManagerRecentPlans'

export interface OcdResourceManagerRecentPlansDrawerProps {
    onClose: () => void
    open: boolean
    requestedPlan?: OcdResourceManagerRecentPlan
}

export const formatResourceManagerRecentPlanJobCount = (count: number): string =>
    `${count} local ${count === 1 ? 'job' : 'jobs'}`

/**
 * Designer PLANs are applied from the export dialog that built them. Discovery
 * PLANs have no in-app apply path (apply authorization is out of scope), so the
 * drawer must not promise one.
 */
export const resourceManagerDrawerReadyMessage = (origin: OcdResourceManagerRecentPlan['origin'] | undefined, freshness: string): string => {
    if (freshness !== 'current') return 'Apply is unavailable until the plan is current.'
    return origin === 'discovery'
        ? 'Plan succeeded. Review only: Discovery PLANs are not applied from Designer; review and apply the job in OCI Resource Manager.'
        : 'Plan succeeded. Open the Resource Manager export dialog to apply with explicit confirmation.'
}

export const useResourceManagerRecentPlanCount = (): number => {
    const [count, setCount] = useState(0)
    useEffect(() => {
        const refreshCount = () => setCount(loadResourceManagerRecentPlans().length)
        refreshCount()
        const interval = setInterval(refreshCount, 5000)
        window.addEventListener('storage', refreshCount)
        return () => {
            clearInterval(interval)
            window.removeEventListener('storage', refreshCount)
        }
    }, [])
    return count
}

export const OcdResourceManagerRecentPlansDrawer = ({
    onClose,
    open,
    requestedPlan,
}: OcdResourceManagerRecentPlansDrawerProps): JSX.Element | null => {
    const [plans, setPlans] = useState<OcdResourceManagerRecentPlan[]>([])
    const [selectedPlan, setSelectedPlan] = useState<OcdResourceManagerRecentPlan | undefined>(undefined)
    const currentDigest = useResourceManagerPlanContext(selectedPlan)
    const freshness = resourceManagerHandoffFreshness(selectedPlan, currentDigest)
    const { planReview, planReviewError } = useResourceManagerPlanReview({
        profile: selectedPlan?.profile ?? '',
        region: selectedPlan?.region ?? '',
        jobId: selectedPlan?.jobId ?? '',
        timeoutMessage: 'Plan job is still running. Leave this drawer open or return later from Recent PLAN history.',
    })

    const refreshPlans = useCallback(() => {
        setPlans(loadResourceManagerRecentPlans())
    }, [])

    useEffect(() => {
        if (!open) return
        refreshPlans()
    }, [open, refreshPlans])

    useEffect(() => {
        if (!open) return undefined
        const onStorage = () => refreshPlans()
        const interval = setInterval(refreshPlans, 5000)
        window.addEventListener('storage', onStorage)
        return () => {
            clearInterval(interval)
            window.removeEventListener('storage', onStorage)
        }
    }, [open, refreshPlans])

    useEffect(() => { if (open && requestedPlan) setSelectedPlan(requestedPlan) }, [open, requestedPlan])

    const onReview = (plan: OcdResourceManagerRecentPlan) => {
        setSelectedPlan(plan)
    }

    const onForget = (plan: OcdResourceManagerRecentPlan) => {
        removeResourceManagerRecentPlan(plan.id)
        const nextPlans = loadResourceManagerRecentPlans()
        setPlans(nextPlans)
        if (selectedPlan?.id === plan.id) setSelectedPlan(undefined)
    }

    if (!open) return null

    return (
        <aside className='ocd-resource-manager-plan-drawer' aria-label='Recent Resource Manager PLAN jobs'>
            <div className='ocd-resource-manager-plan-drawer-header'>
                <div>
                    <strong>Recent PLAN history</strong>
                    <span>{formatResourceManagerRecentPlanJobCount(plans.length)}</span>
                </div>
                <button type='button' onClick={onClose}>Close</button>
            </div>
            <OcdResourceManagerRecentPlans
                limit={10}
                onForget={onForget}
                onReview={onReview}
                plans={plans}
            />
            {selectedPlan && <div role='status'>Plan freshness: {freshness}{freshness !== 'current' && ' — apply unavailable.'}</div>}
            {selectedPlan && (
                <OcdResourceManagerPlanReviewPanel
                    lifecycleState='LOADED'
                    messages={{
                        waiting: `Polling Resource Manager PLAN ${selectedPlan.jobId}...`,
                        ready: resourceManagerDrawerReadyMessage(selectedPlan.origin, freshness),
                    }}
                    planReview={planReview}
                    planReviewError={planReviewError}
                    title={`Plan review: ${selectedPlan.stackName}`}
                />
            )}
        </aside>
    )
}
