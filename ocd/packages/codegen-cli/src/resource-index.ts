/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import fs from 'node:fs'
import path from 'node:path'
import type { OcdCodeGenerator } from '@ocd/codegen'

export function writeSharedResourceIndex(generator: OcdCodeGenerator, destination: string, canonical: string) {
    const alias = path.resolve(destination, 'resources/generated/resource-index.ts')
    canonical = path.resolve(canonical)
    const content = generator.sharedResourceIndexContent()
    fs.mkdirSync(path.dirname(canonical), { recursive: true })
    if (!fs.existsSync(canonical) || fs.readFileSync(canonical, 'utf8') !== content) {
        // Replace via rename (new inode) instead of writing in place: sibling consumers
        // hard-linked to the old body keep it until their own generator re-links, so a
        // single-generator run cannot export classes those packages have not generated.
        const temp = `${canonical}.${process.pid}.tmp`
        fs.writeFileSync(temp, content)
        fs.renameSync(temp, canonical)
    }

    if (canonical !== alias) {
        fs.mkdirSync(path.dirname(alias), { recursive: true })
        // Hard links share one body while TypeScript and bundlers resolve each path's local classes.
        const source = fs.statSync(canonical)
        const target = fs.lstatSync(alias, { throwIfNoEntry: false })
        if (target?.dev !== source.dev || target.ino !== source.ino) {
            if (target) fs.unlinkSync(alias)
            fs.linkSync(canonical, alias)
        }
    }

    fs.writeFileSync(path.join(destination, 'resources.ts'),
        generator.sharedResourceIndexReExport('./resources/generated/resource-index.js'))
}
