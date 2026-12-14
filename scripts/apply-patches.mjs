/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Extract package name (including @scope/) from a patch-package filename. */
export function parsePatchPackageName(filename) {
    if (!filename.endsWith('.patch')) return null
    const base = filename.slice(0, -'.patch'.length)
    const parts = base.split('+')
    if (parts[0].startsWith('@') && parts.length >= 3) {
        return `${parts[0]}/${parts[1]}`
    }
    if (!parts[0].startsWith('@') && parts.length >= 2 && parts[0]) {
        return parts[0]
    }
    return null
}

function readOptionalDeps(manifestPath, target) {
    if (!fs.existsSync(manifestPath)) return
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    for (const dep of Object.keys(manifest.optionalDependencies || {})) {
        target.add(dep)
    }
}

/** Collect all optionalDependencies declared in the root and workspace manifests. */
export function collectOptionalDependencies(cwd) {
    const optional = new Set()
    readOptionalDeps(path.join(cwd, 'package.json'), optional)
    const packagesDir = path.join(cwd, 'packages')
    if (fs.existsSync(packagesDir)) {
        for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
            if (entry.isDirectory()) {
                readOptionalDeps(path.join(packagesDir, entry.name, 'package.json'), optional)
            }
        }
    }
    return optional
}

function isPackageInstalled(cwd, pkgName) {
    const parts = pkgName.split('/')
    return fs.existsSync(path.join(cwd, 'node_modules', ...parts, 'package.json'))
}

/** Plan whether to skip, run full patches, or run filtered patches in a temp dir. */
export function planPatchExecution(cwd) {
    const patchesDir = path.join(cwd, 'patches')
    if (!fs.existsSync(patchesDir)) {
        return { action: 'skip', skippedOptional: [], applicableFiles: [] }
    }
    const patchFiles = fs.readdirSync(patchesDir)
        .filter((name) => name.endsWith('.patch'))
        .sort()
    if (patchFiles.length === 0) {
        return { action: 'skip', skippedOptional: [], applicableFiles: [] }
    }

    const optionalDeps = collectOptionalDependencies(cwd)
    const skippedOptional = []
    const applicableFiles = []

    for (const file of patchFiles) {
        const pkgName = parsePatchPackageName(file)
        if (pkgName && optionalDeps.has(pkgName) && !isPackageInstalled(cwd, pkgName)) {
            skippedOptional.push(pkgName)
        } else {
            applicableFiles.push(file)
        }
    }

    if (applicableFiles.length === 0) {
        return { action: 'skip', skippedOptional, applicableFiles: [] }
    }
    if (skippedOptional.length === 0) {
        return { action: 'run', skippedOptional: [], applicableFiles }
    }
    return { action: 'run-filtered', skippedOptional, applicableFiles }
}

function defaultRunPatchPackage(cwd, args) {
    const pkgEntry = path.join(cwd, 'node_modules', 'patch-package', 'dist', 'index.js')
    if (fs.existsSync(pkgEntry)) {
        execFileSync(process.execPath, [pkgEntry, ...args], { cwd, stdio: 'inherit' })
        return
    }
    const binName = process.platform === 'win32' ? 'patch-package.cmd' : 'patch-package'
    const binPath = path.join(cwd, 'node_modules', '.bin', binName)
    execFileSync(binPath, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
}

/** Apply applicable patches, skipping optionalDependencies absent on this OS. */
export function runApplyPatches({
    cwd = process.cwd(),
    runPatchPackage = (args) => defaultRunPatchPackage(cwd, args),
} = {}) {
    const plan = planPatchExecution(cwd)
    if (plan.skippedOptional.length > 0) {
        console.log(`[postinstall] Skipping patches for absent optional dependencies: ${plan.skippedOptional.join(', ')}`)
    }
    if (plan.action === 'skip') {
        return plan
    }
    if (plan.action === 'run') {
        runPatchPackage([])
        return plan
    }

    const tempDir = fs.mkdtempSync(path.join(cwd, '.tmp-patches-'))
    try {
        for (const file of plan.applicableFiles) {
            fs.copyFileSync(path.join(cwd, 'patches', file), path.join(tempDir, file))
        }
        const relPatchDir = path.relative(cwd, tempDir)
        runPatchPackage(['--patch-dir', relPatchDir])
        return plan
    } finally {
        fs.rmSync(tempDir, { recursive: true, force: true })
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    runApplyPatches()
}
