import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../lib/esm/ocd-codegen.js', import.meta.url))
const tsc = fileURLToPath(new URL('../../../node_modules/typescript/bin/tsc', import.meta.url))
const consumers = ['terraform', 'markdown', 'excel', 'terraform-import']

test('Google model and Terraform generation retain hand-authored exports', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'google-resource-index-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const schema = join(root, 'schema.json')
    writeFileSync(schema, JSON.stringify({
        compute_network: { tf_resource: 'google_compute_network', attributes: {} },
    }))
    const manual = [
        '// Hand-authored self-contained Google resources.',
        "export { GoogleComputeSubnetwork } from './resources/GoogleComputeSubnetwork.js'",
        '',
    ].join('\n')
    for (const consumer of ['model', 'terraform']) {
        const destination = join(root, consumer)
        const index = join(destination, 'resources.ts')
        mkdirSync(destination)
        writeFileSync(index, manual)
        execFileSync(process.execPath, [
            cli, 'generate', `google-${consumer}-js`, '-s', schema, '-d', destination,
        ])
        const first = readFileSync(index, 'utf8')
        assert.ok(first.endsWith(manual))
        assert.match(first, /export { GoogleComputeNetwork }/)
        execFileSync(process.execPath, [
            cli, 'generate', `google-${consumer}-js`, '-s', schema, '-d', destination,
        ])
        assert.equal(readFileSync(index, 'utf8'), first)
    }
})

test('OCI generation shares one index and each consumer resolves its own resource classes', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'oci-resource-index-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const provider = (consumer) => join(root, consumer, 'provider', 'oci')
    const index = (consumer) => join(provider(consumer), 'resources', 'generated', 'resource-index.ts')
    const canonical = index('terraform')
    const schema = join(root, 'schema.json')
    writeFileSync(schema, JSON.stringify({
        vcn: { tf_resource: 'oci_core_vcn', attributes: {} },
        subnet: { tf_resource: 'oci_core_subnet', attributes: {} },
    }))
    writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module' }))

    for (const consumer of consumers) {
        const resources = join(provider(consumer), 'resources')
        mkdirSync(resources, { recursive: true })
        for (const name of ['OciSubnet', 'OciVcn']) {
            writeFileSync(join(resources, `${name}.ts`),
                `export class ${name} { readonly kind = '${consumer}' as const }\n`)
        }
        writeFileSync(join(provider(consumer), 'resources.ts'),
            "export { OciVcn } from './resources/OciVcn.js'\n")
        writeFileSync(join(provider(consumer), 'check.ts'), `
            import { OciSubnet, OciVcn } from './resources.js'
            const subnet: '${consumer}' = new OciSubnet().kind
            const vcn: '${consumer}' = new OciVcn().kind
            if (subnet !== '${consumer}' || vcn !== '${consumer}') throw new Error('Wrong resource class')
        `)
    }

    const generate = () => {
        // Generate a secondary consumer first to exercise standalone generation.
        for (const consumer of ['markdown', 'terraform', 'excel', 'terraform-import']) {
            execFileSync(process.execPath, [
                cli, 'generate', `oci-${consumer}-js`, '-s', schema,
                '-d', provider(consumer), '--resource-index', canonical,
            ])
        }
    }
    const adapter = (consumer) => join(provider(consumer), 'resources.ts')
    const files = [canonical, ...consumers.map(adapter)]
    const readOutputs = () => files.map((filename) => readFileSync(filename, 'utf8'))

    generate()
    const first = readOutputs()
    assert.deepEqual(first[0].match(/^export .*$/gm), [
        "export { OciSubnet } from '../OciSubnet.js'",
        "export { OciVcn } from '../OciVcn.js'",
    ])
    for (const consumer of consumers) {
        assert.deepEqual(readFileSync(adapter(consumer), 'utf8').match(/^export .*$/gm), [
            "export * from './resources/generated/resource-index.js'",
        ])
        const { dev, ino } = statSync(index(consumer))
        assert.equal(dev, statSync(canonical).dev)
        assert.equal(ino, statSync(canonical).ino)
    }

    generate()
    assert.deepEqual(readOutputs(), first)
    for (const [module, moduleResolution] of [['NodeNext', 'NodeNext'], ['CommonJS', 'Node10']]) {
        const output = join(root, module)
        execFileSync(process.execPath, [
            tsc, '--strict', '--module', module, '--moduleResolution', moduleResolution,
            '--outDir', output, ...consumers.map((consumer) => join(provider(consumer), 'check.ts')),
        ])
        if (module === 'CommonJS') {
            writeFileSync(join(output, 'package.json'), JSON.stringify({ type: 'commonjs' }))
        }
        for (const consumer of consumers) {
            execFileSync(process.execPath, [join(output, consumer, 'provider', 'oci', 'check.js')])
        }
    }
})

test('regenerating one consumer does not rewrite sibling consumers through the shared link', async (t) => {
    const { writeSharedResourceIndex } = await import('../lib/esm/resource-index.js')
    const root = mkdtempSync(join(tmpdir(), 'resource-index-isolation-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const canonical = join(root, 'canonical', 'resource-index.ts')
    const generator = (content) => ({ sharedResourceIndexContent: () => content, sharedResourceIndexReExport: () => '' })
    const [terraform, markdown] = ['terraform', 'markdown'].map(name => join(root, name))
    for (const destination of [terraform, markdown]) {
        mkdirSync(destination)
        writeSharedResourceIndex(generator('export * from "./OciVcn.js"\n'), destination, canonical)
    }
    writeSharedResourceIndex(generator('export * from "./OciVcn.js"\nexport * from "./OciNew.js"\n'), terraform, canonical)
    const alias = (destination) => join(destination, 'resources', 'generated', 'resource-index.ts')
    assert.match(readFileSync(alias(terraform), 'utf8'), /OciNew/)
    assert.doesNotMatch(readFileSync(alias(markdown), 'utf8'), /OciNew/)
})

test('production layout: regenerating a sibling never rewrites the Terraform-owned canonical index', async (t) => {
    const { writeSharedResourceIndex } = await import('../lib/esm/resource-index.js')
    const root = mkdtempSync(join(tmpdir(), 'resource-index-production-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const generator = (content) => ({ sharedResourceIndexContent: () => content, sharedResourceIndexReExport: () => '' })
    const [terraform, markdown] = ['terraform', 'markdown'].map(name => join(root, name))
    const alias = (destination) => join(destination, 'resources', 'generated', 'resource-index.ts')
    const canonical = alias(terraform)
    const oldIndex = 'export * from "./OciVcn.js"\n', newIndex = oldIndex + 'export * from "./OciNew.js"\n'
    for (const destination of [terraform, markdown]) {
        mkdirSync(destination)
        writeSharedResourceIndex(generator(oldIndex), destination, canonical)
    }
    assert.equal(statSync(alias(markdown)).ino, statSync(canonical).ino)

    writeSharedResourceIndex(generator(newIndex), markdown, canonical)
    assert.equal(readFileSync(canonical, 'utf8'), oldIndex)
    assert.equal(readFileSync(alias(markdown), 'utf8'), newIndex)

    writeSharedResourceIndex(generator(newIndex), terraform, canonical)
    writeSharedResourceIndex(generator(newIndex), markdown, canonical)
    assert.equal(statSync(alias(markdown)).ino, statSync(canonical).ino)
})

test('a sibling never keeps a link to a canonical body that changed after its comparison', async (t) => {
    const fs = (await import('node:fs')).default
    const { writeSharedResourceIndex } = await import('../lib/esm/resource-index.js')
    const root = mkdtempSync(join(tmpdir(), 'resource-index-race-'))
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const generator = (content) => ({ sharedResourceIndexContent: () => content, sharedResourceIndexReExport: () => '' })
    const alias = (destination) => join(destination, 'resources', 'generated', 'resource-index.ts')
    const [terraform, markdown] = ['terraform', 'markdown'].map(name => join(root, name))
    const canonical = alias(terraform)
    const oldIndex = 'export * from "./OciVcn.js"\n'
    mkdirSync(terraform); mkdirSync(markdown)
    writeSharedResourceIndex(generator(oldIndex), terraform, canonical)
    const link = fs.linkSync
    t.after(() => { fs.linkSync = link })
    fs.linkSync = (from, to) => {
        // Terraform regenerates concurrently between the sibling's compare and its link.
        const temp = `${canonical}.race`
        fs.writeFileSync(temp, oldIndex + 'export * from "./OciNew.js"\n')
        fs.renameSync(temp, canonical)
        return link(from, to)
    }
    writeSharedResourceIndex(generator(oldIndex), markdown, canonical)
    fs.linkSync = link
    assert.equal(readFileSync(alias(markdown), 'utf8'), oldIndex)
})
