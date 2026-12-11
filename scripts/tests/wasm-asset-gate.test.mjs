import { strict as assert } from 'node:assert'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const gate = fileURLToPath(new URL('../verify-wasm-asset.mjs', import.meta.url))
const valid = Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0])
const run = (...args) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [gate, ...args])
    let output = ''
    child.stdout.on('data', chunk => { output += chunk })
    child.stderr.on('data', chunk => { output += chunk })
    child.on('error', reject)
    child.on('close', code => resolve({ code, output }))
})

test('file gate rejects absent, HTML and invalid assets and accepts WASM magic', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'wasm-gate-'))
    try {
        const file = path.join(dir, 'libjsonnet.wasm')
        assert.notEqual((await run('--file', file)).code, 0)
        for (const content of ['<!doctype html>', '<html>fallback</html>', 'bad!']) {
            await writeFile(file, content)
            assert.notEqual((await run('--file', file)).code, 0, content)
        }
        await writeFile(file, valid)
        assert.equal((await run('--file', file)).code, 0)
    } finally { await rm(dir, { recursive: true, force: true }) }
})

test('HTTP gate requires successful WASM MIME and binary body', async () => {
    let status = 200, type = 'application/wasm', body = valid
    const server = createServer((_req, res) => { res.writeHead(status, { 'content-type': type }); res.end(body) })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    try {
        const url = `http://127.0.0.1:${server.address().port}/libjsonnet.wasm`
        assert.equal((await run('--url', url)).code, 0)
        type = 'text/html'; body = Buffer.from('<!doctype html>')
        assert.notEqual((await run('--url', url)).code, 0)
        type = 'application/wasm'; body = Buffer.from('<html>fallback</html>')
        assert.notEqual((await run('--url', url)).code, 0)
        body = Buffer.from('bad!')
        assert.notEqual((await run('--url', url)).code, 0)
        body = valid; type = 'text/html'
        assert.notEqual((await run('--url', url)).code, 0)
        type = 'application/wasm'; status = 404
        assert.notEqual((await run('--url', url)).code, 0)
    } finally { await new Promise(resolve => server.close(resolve)) }
})

test('file gate rejects a binary truncated to the WASM magic bytes', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'wasm-gate-'))
    try {
        const file = path.join(dir, 'libjsonnet.wasm')
        await writeFile(file, Buffer.from([0, 0x61, 0x73, 0x6d]))
        assert.notEqual((await run('--file', file)).code, 0)
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
})
