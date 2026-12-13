/*
** Copyright (c) 2020, 2024, Oracle and/or its affiliates.
** Licensed under the Universal Permissive License v 1.0 as shown at https://oss.oracle.com/licenses/upl.
*/

/*
** Landing Zone Wizard setup.
**
** Fetches the PUBLIC OCI Operating Entities (OE) jsonnet sources from upstream
** at a pinned commit, vendors them into the (git-ignored) local tree, and
** regenerates the OE string map consumed by the wizard.
**
** These sources embed public OCI reference OCIDs (CIS security-zone recipe
** policies, the usage-report tenancy), so they are intentionally NOT committed
** to this repository. Every user fetches them locally with:
**
**   npm run setup-lz
**
** The regenerated OcdLandingZoneJsonnetSources.ts is marked skip-worktree so the
** populated (OCID-bearing) copy is never accidentally staged/committed.
*/

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, cpSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const lzSourcesManifestFile = path.join(repoRoot, 'ocd', 'packages', 'react', 'src', 'landingzone', 'OcdLzSources.json')
const lzSourcesManifest = JSON.parse(readFileSync(lzSourcesManifestFile, 'utf-8'))
const lzSources = lzSourcesManifest.sources
const operatingEntitiesSource = lzSources.find((source) => source.key === 'operating-entities')

function parseArgs(args) {
    const options = { latest: false, check: false, install: false, help: false, source: '', ref: '' }
    const flags = { '--latest': 'latest', '--check': 'check', '--install': 'install', '--help': 'help' }
    for (let i = 0; i < args.length; i++) {
        const [name, inline] = args[i].split(/=(.*)/s, 2)
        if (flags[name] && inline === undefined) {
            if (options[flags[name]]) throw new Error(`Duplicate option ${name}`)
            options[flags[name]] = true
        } else if (name === '--source' || name === '--ref') {
            const key = name.slice(2)
            const value = inline === undefined ? args[++i] : inline
            if (options[key] || !value || value.startsWith('--')) throw new Error(`${name} requires one value`)
            options[key] = value
        } else throw new Error(`Unknown option ${args[i]}`)
    }
    if (options.ref && !/^[0-9a-f]{40}$/i.test(options.ref)) throw new Error('--ref requires a full 40-character commit SHA')
    if (options.latest && (options.install || options.ref || options.check)) throw new Error('--latest is read-only and cannot be combined with --install, --ref, or --check')
    if (options.check && (options.install || options.ref || options.source)) throw new Error('--check cannot be combined with install, ref, or source')
    return options
}

const options = parseArgs(process.argv.slice(2))
const { latest: useLatest, check: checkOnly, install: installSource, source: sourceKey, ref } = options

function run(cmd, args, opts = {}) {
    return execFileSync(cmd, args, { stdio: 'inherit', ...opts, env: commandEnv(cmd, opts.env) })
}

function capture(cmd, args, opts = {}) {
    return execFileSync(cmd, args, { encoding: 'utf8', ...opts, env: commandEnv(cmd, opts.env) }).trim()
}

function githubToken() {
    const token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim()
    return /[\r\n]/.test(token) ? '' : token
}

function commandEnv(cmd, baseEnv = process.env) {
    const token = githubToken()
    if (cmd !== 'git' || !token) return baseEnv
    return {
        ...baseEnv,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: `url.https://x-access-token:${encodeURIComponent(token)}@github.com/.insteadOf`,
        GIT_CONFIG_VALUE_0: 'https://github.com/',
    }
}

function repoUrl(source) {
    return `https://github.com/${source.repo}.git`
}

function shortRef(ref) {
    return ref ? ref.slice(0, 12) : '(unpinned)'
}

function findSource(key) {
    return lzSources.find((source) => source.key === key)
}

// Each installable role checks out under its own sandboxed root inside external/.
const ADDON_CHECKOUT_ROOTS = {
    'project-addon': 'external/lz-addons',
    'software-addon': 'external/software-addons',
}

function assertSafeExternalAddonPath(source) {
    const allowedSubroot = ADDON_CHECKOUT_ROOTS[source.role]
    const localSubdir = source.setup?.localSubdir
    if (!allowedSubroot || !localSubdir || !localSubdir.startsWith(`${allowedSubroot}/`)) {
        throw new Error(`Source '${source.key}' does not declare a safe external add-on checkout path under ${allowedSubroot ?? 'external/'}`)
    }
    const resolved = path.resolve(repoRoot, localSubdir)
    const allowedRoot = path.resolve(repoRoot, ...allowedSubroot.split('/'))
    if (!(resolved === allowedRoot || resolved.startsWith(`${allowedRoot}${path.sep}`))) {
        throw new Error(`Source '${source.key}' checkout path escapes ${allowedSubroot}`)
    }
    return resolved
}

function ensureInstallableAddon(source) {
    if (!Object.prototype.hasOwnProperty.call(ADDON_CHECKOUT_ROOTS, source.role)) {
        throw new Error(`Source '${source.key}' role '${source.role ?? ''}' is not installable with --install`)
    }
    if (source.setup?.install?.mode !== 'git-checkout') {
        throw new Error(`Source '${source.key}' does not declare setup.install.mode=git-checkout`)
    }
    return assertSafeExternalAddonPath(source)
}

function latestCommit(source) {
    const output = capture('git', ['ls-remote', repoUrl(source), 'HEAD'])
    const [sha] = output.split(/\s+/)
    return sha || ''
}

async function latestRelease(source) {
    const token = githubToken()
    const response = await fetch(`https://api.github.com/repos/${source.repo}/releases/latest`, {
        headers: {
            Accept: 'application/vnd.github+json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
    })
    if (!response.ok) {
        throw new Error(`GitHub API responded ${response.status}`)
    }
    const body = await response.json()
    return typeof body.tag_name === 'string' ? body.tag_name : ''
}

async function latestRef(source) {
    return source.kind === 'release' ? await latestRelease(source) : latestCommit(source)
}

async function printSourceStatus(overrides = {}) {
    console.log('')
    console.log('========================================================================')
    console.log('[setup-lz] Upstream source status')
    console.log('========================================================================')
    const updated = []
    for (const source of lzSources) {
        try {
            const latest = overrides[source.key] ?? await latestRef(source)
            const pinned = source.pinnedRef || ''
            const changed = pinned !== '' && latest !== '' && shortRef(pinned) !== shortRef(latest)
            if (changed) updated.push({ source, latest })
            const marker = changed ? 'UPDATE' : pinned === '' ? 'informational' : 'current'
            console.log(`[setup-lz] ${source.label}: ${marker}`)
            console.log(`[setup-lz]   repo:   https://github.com/${source.repo}`)
            console.log(`[setup-lz]   pinned: ${shortRef(pinned)}`)
            console.log(`[setup-lz]   latest: ${shortRef(latest)}`)
        } catch (err) {
            const message = err instanceof Error ? err.message : 'unknown error'
            console.log(`[setup-lz] ${source.label}: check failed (${message})`)
            console.log(`[setup-lz]   repo:   https://github.com/${source.repo}`)
        }
    }
    if (updated.length > 0) {
        console.log('')
        console.log('[setup-lz] To pin a new version, update pinnedRef in:')
        console.log(`[setup-lz]   ${path.relative(repoRoot, lzSourcesManifestFile)}`)
        for (const { source, latest } of updated) {
            console.log(`[setup-lz]   ${source.key}: ${latest}`)
        }
    }
    console.log('========================================================================')
}

async function resolveLatest(source) {
    const latest = await latestRef(source)
    if (!latest || (source.kind === 'commit' && !/^[0-9a-f]{40}$/i.test(latest))) {
        throw new Error(`Could not resolve latest ref for ${source.key}`)
    }
    const pinned = source.pinnedRef || ''
    console.log(`[setup-lz] ${source.key}: ${pinned === latest ? 'current' : 'update available'}`)
    console.log(`[setup-lz] pinned: ${pinned || '(unpinned)'}`)
    console.log(`[setup-lz] latest: ${latest}`)
    if (pinned && pinned !== latest) console.log(`[setup-lz] review: https://github.com/${source.repo}/compare/${pinned}...${latest}`)
    console.log('[setup-lz] Review upstream changes before explicitly selecting a commit with --ref <sha>.')
}

async function installProjectAddon(source) {
    const checkoutDir = ensureInstallableAddon(source)
    const latest = ref || source.pinnedRef
    if (!/^[0-9a-f]{40}$/i.test(latest || '')) throw new Error(`--install requires an explicit --ref <sha> or an existing pinned SHA for ${source.key}`)

    mkdirSync(path.dirname(checkoutDir), { recursive: true })
    if (existsSync(path.join(checkoutDir, '.git'))) {
        console.log(`[setup-lz] Updating ${source.key} checkout in ${path.relative(repoRoot, checkoutDir)}`)
        run('git', ['-C', checkoutDir, 'fetch', '--quiet', 'origin'])
    } else {
        if (existsSync(checkoutDir)) {
            throw new Error(`Checkout path exists but is not a git repository: ${path.relative(repoRoot, checkoutDir)}`)
        }
        console.log(`[setup-lz] Cloning ${source.key} into ${path.relative(repoRoot, checkoutDir)}`)
        run('git', ['clone', '--quiet', repoUrl(source), checkoutDir])
    }
    run('git', ['-C', checkoutDir, 'checkout', '--quiet', latest])
    console.log(`[setup-lz] ${source.label} ready at ${path.relative(repoRoot, checkoutDir)} @ ${shortRef(latest)}`)


}

async function main() {
    if (options.help) {
        console.log('Usage: setup-lz [--latest [--source <key>]] [--check] [--install --source <key>] [--ref <40-character SHA>]')
        console.log('  --latest resolves and displays upstream changes without modifying local files.')
        console.log('  --ref vendors or installs an explicitly reviewed commit; without it the existing pin is used.')
        return
    }
    if (!operatingEntitiesSource?.setup) throw new Error(`Missing operating-entities setup metadata in ${lzSourcesManifestFile}`)
    if (sourceKey && !findSource(sourceKey)) throw new Error(`Unknown source '${sourceKey}'`)
    if (checkOnly) { await printSourceStatus(); return }
    if (useLatest) { await resolveLatest(sourceKey ? findSource(sourceKey) : operatingEntitiesSource); return }
    if (installSource) {
        if (!sourceKey) throw new Error('--install requires --source <key>')
        await installProjectAddon(findSource(sourceKey))
        return
    }
    if (sourceKey) throw new Error('--source requires --latest or --install')

    const upstreamUrl = repoUrl(operatingEntitiesSource)
    const upstreamSha = ref || operatingEntitiesSource.pinnedRef
    if (!/^[0-9a-f]{40}$/i.test(upstreamSha || '')) throw new Error('Vendoring requires an explicit --ref <sha> or an existing pinned SHA')
    const genDir = path.join(repoRoot, operatingEntitiesSource.setup.localSubdir)
    const sourcesFile = path.join(repoRoot, operatingEntitiesSource.setup.generatedFile)
    const tmp = mkdtempSync(path.join(tmpdir(), 'oci-oe-'))
    try {
        // Clone the full default branch so we can either checkout the pinned SHA
        // or resolve the current default-branch HEAD (--latest).
        run('git', ['clone', '--quiet', upstreamUrl, tmp])

        console.log(`[setup-lz] Fetching OCI Operating Entities @ ${upstreamSha}`)
        run('git', ['-C', tmp, 'checkout', '--quiet', upstreamSha])

        const upstreamGen = path.join(tmp, operatingEntitiesSource.setup.cloneSubdir)
        if (!existsSync(upstreamGen)) {
            throw new Error(`Upstream checkout has no gen/ directory at ${upstreamGen}`)
        }

        // Replace the (git-ignored) vendored sources with the pinned upstream gen/.
        // Stage sources plus their revision marker, then swap the whole directory in one rename
        // so sources and marker can never come from different revisions.
        const staging = `${genDir}.staging-${process.pid}`
        rmSync(staging, { recursive: true, force: true })
        cpSync(upstreamGen, staging, { recursive: true })
        writeFileSync(path.join(staging, '.upstream-ref'), `${upstreamSha}\n`, 'utf-8')
        rmSync(genDir, { recursive: true, force: true })
        renameSync(staging, genDir)
        console.log(`[setup-lz] Vendored OE sources into ${path.relative(repoRoot, genDir)}/ (git-ignored)`)

        // Regenerate the string map consumed by the wizard.
        run('node', [path.join(repoRoot, operatingEntitiesSource.setup.generator), '--ref', upstreamSha])

        // Protect the populated (OCID-bearing) generated file from accidental commits.
        if (operatingEntitiesSource.setup.skipWorktree) {
            try {
                run('git', ['-C', repoRoot, 'update-index', '--skip-worktree', path.relative(repoRoot, sourcesFile)],
                    { stdio: 'ignore' })
                console.log('[setup-lz] Marked OcdLandingZoneJsonnetSources.ts skip-worktree (local changes will not be staged).')
            } catch {
                console.warn('[setup-lz] Could not set skip-worktree (file may be untracked). Do NOT commit the populated OcdLandingZoneJsonnetSources.ts.')
            }
        }

        console.log('[setup-lz] Done. The Landing Zone Wizard is ready to use locally.')

    } finally {
        rmSync(tmp, { recursive: true, force: true })
    }
}

main().catch((err) => {
    const message = err instanceof Error ? err.message : String(err)
    console.error(`[setup-lz] ${message}`)
    process.exit(1)
})
