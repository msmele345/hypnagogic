import { expect, test } from 'vitest'
import { parseCatalog } from './parse.ts'
import { sampleCatalog } from './sample.ts'

test('a complete Catalog is accepted unchanged', () => {
  expect(parseCatalog(sampleCatalog())).toEqual(sampleCatalog())
})

test('a missing field is named', () => {
  const catalog = sampleCatalog()
  delete (catalog.nights[0] as Partial<(typeof catalog.nights)[0]>).venue
  expect(() => parseCatalog(catalog)).toThrow(/nights\[0\]\.venue/)
})

test('a malformed field is named', () => {
  const catalog = sampleCatalog()
  catalog.nights[0]!.date = '29 August 2024'
  expect(() => parseCatalog(catalog)).toThrow(/nights\[0\]\.date/)
})

test('every bad field is named at once', () => {
  const catalog = sampleCatalog()
  catalog.photos[0]!.description = '  '
  catalog.photos[0]!.light.lamp = { x: 1.5, y: 0.2 }
  expect(() => parseCatalog(catalog)).toThrow(/photos\[0\]\.description[^]*photos\[0\]\.light\.lamp\.x/)
})

test('a misspelled field is named instead of being dropped', () => {
  const catalog = sampleCatalog()
  Object.assign(catalog.nights[0]!, { artists: 'Phish' })
  expect(() => parseCatalog(catalog)).toThrow(/"artists"[^]*nights\[0\]/)
})

test('a Photo that points to an unknown Night is named', () => {
  const catalog = sampleCatalog()
  catalog.photos[0]!.nightId = 'nowhere'
  expect(() => parseCatalog(catalog)).toThrow(/photos\[0\]\.nightId/)
})

test('a Cover that is not one of its own Night’s Photos is named', () => {
  const catalog = sampleCatalog()
  catalog.nights[0]!.coverId = 'missing'
  expect(() => parseCatalog(catalog)).toThrow(/nights\[0\]\.coverId/)
})

test('two Photos sharing a link are refused', () => {
  const catalog = sampleCatalog()
  catalog.photos.push(structuredClone(catalog.photos[0]!))
  expect(() => parseCatalog(catalog)).toThrow(/photos\[1\]\.id/)
})

test('a lender that does not exist is named', () => {
  const catalog = sampleCatalog()
  catalog.photos[0]!.light.borrowFrom = 'nowhere'
  expect(() => parseCatalog(catalog)).toThrow(/photos\[0\]\.light\.borrowFrom/)
})

test.each(['itself', 'another'])('a Grey photo that borrows from a Grey photo, %s, is named', (which) => {
  const catalog = sampleCatalog()
  const [photo] = catalog.photos
  photo!.light.grey = true
  catalog.photos.push({ ...structuredClone(photo!), id: 'another' })
  photo!.light.borrowFrom = which === 'itself' ? photo!.id : 'another'
  expect(() => parseCatalog(catalog)).toThrow(/photos\[0\]\.light\.borrowFrom/)
})
