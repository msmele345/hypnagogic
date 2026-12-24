import { expect, test } from 'vitest'
import catalog from './catalog.json'
import { parseCatalog } from './parse.ts'

test('the published Catalog is valid', () => {
  expect(() => parseCatalog(catalog)).not.toThrow()
})
