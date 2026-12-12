import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, cpSync, rmSync, chmodSync } from 'node:fs'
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

test('generated header credits the explicitly vendored revision', (t) => {
    const f = fixture(t)
    cpSync(new URL('../generate_lz_jsonnet_sources.mjs', import.meta.url), path.join(f.root, 'scripts/generate.mjs'))
    const git = path.join(f.root, 'bin/git')
    let source = readFileSync(git, 'utf8').replace('gen/content', 'gen/content.jsonnet')
    writeFileSync(git, source)
    const r = f.run('--ref', latest)
    assert.equal(r.status, 0, r.stderr)
    const generated = readFileSync(path.join(f.root, 'ocd/packages/react/src/landingzone/oe/OcdLandingZoneJsonnetSources.ts'), 'utf8')
    assert.match(generated, new RegExp(`upstream: example/oe @ ${latest}`))
})

test('generated regeneration command preserves the selected revision and content', (t) => {
    const f = fixture(t)
    const script = path.join(f.root, 'scripts/generate_lz_jsonnet_sources.mjs')
    cpSync(new URL('../generate_lz_jsonnet_sources.mjs', import.meta.url), script)
    cpSync(script, path.join(f.root, 'scripts/generate.mjs'))
    const git = path.join(f.root, 'bin/git')
    writeFileSync(git, readFileSync(git, 'utf8').replace('gen/content', 'gen/content.jsonnet'))
    const r = f.run('--ref', latest)
    assert.equal(r.status, 0, r.stderr)
    const output = path.join(f.root, 'ocd/packages/react/src/landingzone/oe/OcdLandingZoneJsonnetSources.ts')
    const before = readFileSync(output, 'utf8')
    const command = before.match(/\*\*     node (scripts\/generate_lz_jsonnet_sources\.mjs[^\n]*)/)
    assert.ok(command)
    assert.equal(command[1], `scripts/generate_lz_jsonnet_sources.mjs --ref ${latest}`)
    const rerun = spawnSync(process.execPath, command[1].split(' '), { cwd: f.root, encoding: 'utf8' })
    assert.equal(rerun.status, 0, rerun.stderr)
    assert.equal(readFileSync(output, 'utf8'), before)
})

test('plain regeneration after a selected --ref keeps crediting the vendored revision', (t) => {
    const f = fixture(t)
    const script = path.join(f.root, 'scripts/generate_lz_jsonnet_sources.mjs')
    cpSync(new URL('../generate_lz_jsonnet_sources.mjs', import.meta.url), script)
    cpSync(script, path.join(f.root, 'scripts/generate.mjs'))
    const git = path.join(f.root, 'bin/git')
    writeFileSync(git, readFileSync(git, 'utf8').replace('gen/content', 'gen/content.jsonnet'))
    assert.equal(f.run('--ref', latest).status, 0)
    const output = path.join(f.root, 'ocd/packages/react/src/landingzone/oe/OcdLandingZoneJsonnetSources.ts')
    const before = readFileSync(output, 'utf8')
    // `npm run generate-lz-jsonnet` invokes the generator without --ref.
    const plain = spawnSync(process.execPath, [script], { cwd: f.root, encoding: 'utf8' })
    assert.equal(plain.status, 0, plain.stderr)
    assert.equal(readFileSync(output, 'utf8'), before)
    assert.match(before, new RegExp(`upstream: example/oe @ ${latest}`))
})

test('generator refuses a --ref that differs from the vendored revision', (t) => {
    const f = fixture(t)
    const script = path.join(f.root, 'scripts/generate_lz_jsonnet_sources.mjs')
    cpSync(new URL('../generate_lz_jsonnet_sources.mjs', import.meta.url), script)
    cpSync(script, path.join(f.root, 'scripts/generate.mjs'))
    const git = path.join(f.root, 'bin/git')
    writeFileSync(git, readFileSync(git, 'utf8').replace('gen/content', 'gen/content.jsonnet'))
    assert.equal(f.run('--ref', latest).status, 0)
    const wrong = spawnSync(process.execPath, [script, '--ref', pinned], { cwd: f.root, encoding: 'utf8' })
    assert.notEqual(wrong.status, 0)
    assert.match(wrong.stderr, /vendored/)
})

test('generator refuses to label a markerless vendored checkout', (t) => {
    const f = fixture(t)
    const script = path.join(f.root, 'scripts/generate_lz_jsonnet_sources.mjs')
    cpSync(new URL('../generate_lz_jsonnet_sources.mjs', import.meta.url), script)
    writeFileSync(path.join(f.root, 'ocd/packages/react/src/landingzone/oe/gen/content.jsonnet'), '{}')
    for (const args of [[], ['--ref', latest]]) {
        const r = spawnSync(process.execPath, [script, ...args], { cwd: f.root, encoding: 'utf8' })
        assert.notEqual(r.status, 0, `accepted markerless checkout with args ${args.join(' ')}`)
        assert.match(r.stderr, /setup-lz/)
    }
})

test('vendoring writes the revision marker together with the sources', (t) => {
    const f = fixture(t)
    const r = f.run('--ref', latest)
    assert.equal(r.status, 0, r.stderr)
    const gen = path.join(f.root, 'ocd/packages/react/src/landingzone/oe/gen')
    assert.equal(readFileSync(path.join(gen, '.upstream-ref'), 'utf8').trim(), latest)
    assert.equal(readFileSync(path.join(gen, 'content'), 'utf8'), 'vendored')
    assert.deepEqual(readdirSync(path.dirname(gen)).filter((n) => n.includes('staging')), [])
})

test('generator fails when the vendored revision changes while it reads sources', (t) => {
    const f = fixture(t)
    const script = path.join(f.root, 'scripts/generate_lz_jsonnet_sources.mjs')
    cpSync(new URL('../generate_lz_jsonnet_sources.mjs', import.meta.url), script)
    const gen = path.join(f.root, 'ocd/packages/react/src/landingzone/oe/gen')
    writeFileSync(path.join(gen, 'content.jsonnet'), '{}')
    writeFileSync(path.join(gen, '.upstream-ref'), `${pinned}\n`)
    // Simulate a concurrent setup-lz swap: a preload hook rewrites the marker on first source read.
    const hook = path.join(f.root, 'swap-hook.cjs')
    writeFileSync(hook, `const fs = require('node:fs'); const orig = fs.readFileSync; let swapped = false
fs.readFileSync = function (file, ...rest) { if (!swapped && String(file).endsWith('.jsonnet')) { swapped = true; fs.writeFileSync(${JSON.stringify(path.join(gen, '.upstream-ref'))}, '${latest}\\n') } return orig.call(this, file, ...rest) }; require('node:module').syncBuiltinESMExports()`)
    const r = spawnSync(process.execPath, ['--require', hook, script], { cwd: f.root, encoding: 'utf8' })
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /changed while/)
})
