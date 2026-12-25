import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseCatalog, type Catalog } from '../../src/catalog/parse.ts'
import { replaceFile } from './replace-file.ts'

const CATALOG = fileURLToPath(new URL('../../src/catalog/catalog.json', import.meta.url))

/** The Catalog as it is in the repo, or an empty one before the first Photo. */
export const readCatalog = (): Catalog =>
  existsSync(CATALOG) ? parseCatalog(JSON.parse(readFileSync(CATALOG, 'utf8'))) : { nights: [], photos: [] }

export const writeCatalog = (catalog: Catalog) => replaceFile(CATALOG, catalog)
