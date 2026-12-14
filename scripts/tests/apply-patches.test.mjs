import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
    collectOptionalDependencies,
    parsePatchPackageName,
    planPatchExecution,
    runApplyPatches,
} from '../apply-patches.mjs'

function makeFixtureRepo({
    optionalDependencies = {},
    workspaceOptional = {},
    patches = [],
    installedPackages = [],
} = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apply-patches-test-'))
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'test-root',
        optionalDependencies,
    }))
    if (Object.keys(workspaceOptional).length > 0) {
        const wsDir = path.join(dir, 'packages', 'desktop')
        fs.mkdirSync(wsDir, { recursive: true })
        fs.writeFileSync(path.join(wsDir, 'package.json'), JSON.stringify({
            name: 'test-desktop',
            optionalDependencies: workspaceOptional,
        }))
    }
    if (patches.length > 0) {
        fs.mkdirSync(path.join(dir, 'patches'), { recursive: true })
        for (const file of patches) {
            fs.writeFileSync(path.join(dir, 'patches', file), `diff for ${file}\n`)
        }
    }
    for (const pkg of installedPackages) {
        const pkgDir = path.join(dir, 'node_modules', ...pkg.split('/'))
        fs.mkdirSync(pkgDir, { recursive: true })
        fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ name: pkg, version: '1.0.0' }))
    }
    return dir
}

test('parses unscoped and scoped patch filenames', () => {
    assert.equal(parsePatchPackageName('appdmg+0.6.6.patch'), 'appdmg')
    assert.equal(parsePatchPackageName('@scope+pkg+1.2.3.patch'), '@scope/pkg')
    assert.equal(parsePatchPackageName('not-a-patch.txt'), null)
})

test('collects optionalDependencies from root and workspace manifests', () => {
    const dir = makeFixtureRepo({
        optionalDependencies: { 'root-opt': '^1.0.0' },
        workspaceOptional: { appdmg: '^0.6.6' },
    })
    try {
        const optionals = collectOptionalDependencies(dir)
        assert.deepEqual([...optionals].sort(), ['appdmg', 'root-opt'])
    } finally {
        fs.rmSync(dir, { recursive: true, force: true })
    }
})

test('skips optional patches whose package is absent from node_modules', () => {
    const dir = makeFixtureRepo({
        workspaceOptional: { appdmg: '^0.6.6' },
        patches: ['appdmg+0.6.6.patch'],
        installedPackages: [],
    })
    try {
        const plan = planPatchExecution(dir)
        assert.deepEqual(plan, {
            action: 'skip',
            skippedOptional: ['appdmg'],
            applicableFiles: [],
        })
        let invoked = false
        const result = runApplyPatches({
            cwd: dir,
            runPatchPackage: () => {
                invoked = true
            },
        })
        assert.equal(invoked, false)
        assert.deepEqual(result, plan)
    } finally {
        fs.rmSync(dir, { recursive: true, force: true })
    }
})

test('runs patch-package directly when optional package is present', () => {
    const dir = makeFixtureRepo({
        workspaceOptional: { appdmg: '^0.6.6' },
        patches: ['appdmg+0.6.6.patch'],
        installedPackages: ['appdmg'],
    })
    try {
        const plan = planPatchExecution(dir)
        assert.deepEqual(plan, {
            action: 'run',
            skippedOptional: [],
            applicableFiles: ['appdmg+0.6.6.patch'],
        })
        const calls = []
        runApplyPatches({
            cwd: dir,
            runPatchPackage: (args) => calls.push(args),
        })
        assert.deepEqual(calls, [[]])
    } finally {
        fs.rmSync(dir, { recursive: true, force: true })
    }
})

test('keeps absent non-optional patches in applicableFiles so patch-package fails loudly', () => {
    const dir = makeFixtureRepo({
        workspaceOptional: { appdmg: '^0.6.6' },
        patches: ['required-pkg+1.0.0.patch'],
        installedPackages: [],
    })
    try {
        const plan = planPatchExecution(dir)
        assert.deepEqual(plan, {
            action: 'run',
            skippedOptional: [],
            applicableFiles: ['required-pkg+1.0.0.patch'],
        })
    } finally {
        fs.rmSync(dir, { recursive: true, force: true })
    }
})

test('filters absent optional patches into a temporary --patch-dir and cleans up afterward', () => {
    const dir = makeFixtureRepo({
        workspaceOptional: { appdmg: '^0.6.6' },
        patches: ['appdmg+0.6.6.patch', 'other+1.0.0.patch'],
        installedPackages: ['other'],
    })
    try {
        const plan = planPatchExecution(dir)
        assert.deepEqual(plan, {
            action: 'run-filtered',
            skippedOptional: ['appdmg'],
            applicableFiles: ['other+1.0.0.patch'],
        })
        let seenPatchDir = ''
        let seenFiles = []
        runApplyPatches({
            cwd: dir,
            runPatchPackage: (args) => {
                assert.equal(args[0], '--patch-dir')
                seenPatchDir = path.resolve(dir, args[1])
                assert.equal(path.isAbsolute(args[1]), false)
                seenFiles = fs.readdirSync(seenPatchDir)
            },
        })
        assert.deepEqual(seenFiles, ['other+1.0.0.patch'])
        assert.equal(fs.existsSync(seenPatchDir), false)
    } finally {
        fs.rmSync(dir, { recursive: true, force: true })
    }
})
