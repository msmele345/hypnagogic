import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseCatalog, type Catalog } from '../../src/catalog/parse.ts'

const CATALOG = new URL('../../src/catalog/catalog.json', import.meta.url)

/** The Catalog as it is in the repo, or an empty one before the first Photo. */
export const readCatalog = (): Catalog =>
  existsSync(CATALOG) ? parseCatalog(JSON.parse(readFileSync(CATALOG, 'utf8'))) : { nights: [], photos: [] }

export const writeCatalog = (catalog: Catalog) =>
  writeFileSync(CATALOG, `${JSON.stringify(catalog, null, 2)}\n`)
