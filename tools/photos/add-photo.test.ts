import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { parseCatalog, type Catalog } from '../../src/catalog/parse.ts'
import { addPhoto, type Details, type Storage } from './add-photo.ts'
import { PHONE_EXIF, phoneOriginal, plain } from './originals.fixture.ts'
import { prepareRenditions } from './renditions.ts'

const EMPTY: Catalog = { nights: [], photos: [] }
const THALIA: Details = {
  date: '2024-08-29',
  artist: 'The Disco Biscuits',
  venue: 'Thalia Hall',
  city: 'Chicago',
  description: 'Lasers fan out over a crowd.',
}

function memoryStorage(originals: Record<string, Buffer>) {
  const published = new Map<string, Buffer>()
  const storage: Storage = {
    async readOriginal(name) {
      const bytes = originals[name]
      if (!bytes) throw new Error(`No Original named ${name}`)
      return bytes
    },
    async publishRendition(file, bytes) {
      published.set(file, bytes)
    },
  }
  return { storage, published }
}

test('records the Photo, its Night and its Renditions in the Catalog', async () => {
  const original = await phoneOriginal(900, 600)
  const { storage, published } = memoryStorage({ 'IMG_1.jpg': original })
  const catalog = parseCatalog(await addPhoto(EMPTY, 'IMG_1.jpg', THALIA, storage))

  expect(catalog.nights).toEqual([
    {
      id: '2024-08-29-thalia-hall',
      date: '2024-08-29',
      venue: 'Thalia Hall',
      city: 'Chicago',
      artist: 'The Disco Biscuits',
      coverId: 'the-disco-biscuits-2024-08-29',
    },
  ])
  const [photo] = catalog.photos
  expect(photo).toMatchObject({
    id: 'the-disco-biscuits-2024-08-29',
    nightId: '2024-08-29-thalia-hall',
    originalName: 'IMG_1.jpg',
    originalHash: createHash('sha256').update(original).digest('hex'),
    takenAt: '2024-08-29T23:09:37',
    width: 900,
    height: 600,
  })
  const { avif, jpeg, preview } = photo!.renditions
  expect([...avif, jpeg, preview].map(({ file }) => file).sort()).toEqual([...published.keys()].sort())
})

test('stops before publishing anything if location or device data survived', async () => {
  const { storage, published } = memoryStorage({ 'IMG_1.jpg': await phoneOriginal(900, 600) })
  for (const format of ['jpeg', 'avif'] as const) {
    const leaky: typeof prepareRenditions = async (original) => {
      const renditions = await prepareRenditions(original)
      renditions.avif.at(-1)!.bytes = await plain(90, 60).withExif(PHONE_EXIF).toFormat(format).toBuffer()
      return renditions
    }
    await expect(addPhoto(EMPTY, 'IMG_1.jpg', THALIA, storage, leaky)).rejects.toThrow(
      /the-disco-biscuits-2024-08-29-900\.[0-9a-f]+\.avif still contains Exif/,
    )
  }
  expect(published.size).toBe(0)
})

test('refuses bad details before publishing anything, naming the field', async () => {
  const { storage, published } = memoryStorage({ 'IMG_1.jpg': await phoneOriginal(900, 600) })
  await expect(addPhoto(EMPTY, 'IMG_1.jpg', { ...THALIA, date: 'August 29' }, storage)).rejects.toThrow(/date/)
  expect(published.size).toBe(0)
})

test('a second Photo joins its Night and gets its own link', async () => {
  const { storage } = memoryStorage({
    'IMG_1.jpg': await phoneOriginal(900, 600),
    'IMG_2.jpg': await phoneOriginal(800, 600),
  })
  const first = await addPhoto(EMPTY, 'IMG_1.jpg', THALIA, storage)
  const { nights, photos } = await addPhoto(first, 'IMG_2.jpg', THALIA, storage)
  expect(nights).toEqual(first.nights)
  expect(photos.map(({ id }) => id)).toEqual(['the-disco-biscuits-2024-08-29', 'the-disco-biscuits-2024-08-29-2'])
})

test('running it again with a corrected Artist keeps the link', async () => {
  const { storage } = memoryStorage({ 'IMG_1.jpg': await phoneOriginal(900, 600) })
  const first = await addPhoto(EMPTY, 'IMG_1.jpg', { ...THALIA, artist: 'Biscuits' }, storage)
  const again = await addPhoto(first, 'IMG_1.jpg', THALIA, storage)
  expect(again.photos.map(({ id }) => id)).toEqual(['biscuits-2024-08-29'])
  expect(again.nights).toHaveLength(1)
  expect(again.nights[0]).toMatchObject({ artist: 'The Disco Biscuits', coverId: 'biscuits-2024-08-29' })
})

test('running it again with nothing new changes nothing', async () => {
  const { storage } = memoryStorage({ 'IMG_1.jpg': await phoneOriginal(900, 600) })
  const first = await addPhoto(EMPTY, 'IMG_1.jpg', THALIA, storage)
  expect(await addPhoto(first, 'IMG_1.jpg', THALIA, storage)).toEqual(first)
})

test('an Original without a date taken is recorded without one', async () => {
  const { storage } = memoryStorage({ 'scan.png': await plain(900, 600).png().toBuffer() })
  const { photos } = await addPhoto(EMPTY, 'scan.png', THALIA, storage)
  expect(photos[0]).not.toHaveProperty('takenAt')
})

test('a second Photo with a different Artist leaves the Night and its other Photos alone', async () => {
  const { storage } = memoryStorage({
    'IMG_1.jpg': await phoneOriginal(900, 600),
    'IMG_2.jpg': await phoneOriginal(800, 600),
  })
  const first = await addPhoto(EMPTY, 'IMG_1.jpg', THALIA, storage)
  const { nights, photos } = await addPhoto(first, 'IMG_2.jpg', { ...THALIA, artist: 'Lotus' }, storage)
  expect(nights).toEqual(first.nights)
  expect(photos[0]).toEqual(first.photos[0])
  expect(photos[1]).toMatchObject({ id: 'lotus-2024-08-29', artist: 'Lotus' })
})

test('leaving out the Artist and Event keeps the ones the Night has', async () => {
  const { storage } = memoryStorage({
    'IMG_1.jpg': await phoneOriginal(900, 600),
    'IMG_2.jpg': await phoneOriginal(800, 600),
  })
  const { artist: _artist, ...unnamed } = THALIA
  const first = await addPhoto(EMPTY, 'IMG_1.jpg', { ...THALIA, event: 'Biscuits Weekend' }, storage)
  expect((await addPhoto(first, 'IMG_1.jpg', unnamed, storage)).nights).toEqual(first.nights)

  const second = await addPhoto(first, 'IMG_2.jpg', unnamed, storage)
  expect(second.nights).toEqual(first.nights)
  expect(second.photos[1]!.id).toBe('the-disco-biscuits-2024-08-29-2')
})

test('refuses to change a Night that other Photos share, naming the field', async () => {
  const { storage, published } = memoryStorage({
    'IMG_1.jpg': await phoneOriginal(900, 600),
    'IMG_2.jpg': await phoneOriginal(800, 600),
  })
  const first = await addPhoto(EMPTY, 'IMG_1.jpg', THALIA, storage)
  published.clear()
  await expect(addPhoto(first, 'IMG_2.jpg', { ...THALIA, city: 'Boston' }, storage)).rejects.toThrow(/city/)
  expect(published.size).toBe(0)
})

test('a Night on the old date of a corrected one gets its own link', async () => {
  const { storage } = memoryStorage({
    'IMG_1.jpg': await phoneOriginal(900, 600),
    'IMG_2.jpg': await phoneOriginal(800, 600),
  })
  const first = await addPhoto(EMPTY, 'IMG_1.jpg', THALIA, storage)
  first.nights[0]!.date = '2024-08-28'
  const { nights } = await addPhoto(first, 'IMG_2.jpg', THALIA, storage)
  expect(nights).toMatchObject([first.nights[0]!, { id: '2024-08-29-thalia-hall-2', date: '2024-08-29' }])
})
