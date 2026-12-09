import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, cpSync, rmSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const pinned = 'a'.repeat(40)
const latest = 'b'.repeat(40)
function fixture(t, fail = false) {
    const root = mkdtempSync(path.join(tmpdir(), 'lz-test-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const scripts = path.join(root, 'scripts')
    const landing = path.join(root, 'ocd/packages/react/src/landingzone')
    const bin = path.join(root, 'bin')
    for (const dir of [scripts, landing, bin, path.join(landing, 'oe/gen')]) mkdirSync(dir, { recursive: true })
    cpSync(new URL('../setup_landing_zone.mjs', import.meta.url), path.join(scripts, 'setup_landing_zone.mjs'))
    const manifest = path.join(landing, 'OcdLzSources.json')
    writeFileSync(manifest, JSON.stringify({ sources: [{ key: 'operating-entities', label: 'OE', repo: 'example/oe', kind: 'commit', pinnedRef: pinned, role: 'vendored-jsonnet', setup: { cloneSubdir: 'gen', localSubdir: 'ocd/packages/react/src/landingzone/oe/gen', generator: 'scripts/generate.mjs', generatedFile: 'ocd/packages/react/src/landingzone/oe/generated.ts' } }] }))
    const vendored = path.join(landing, 'oe/gen/sentinel')
    writeFileSync(vendored, 'preserved')
    writeFileSync(path.join(scripts, 'generate.mjs'), "import { writeFileSync } from 'node:fs'; writeFileSync(new URL('../generated-marker', import.meta.url), 'generated')\n")
    const git = path.join(bin, 'git')
    writeFileSync(git, `#!/bin/sh\n${fail ? 'exit 1' : `if [ "$1" = "ls-remote" ]; then printf '${latest}\\tHEAD\\n'; exit 0; fi\nif [ "$1" = "clone" ]; then mkdir -p "$4/gen"; printf vendored > "$4/gen/content"; exit 0; fi\nif [ "$1" = "-C" ] && [ "$3" = "checkout" ]; then printf '%s' "$5" > '${root}/checked-out'; exit 0; fi\nexit 2`}\n`)
    chmodSync(git, 0o755)
    return { root, manifest, vendored, run: (...args) => spawnSync(process.execPath, [path.join(scripts, 'setup_landing_zone.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } }) }
}
function unchanged(f, before) {
    assert.equal(readFileSync(f.manifest, 'utf8'), before)
    assert.equal(readFileSync(f.vendored, 'utf8'), 'preserved')
}
test('latest resolves and displays full SHA and review comparison without mutation', (t) => {
    const f = fixture(t); const before = readFileSync(f.manifest, 'utf8')
    const r = f.run('--latest')
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, new RegExp(latest))
    assert.match(r.stdout, new RegExp(`${pinned}\\.\\.\\.${latest}`))
    unchanged(f, before)
})
test('network failure leaves manifest and vendored files untouched', (t) => {
    const f = fixture(t, true); const before = readFileSync(f.manifest, 'utf8')
    const r = f.run('--latest')
    assert.notEqual(r.status, 0)
    unchanged(f, before)
})
test('rejects latest combined with installation or explicit ref', (t) => {
    const f = fixture(t); const before = readFileSync(f.manifest, 'utf8')
    for (const args of [['--latest', '--install', '--source', 'operating-entities'], ['--latest', '--ref', latest]]) {
        const r = f.run(...args); assert.notEqual(r.status, 0); unchanged(f, before)
    }
})
test('rejects malformed, missing, abbreviated, or unknown arguments before mutation', (t) => {
    const f = fixture(t); const before = readFileSync(f.manifest, 'utf8')
    for (const args of [['--ref'], ['--ref', 'main'], ['--ref', 'abc123'], ['--install'], ['--source'], ['--unknown']]) {
        const r = f.run(...args); assert.notEqual(r.status, 0, args.join(' ')); unchanged(f, before)
    }
})
test('help describes resolve and explicit pin without network', (t) => {
    const f = fixture(t, true); const r = f.run('--help')
    assert.equal(r.status, 0); assert.match(r.stdout, /--latest/); assert.match(r.stdout, /--ref/)
})

test('vendoring uses the existing pin or explicit reviewed SHA without changing the manifest', (t) => {
    for (const sha of [pinned, latest]) {
        const f = fixture(t); const before = readFileSync(f.manifest, 'utf8')
        const r = sha === pinned ? f.run() : f.run('--ref', sha)
        assert.equal(r.status, 0, r.stderr)
        assert.equal(readFileSync(path.join(f.root, 'checked-out'), 'utf8'), sha)
        assert.equal(readFileSync(f.manifest, 'utf8'), before)
        assert.equal(readFileSync(path.join(f.root, 'generated-marker'), 'utf8'), 'generated')
    }
})
