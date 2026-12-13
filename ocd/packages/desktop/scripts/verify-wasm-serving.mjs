import { createServer, preview } from 'vite'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { verifyWasmUrl } from '../../../../scripts/verify-wasm-asset.mjs'

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const react = path.resolve(desktop, '../react')

// Prepare the same public assets as the standalone dev lifecycle.
await import('../../react/scripts/copy-static-assets.mjs')

// Probe Vite itself so a successful SPA fallback cannot masquerade as the asset.
process.chdir(react)
const dev = await createServer({
    root: react,
    configFile: path.join(react, 'vite.config.ts'),
    server: { host: '127.0.0.1', port: 0 },
    logLevel: 'error',
})
try {
    await dev.listen()
    const origin = `http://127.0.0.1:${dev.httpServer.address().port}`
    await verifyWasmUrl(`${origin}/libjsonnet.wasm`)
    await verifyWasmUrl(`${origin}/src/landingzone/wasm/libjsonnet.wasm`)
    console.log('WASM dev responses verified')
} finally {
    await dev.close()
}

process.chdir(desktop)
const staticServer = await preview({
    root: desktop,
    configFile: path.join(desktop, 'vite.web.config.mts'),
    preview: { host: '127.0.0.1', port: 0 },
    logLevel: 'error',
})
try {
    const origin = `http://127.0.0.1:${staticServer.httpServer.address().port}`
    await verifyWasmUrl(`${origin}${staticServer.config.base}libjsonnet.wasm`)
    console.log('WASM static response verified')
} finally {
    await new Promise((resolve, reject) => staticServer.httpServer.close(error => error ? reject(error) : resolve()))
}
