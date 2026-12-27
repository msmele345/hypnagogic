import { expect, test } from 'vitest'
import catalog from './catalog.json'
import { parseCatalog } from './parse.ts'
import { photoOrder } from './photos.ts'

test('the published Catalog is valid', () => {
  expect(() => parseCatalog(catalog)).not.toThrow()
})

test.each(['2024_phish-2.jpg', '2024_arc_expansions2.jpg'])('%s borrows its light from its own Night', (originalName) => {
  const published = parseCatalog(catalog)
  const { id } = published.photos.find((photo) => photo.originalName === originalName)!
  const { night, lightFrom } = photoOrder(published).find(id)!
  expect(lightFrom.nightId).toBe(night.id)
  expect(lightFrom.light.grey).toBe(false)
})
