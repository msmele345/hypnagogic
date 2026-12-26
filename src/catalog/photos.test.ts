import { expect, test } from 'vitest'
import { nightDateOf, openingPhoto, photoOrder, titleOf } from './photos.ts'
import { sampleCatalog } from './sample.ts'

test('the title is the Artist, or the Event, or the Venue, in that order', () => {
  const { nights: [night], photos: [photo] } = sampleCatalog()
  const { artist: _artist, ...unnamed } = night!
  expect(titleOf({ ...photo!, artist: 'Khruangbin' }, night!)).toBe('Khruangbin')
  expect(titleOf(photo!, { ...night!, event: 'Lollapalooza' })).toBe('Phish')
  expect(titleOf(photo!, { ...unnamed, event: 'Lollapalooza' })).toBe('Lollapalooza')
  expect(titleOf(photo!, unnamed)).toBe('Sphere')
})

test('the site opens on the newest Night’s Cover', () => {
  const catalog = sampleCatalog()
  const [night] = catalog.nights
  const [photo] = catalog.photos
  catalog.nights.push({ ...night!, id: 'newer', date: '2024-12-29', coverId: 'newer-2' })
  catalog.nights.push({ ...night!, id: 'older', date: '2023-10-21', coverId: 'older-1' })
  catalog.photos.push({ ...photo!, id: 'newer-1', nightId: 'newer' })
  catalog.photos.push({ ...photo!, id: 'newer-2', nightId: 'newer' })
  catalog.photos.push({ ...photo!, id: 'older-1', nightId: 'older' })

  const { photo: opening, night: openingNight } = openingPhoto(catalog)
  expect([opening.id, openingNight.id]).toEqual(['newer-2', 'newer'])
})

test.each([
  ['2024-12-29T23:59:59', '2024-12-29'],
  ['2024-12-30T01:58:29', '2024-12-29'],
  ['2024-12-30T05:59:59', '2024-12-29'],
  ['2024-12-30T06:00:00', '2024-12-30'],
  ['2024-09-01T00:51:00', '2024-08-31'],
  ['2024-03-01T02:00:00', '2024-02-29'],
  ['2025-01-01T03:15:00', '2024-12-31'],
])('a Photo taken at %s belongs to the Night of %s', (takenAt, date) => {
  expect(nightDateOf(takenAt)).toBe(date)
})

test('Next plays Covers first and other Photos in time order, Previous reverses it, and both wrap', () => {
  const catalog = sampleCatalog()
  const night = catalog.nights[0]!
  const photo = catalog.photos[0]!
  catalog.nights.push({ ...night, id: 'older', date: '2023-10-21', coverId: 'last' })
  catalog.nights.push({ ...night, id: 'newer', date: '2024-12-29', coverId: 'first' })
  catalog.photos.push(
    { ...photo, id: 'last', nightId: 'older' },
    { ...photo, id: 'after-midnight', takenAt: '2024-04-22T01:00:00' },
    { ...photo, id: 'first', nightId: 'newer' },
    { ...photo, id: 'early', takenAt: '2024-04-21T19:00:00' },
  )

  const order = photoOrder(catalog)
  const walk = (step: 1 | -1) => {
    let current = order.opening
    return Array.from({ length: 5 }, () => {
      current = order.move(current, step)
      return current.photo.id
    })
  }
  expect(walk(1)).toEqual(['phish-2024-04-21', 'early', 'after-midnight', 'last', 'first'])
  expect(walk(-1)).toEqual(['last', 'after-midnight', 'early', 'phish-2024-04-21', 'first'])
})
