/*
** Copyright (c) 2026, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import type { OcdDesign } from '@ocd/model'

export const hasDesignNonCanvasWork = (design: OcdDesign): boolean =>
    Boolean(design.metadata.documentation?.trim()) || design.view.pages.some((page) => Boolean(page.documentation?.trim())) ||
    Object.values(design.model).some((model) => (model?.vars?.length ?? 0) > 0) ||
    Object.keys(design.model.oci.tags?.freeformTags ?? {}).length > 0 ||
    Object.values(design.model.oci.tags?.definedTags ?? {}).some((tags) => Object.keys(tags).length > 0)

export type DesignerActionTone = 'primary' | 'standard'

export interface DesignerCommandCenterPosition {
    readonly x: number
    readonly y: number
}

export interface DesignerCommandCenterBounds {
    readonly containerWidth: number
    readonly containerHeight: number
    readonly panelWidth: number
    readonly panelHeight: number
    readonly padding?: number
}

export type DesignerCommandCenterActionId =
    | 'connected-landing-zone' | 'landing-zone' | 'ai-architect' | 'terraform' | 'lz-json'
    | 'open' | 'drawio' | 'template' | 'discovery' | 'palette'

export interface DesignerCommandCenterActionMetadata {
    readonly id: DesignerCommandCenterActionId
    readonly label: string
    readonly icon: string
    readonly title: string
    readonly tone?: DesignerActionTone
}

export interface DesignerReplaceState {
    pageCoordCounts: number[]
    resourceCount: number
    freshResourceCount: number
    /** Documentation, variables or other design data edited outside the canvas. */
    hasNonCanvasWork: boolean
}

/** A replacement design is new: Save must prompt, never reuse a guessed path. */
export const REPLACEMENT_ACTIVE_FILE = Object.freeze({ name: '', modified: true })

/**
 * Replacing the whole document must be confirmed when unsaved edits or canvas
 * content (on any page) could be lost, including model resources without layout.
 * A fresh design's default resources (its compartment) are not user work.
 */
export const designerReplaceNeedsConfirmation = (state: DesignerReplaceState, activeFile: { modified: boolean }): boolean =>
    activeFile.modified || state.hasNonCanvasWork || state.pageCoordCounts.some((count) => count > 0) || state.resourceCount > state.freshResourceCount

export const getDesignerCommandCenterMode = (coordsCount: number): 'empty' | 'compact' => coordsCount === 0 ? 'empty' : 'compact'

export const getDesignerCommandCenterActionMetadata = (): DesignerCommandCenterActionMetadata[] => [
    { id: 'connected-landing-zone', label: 'Connected LZ', icon: 'LZ+', title: 'Create a connected Landing Zone foundation on the canvas', tone: 'primary' },
    { id: 'landing-zone', label: 'Build from Landing Zone', icon: 'LZ', title: 'Open Landing Zone Next-Gen', tone: 'primary' },
    { id: 'ai-architect', label: 'AI Architect', icon: 'AI', title: 'Open AI Architect', tone: 'primary' },
    { id: 'terraform', label: 'Import Terraform', icon: 'TF', title: 'Import Terraform into the Designer' },
    { id: 'lz-json', label: 'Import LZ JSON', icon: 'JS', title: 'Import generated Landing Zone JSON files' },
    { id: 'open', label: 'Open Design', icon: 'OP', title: 'Open an OCD design file' },
    { id: 'drawio', label: 'Import draw.io', icon: 'DI', title: 'Import an uncompressed draw.io diagram' },
    { id: 'template', label: 'Use Template', icon: 'TP', title: 'Open architecture templates' },
    { id: 'discovery', label: 'Discovery', icon: 'DS', title: 'Open OCI Discovery' },
    { id: 'palette', label: 'Add Manually', icon: 'AD', title: 'Show the resource palette' },
]

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

export const clampDesignerCommandCenterPosition = (position: DesignerCommandCenterPosition, bounds: DesignerCommandCenterBounds): DesignerCommandCenterPosition => {
    const padding = bounds.padding ?? 8
    const maxX = Math.max(padding, bounds.containerWidth - bounds.panelWidth - padding)
    const maxY = Math.max(padding, bounds.containerHeight - bounds.panelHeight - padding)
    return { x: clamp(position.x, padding, maxX), y: clamp(position.y, padding, maxY) }
}
