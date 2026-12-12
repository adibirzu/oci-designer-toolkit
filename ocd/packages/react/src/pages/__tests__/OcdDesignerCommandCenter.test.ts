/*
** Copyright (c) 2026, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import { describe, expect, it } from 'vitest'
import { OcdDesign } from '@ocd/model'
import { hasDesignNonCanvasWork, clampDesignerCommandCenterPosition, designerReplaceNeedsConfirmation, getDesignerCommandCenterActionMetadata, getDesignerCommandCenterMode, REPLACEMENT_ACTIVE_FILE } from '../OcdDesignerCommandCenter'

describe('OcdDesigner command center', () => {
    it('uses the start panel for an empty active canvas', () => {
        expect(getDesignerCommandCenterMode(0)).toBe('empty')
    })

    it('asks before replacing a design with unsaved edits or content on any page', () => {
        // A fresh design carries a default compartment but nothing on any canvas page.
        const fresh = { pageCoordCounts: [0, 0], resourceCount: 1, freshResourceCount: 1, hasNonCanvasWork: false }
        expect(designerReplaceNeedsConfirmation(fresh, { name: '', modified: false })).toBe(false)
        expect(designerReplaceNeedsConfirmation(fresh, { name: 'a.okit', modified: true })).toBe(true)
        expect(designerReplaceNeedsConfirmation({ ...fresh, pageCoordCounts: [0, 3] }, { name: '', modified: false })).toBe(true)
        // An imported model with no layout (e.g. legacy OKIT JSON) is still user work.
        expect(designerReplaceNeedsConfirmation({ ...fresh, resourceCount: 7 }, { name: '', modified: false })).toBe(true)
        // Documentation or variables edited before any resource is placed.
        expect(designerReplaceNeedsConfirmation({ ...fresh, hasNonCanvasWork: true }, { name: '', modified: false })).toBe(true)
    })

    it('treats common defined and freeform tags as work', () => {
        const design = OcdDesign.newDesign()
        expect(hasDesignNonCanvasWork(design)).toBe(false)
        design.model.oci.tags.freeformTags = { team: 'example' }
        expect(hasDesignNonCanvasWork(design)).toBe(true)
        design.model.oci.tags.freeformTags = {}
        design.model.oci.tags.definedTags = { Operations: { owner: 'example' } }
        expect(hasDesignNonCanvasWork(design)).toBe(true)
    })

    it('starts a replacement design unsaved so Save cannot overwrite a same-named file', () => {
        expect(REPLACEMENT_ACTIVE_FILE).toEqual({ name: '', modified: true })
    })

    it('uses compact shortcuts once the active canvas has resources', () => {
        expect(getDesignerCommandCenterMode(1)).toBe('compact')
        expect(getDesignerCommandCenterMode(4)).toBe('compact')
    })

    it('keeps a dragged command center inside the visible designer surface', () => {
        const bounds = {
            containerWidth: 300,
            containerHeight: 220,
            panelWidth: 120,
            panelHeight: 80,
            padding: 8,
        }

        expect(clampDesignerCommandCenterPosition({ x: -20, y: 0 }, bounds)).toEqual({ x: 8, y: 8 })
        expect(clampDesignerCommandCenterPosition({ x: 400, y: 300 }, bounds)).toEqual({ x: 172, y: 132 })
        expect(clampDesignerCommandCenterPosition({ x: 100, y: 90 }, bounds)).toEqual({ x: 100, y: 90 })
    })

    it('exposes a one-click connected Landing Zone alongside the guided entry points', () => {
        const actions = getDesignerCommandCenterActionMetadata()

        expect(actions.map((action) => action.id)).toEqual(expect.arrayContaining(['connected-landing-zone', 'landing-zone', 'ai-architect']))
        expect(actions.find((action) => action.id === 'connected-landing-zone')).toMatchObject({
            label: 'Connected LZ',
            icon: 'LZ+',
            tone: 'primary',
        })
        expect(actions.find((action) => action.id === 'ai-architect')).toMatchObject({
            label: 'AI Architect',
            icon: 'AI',
            title: 'Open AI Architect',
            tone: 'primary',
        })
    })
})
