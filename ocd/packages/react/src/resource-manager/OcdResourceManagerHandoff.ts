import { useSyncExternalStore } from 'react'
import type { OcdResourceManagerRecentPlan } from './OcdResourceManagerPlanRegistry'

export type ResourceManagerHandoffFreshness = 'missing' | 'unknown' | 'stale' | 'current'
const contexts = new Map<string, string>()
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())

export const resourceManagerPlanMatchesRequest = (plan: OcdResourceManagerRecentPlan, profile: string, region: string): boolean =>
    plan.profile === profile && plan.region === region

export const resourceManagerHandoffFreshness = (plan: OcdResourceManagerRecentPlan | undefined, digest: string): ResourceManagerHandoffFreshness => {
    if (!plan) return 'missing'
    if (plan.origin === 'designer') return 'current'
    if (!plan.packageDigest?.trim() || !digest.trim()) return 'unknown'
    return plan.packageDigest === digest ? 'current' : 'stale'
}
export const publishResourceManagerPlanContext = (plan: OcdResourceManagerRecentPlan, digest: string): void => {
    if (contexts.get(plan.id) === digest) return
    contexts.set(plan.id, digest)
    changed()
}
export const clearResourceManagerPlanContext = (plan?: OcdResourceManagerRecentPlan): void => {
    if (plan) contexts.delete(plan.id)
    else contexts.clear()
    changed()
}
export const getResourceManagerPlanContext = (plan?: OcdResourceManagerRecentPlan): string => plan ? contexts.get(plan.id) ?? '' : ''
export const useResourceManagerPlanContext = (plan?: OcdResourceManagerRecentPlan): string => useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    () => getResourceManagerPlanContext(plan),
    () => '',
)
export const canApplyResourceManagerPlan = (plan: OcdResourceManagerRecentPlan | undefined, digest: string, ready: boolean): boolean =>
    ready && resourceManagerHandoffFreshness(plan, digest) === 'current'

export const RESOURCE_MANAGER_HANDOFF_EVENT = 'ocd-resource-manager-review'
export const openResourceManagerPlanReview = (plan: OcdResourceManagerRecentPlan): void => {
    window.dispatchEvent(new CustomEvent(RESOURCE_MANAGER_HANDOFF_EVENT, { detail: plan }))
}
