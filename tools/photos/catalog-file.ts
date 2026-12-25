import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseCatalog, type Catalog } from '../../src/catalog/parse.ts'

const CATALOG = fileURLToPath(new URL('../../src/catalog/catalog.json', import.meta.url))

/** The Catalog as it is in the repo, or an empty one before the first Photo. */
export const readCatalog = (): Catalog =>
  existsSync(CATALOG) ? parseCatalog(JSON.parse(readFileSync(CATALOG, 'utf8'))) : { nights: [], photos: [] }

/** Replaces the whole file in one step, so stopping halfway never leaves half a Catalog. */
export function writeCatalog(catalog: Catalog): void {
  const unfinished = `${CATALOG}.unfinished`
  writeFileSync(unfinished, `${JSON.stringify(catalog, null, 2)}\n`)
  renameSync(unfinished, CATALOG)
}
