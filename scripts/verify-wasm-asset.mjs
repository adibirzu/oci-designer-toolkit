import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const magic = Buffer.from([0x00, 0x61, 0x73, 0x6d])

export function verifyWasmBytes(bytes, source) {
    if (bytes.length < magic.length || !bytes.subarray(0, magic.length).equals(magic)) {
        throw new Error(`${source}: invalid WASM magic (missing binary or HTML fallback)`)
    }
    if (!WebAssembly.validate(bytes)) {
        throw new Error(`${source}: WASM module failed validation (truncated or corrupt binary)`)
    }
}

export async function verifyWasmFile(file) {
    verifyWasmBytes(await readFile(file), file)
}

export async function verifyWasmUrl(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    const type = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
    if (type !== 'application/wasm') throw new Error(`${url}: expected application/wasm, received ${type || 'no content type'}`)
    verifyWasmBytes(Buffer.from(await response.arrayBuffer()), url)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        const [mode, value, ...extra] = process.argv.slice(2)
        if (!value || extra.length || !['--file', '--url'].includes(mode)) {
            throw new Error('Usage: node scripts/verify-wasm-asset.mjs --file PATH | --url URL')
        }
        if (mode === '--file') await verifyWasmFile(value)
        else await verifyWasmUrl(value)
        console.log(`WASM asset verified: ${value}`)
    } catch (error) {
        console.error(`WASM asset verification failed: ${error.message}`)
        process.exitCode = 1
    }
}
