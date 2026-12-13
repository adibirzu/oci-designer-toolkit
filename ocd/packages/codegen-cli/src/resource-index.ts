/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import fs from 'node:fs'
import path from 'node:path'
import type { OcdCodeGenerator } from '@ocd/codegen'

/** Write via rename so other paths hard-linked to the old body keep it. */
function replaceFile(file: string, content: string) {
    const temp = `${file}.${process.pid}.tmp`
    fs.writeFileSync(temp, content)
    fs.renameSync(temp, file)
}

/**
 * Keep one generated resource index body shared by hard links, without letting a
 * single generator run change what another package exports. Only the consumer
 * whose own index IS the canonical path may replace it. Any other consumer links
 * to the canonical body when it is identical, and otherwise writes a standalone
 * copy (breaking the link) until the owner regenerates and they converge again.
 */
export function writeSharedResourceIndex(generator: OcdCodeGenerator, destination: string, canonical: string) {
    const alias = path.resolve(destination, 'resources/generated/resource-index.ts')
    canonical = path.resolve(canonical)
    const content = generator.sharedResourceIndexContent()
    const canonicalBody = fs.existsSync(canonical) ? fs.readFileSync(canonical, 'utf8') : undefined
    const ownsCanonical = canonical === alias

    if (ownsCanonical || canonicalBody === undefined) {
        fs.mkdirSync(path.dirname(canonical), { recursive: true })
        if (canonicalBody !== content) replaceFile(canonical, content)
    }

    if (!ownsCanonical) {
        fs.mkdirSync(path.dirname(alias), { recursive: true })
        const target = fs.lstatSync(alias, { throwIfNoEntry: false })
        if (fs.readFileSync(canonical, 'utf8') === content) {
            // Hard links share one body while TypeScript and bundlers resolve each path's local classes.
            const source = fs.statSync(canonical)
            if (target?.dev !== source.dev || target.ino !== source.ino) {
                if (target) fs.unlinkSync(alias)
                fs.linkSync(canonical, alias)
            }
            // The owner only ever replaces the canonical by rename, so the linked inode is
            // immutable: re-reading it detects a concurrent regeneration since the compare.
            if (fs.readFileSync(alias, 'utf8') !== content) {
                fs.unlinkSync(alias)
                fs.writeFileSync(alias, content)
            }
        } else {
            if (target) fs.unlinkSync(alias)
            fs.writeFileSync(alias, content)
        }
    }

    fs.writeFileSync(path.join(destination, 'resources.ts'),
        generator.sharedResourceIndexReExport('./resources/generated/resource-index.js'))
}
