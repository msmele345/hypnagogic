import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build, type Plugin } from 'vite'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { sampleCatalog } from '../../src/catalog/sample.ts'
import { checkedCatalog, firstLoadBudget } from './checks.ts'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'hypnagogic-build-'))
})
afterEach(() => rmSync(root, { recursive: true }))

const buildSite = (script: string, plugin: Plugin) => {
  writeFileSync(join(root, 'index.html'), '<script type="module" src="./main.js"></script>')
  writeFileSync(join(root, 'main.js'), script)
  return build({ root, configFile: false, logLevel: 'silent', plugins: [plugin], build: { write: false } })
}
/** Text that hardly compresses, so its size is known. */
const noise = (length: number) => {
  let seed = 1
  const next = () => (seed = (seed * 48271) % 2147483647)
  return Array.from({ length }, () => String.fromCharCode(97 + (next() % 26))).join('')
}

test('the build fails when first-load JavaScript is over the limit', async () => {
  const script = `console.log('${noise(4000)}')`
  await expect(buildSite(script, firstLoadBudget(1))).rejects.toThrow(/First-load JavaScript is .* \(limit 1 KB\)/)
  await expect(buildSite(script, firstLoadBudget(5))).resolves.toBeDefined()
})

test('JavaScript that loads later does not count', async () => {
  writeFileSync(join(root, 'later.js'), `export default '${noise(4000)}'`)
  await expect(buildSite(`import('./later.js')`, firstLoadBudget(2))).resolves.toBeDefined()
})

test('the build fails on a malformed Catalog, naming the field', async () => {
  const file = join(root, 'catalog.json')
  const catalog = sampleCatalog()
  writeFileSync(file, JSON.stringify(catalog))
  await expect(buildSite('', checkedCatalog(pathToFileURL(file)))).resolves.toBeDefined()

  catalog.nights[0]!.venue = ''
  writeFileSync(file, JSON.stringify(catalog))
  await expect(buildSite('', checkedCatalog(pathToFileURL(file)))).rejects.toThrow(/nights\[0\]\.venue/)
})
