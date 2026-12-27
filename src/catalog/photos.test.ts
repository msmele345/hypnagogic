import { expect, test } from 'vitest'
import { nightDateOf, photoOrder, titleOf } from './photos.ts'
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

  const { photo: opening, night: openingNight } = photoOrder(catalog).opening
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

type Rgb = [number, number, number]
const GREY: Rgb = [0.5, 0.5, 0.5]
const DULL: Rgb = [0.6, 0.4, 0.4]
const VIVID: Rgb = [1, 0, 0]

function catalogOf(...wanted: { id: string; night: string; date: string; color: Rgb; grey?: boolean; borrowFrom?: string }[]) {
  const catalog = sampleCatalog()
  const night = catalog.nights[0]!
  const photo = catalog.photos[0]!
  catalog.nights = [...new Map(wanted.map((one) => [one.night, { ...night, id: one.night, date: one.date, coverId: one.id }])).values()]
  catalog.photos = wanted.map(({ id, night, color, grey = color === GREY, borrowFrom }) => ({
    ...photo,
    id,
    nightId: night,
    light: { ...photo.light, colors: [color, color, color], grey, borrowFrom },
  }))
  return catalog
}

const lenderOf = (id: string, catalog: ReturnType<typeof sampleCatalog>) => photoOrder(catalog).find(id)!.lightFrom.id

const APRIL = { night: 'april', date: '2024-04-21' }

test('a colorful Photo lights the page itself', () => {
  const catalog = catalogOf(
    { id: 'dull', ...APRIL, color: DULL, borrowFrom: 'vivid' },
    { id: 'vivid', ...APRIL, color: VIVID },
  )
  expect(photoOrder(catalog).find('dull')!.lightFrom).toBe(catalog.photos[0])
})

test('a Grey photo borrows from the most colorful Photo of its Night', () => {
  const catalog = catalogOf(
    { id: 'grey', ...APRIL, color: GREY },
    { id: 'dull', ...APRIL, color: DULL },
    { id: 'vivid', ...APRIL, color: VIVID },
  )
  expect(lenderOf('grey', catalog)).toBe('vivid')
})

test.each([
  ['earlier', '2024-04-18', '2024-04-28'],
  ['later', '2024-04-14', '2024-04-24'],
])('with no lender in its Night, a Grey photo borrows from the nearest Night, here the %s one', (side, earlier, later) => {
  const catalog = catalogOf(
    { id: 'grey', ...APRIL, color: GREY },
    { id: 'earlier', night: 'earlier', date: earlier, color: side === 'earlier' ? DULL : VIVID },
    { id: 'later', night: 'later', date: later, color: side === 'later' ? DULL : VIVID },
  )
  expect(lenderOf('grey', catalog)).toBe(side)
})

test.each([
  ['another date', '2024-04-22'],
  ['the same date', APRIL.date],
])('its own Night comes before a more colorful Photo of another Night on %s', (_, date) => {
  const catalog = catalogOf(
    { id: 'grey', ...APRIL, color: GREY },
    { id: 'elsewhere', night: 'elsewhere', date, color: VIVID },
    { id: 'own', ...APRIL, color: DULL },
  )
  expect(lenderOf('grey', catalog)).toBe('own')
})

test('a nearer Night with only Grey photos is skipped', () => {
  const catalog = catalogOf(
    { id: 'grey', ...APRIL, color: GREY },
    { id: 'also-grey', night: 'near', date: '2024-04-22', color: VIVID, grey: true },
    { id: 'far', night: 'far', date: '2023-10-21', color: DULL },
  )
  expect(lenderOf('grey', catalog)).toBe('far')
})

test('a lender chosen by hand wins', () => {
  const catalog = catalogOf(
    { id: 'grey', ...APRIL, color: GREY, borrowFrom: 'far' },
    { id: 'vivid', ...APRIL, color: VIVID },
    { id: 'far', night: 'far', date: '2023-10-21', color: DULL },
  )
  expect(lenderOf('grey', catalog)).toBe('far')
})

test('when every Photo is Grey, each lights the page itself', () => {
  const catalog = catalogOf({ id: 'grey', ...APRIL, color: GREY }, { id: 'also-grey', ...APRIL, color: GREY })
  expect(lenderOf('grey', catalog)).toBe('grey')
})
