import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { ESLint } from 'eslint'
import { fileURLToPath } from 'node:url'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('React strict checks and generated artifact hygiene are configured', async () => {
  const config = JSON.parse((await read('../tsconfig.strict.json')).replace(/\/\*[\s\S]*?\*\//g, ''))
  assert.equal(config.compilerOptions.noUnusedLocals, true)
  assert.equal(config.compilerOptions.noUnusedParameters, true)
  const eslint = new ESLint({ cwd: fileURLToPath(new URL('..', import.meta.url)) })
  for (const file of ['src/data/OcdSvgCssData.ts', 'src/data/OcdOciStencils.ts', 'src/data/OcdBuildDetails.ts', 'src/data/OciPriceListSnapshot.ts', 'src/data/OcdDefaultCache.ts', 'src/components/properties/provider/oci/resources/generated/OciDnsRrset.tsx']) {
    assert.equal(await eslint.isPathIgnored(file), true, `generated file is linted: ${file}`)
  }
  assert.equal(await eslint.isPathIgnored('src/components/Menu.ts'), false)
  const docs = await read('../../../../README.md')
  for (const command of ['npm run compile-for-codegen', 'npm run import-and-generate', 'npm run setup-lz:check']) {
    assert.ok(docs.includes(command), `missing generation command: ${command}`)
  }
})
