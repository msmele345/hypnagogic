import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { parseCatalog, type Catalog } from '../../src/catalog/parse.ts'
import { readDraft, writeDraft, type Draft } from './draft.ts'
import { importBatch } from './import-batch.ts'
import { phoneOriginal, plain } from './originals.fixture.ts'
import { publishBatch, type CatalogFile, type PublicRendition, type RenditionStorage } from './publish-batch.ts'

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'publish-test-'))
})
afterEach(() => rm(folder, { recursive: true }))

function memoryCatalog(): CatalogFile & { catalog: Catalog } {
  return {
    catalog: { nights: [], photos: [] },
    read() {
      return structuredClone(this.catalog)
    },
    write(next) {
      this.catalog = parseCatalog(structuredClone(next))
    },
  }
}

/** Answers the way Azure does: a file is there whole or not at all, and never replaced. */
function memoryStorage() {
  const files = new Map<string, PublicRendition>()
  const storage: RenditionStorage = {
    async publishRendition(file, bytes) {
      if (files.has(file)) return
      files.set(file, {
        bytes,
        contentType: file.endsWith('.avif') ? 'image/avif' : 'image/jpeg',
        cacheControl: 'public, max-age=31536000, immutable',
      })
    },
    async openRendition(file) {
      const found = files.get(file)
      if (!found) throw new Error(`404 for ${file}`)
      return found
    },
  }
  return { storage, files }
}

const importing = (catalog: Catalog, originals: Record<string, Buffer>) =>
  importBatch(
    catalog,
    { listOriginals: async () => Object.keys(originals), readOriginal: async (name) => originals[name]! },
    folder,
  )

/** What the owner does between an import and a publish. */
async function describe(change: (draft: Draft) => void) {
  const draft = await readDraft(folder)
  change(draft)
  await writeDraft(folder, draft)
}

const THALIA = { venue: 'Thalia Hall', city: 'Chicago', artist: 'The Disco Biscuits' }

const withDetails = (details: Partial<Draft['nights'][number]>) => (draft: Draft) => {
  for (const night of draft.nights) Object.assign(night, details)
  for (const photo of draft.photos) photo.description ??= `What ${photo.originalName} shows.`
}

test('makes described Photos part of the Catalog, with their Renditions public', async () => {
  const catalog = memoryCatalog()
  const { storage, files } = memoryStorage()
  await importing(catalog.catalog, {
    'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:30 01:10:00'),
    'IMG_2.jpg': await phoneOriginal(61, 40, '2024:08:29 23:09:37'),
  })
  await describe(withDetails(THALIA))
  const added = await publishBatch(catalog, storage, folder)

  const { nights, photos } = catalog.catalog
  expect(added).toEqual(photos)
  expect(nights).toEqual([
    { id: '2024-08-29-thalia-hall', date: '2024-08-29', ...THALIA, coverId: 'the-disco-biscuits-2024-08-29' },
  ])
  expect(photos).toMatchObject([
    { id: 'the-disco-biscuits-2024-08-29', nightId: '2024-08-29-thalia-hall', originalName: 'IMG_2.jpg' },
    { id: 'the-disco-biscuits-2024-08-29-2', nightId: '2024-08-29-thalia-hall', originalName: 'IMG_1.jpg' },
  ])
  const linked = photos.flatMap(({ renditions: { avif, jpeg, preview } }) => [...avif, jpeg, preview])
  expect(linked.map(({ file }) => file).sort()).toEqual([...files.keys()].sort())
})

test('refuses while any Photo is missing details, naming every gap and publishing nothing', async () => {
  const catalog = memoryCatalog()
  const { storage, files } = memoryStorage()
  await importing(catalog.catalog, {
    'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:29 23:09:37'),
    'IMG_2.jpg': await phoneOriginal(61, 40, '2024:12:29 22:10:00'),
    'scan.jpg': await plain(62, 40).jpeg().toBuffer(),
  })
  await describe((draft) => {
    Object.assign(draft.nights.find(({ date }) => date === '2024-08-29')!, THALIA)
    draft.photos.find(({ originalName }) => originalName === 'IMG_1.jpg')!.description = 'Lasers.'
    draft.photos.find(({ originalName }) => originalName === 'IMG_2.jpg')!.description = 'Red beams.'
  })
  const refusal = await publishBatch(catalog, storage, folder).catch(String)
  expect(refusal).toMatch(/IMG_2\.jpg +Venue, city\n/)
  expect(refusal).toMatch(/scan\.jpg +date, Venue, city, description$/)
  expect(refusal).not.toContain('IMG_1.jpg')
  expect(files.size).toBe(0)
  expect(catalog.catalog.photos).toEqual([])
})

/** One Photo, imported and described, ready to publish. */
async function oneReady(catalog: Catalog) {
  await importing(catalog, { 'IMG_1.jpg': await phoneOriginal(60, 40) })
  await describe(withDetails(THALIA))
}

test.each<[string, Partial<PublicRendition> | 'missing', RegExp]>([
  ['is missing', 'missing', /404/],
  ['arrived damaged', { bytes: Buffer.from('half a pic') }, /\.jpg.*not the picture/],
  ['is served as a download', { contentType: 'application/octet-stream' }, /\.jpg.*application\/octet-stream/],
  ['is served without a one-year cache', { cacheControl: 'max-age=3600' }, /\.jpg.*max-age=3600/],
])('leaves the Catalog alone when a public Rendition %s', async (_what, wrong, message) => {
  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  await oneReady(catalog.catalog)
  const faulty: RenditionStorage = {
    ...storage,
    async openRendition(file) {
      const found = await storage.openRendition(file)
      if (!file.includes('-preview')) return found
      if (wrong === 'missing') throw new Error(`404 for ${file}`)
      return { ...found, ...wrong }
    },
  }
  await expect(publishBatch(catalog, faulty, folder)).rejects.toThrow(message)
  expect(catalog.catalog.photos).toEqual([])
})

test('an interrupted publish finishes when run again, with the same result as one that never stopped', async () => {
  const originals = { 'IMG_1.jpg': await phoneOriginal(60, 40), 'IMG_2.jpg': await phoneOriginal(61, 40) }
  const whole = memoryCatalog()
  await importing(whole.catalog, originals)
  await describe(withDetails(THALIA))
  await publishBatch(whole, memoryStorage().storage, folder)

  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  let uploads = 0
  const dropping: RenditionStorage = {
    ...storage,
    async publishRendition(file, bytes) {
      if (++uploads === 4) throw new Error('The connection was lost')
      return storage.publishRendition(file, bytes)
    },
  }
  await expect(publishBatch(catalog, dropping, folder)).rejects.toThrow('The connection was lost')
  expect(catalog.catalog.photos).toEqual([])

  const fullDisk: CatalogFile = {
    ...catalog,
    write: () => {
      throw new Error('No space left')
    },
  }
  await expect(publishBatch(fullDisk, storage, folder)).rejects.toThrow('No space left')
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog).toEqual(whole.catalog)
})

test('publishing twice changes nothing', async () => {
  const catalog = memoryCatalog()
  const { storage, files } = memoryStorage()
  await oneReady(catalog.catalog)
  await publishBatch(catalog, storage, folder)
  const [published, uploaded] = [catalog.catalog, new Map(files)]

  expect(await publishBatch(catalog, storage, folder)).toEqual([])
  expect(catalog.catalog).toEqual(published)
  expect(files).toEqual(uploaded)
})

test('a Photo keeps its link when its Artist, Venue or date is corrected later', async () => {
  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  const first = { 'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:29 23:09:37') }
  await importing(catalog.catalog, first)
  await describe(withDetails({ ...THALIA, venue: 'Thalia', artist: 'Biscuits' }))
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog.photos.map(({ id }) => id)).toEqual(['biscuits-2024-08-29'])

  Object.assign(catalog.catalog.nights[0]!, { ...THALIA, date: '2024-08-28' })
  const corrected = structuredClone(catalog.catalog)
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog).toEqual(corrected)

  // A Night that really was on the old date, with the old name, gets links of its own.
  await importing(catalog.catalog, { ...first, 'IMG_2.jpg': await phoneOriginal(61, 40, '2024:08:29 21:00:00') })
  await describe(withDetails({ ...THALIA, venue: 'Thalia', artist: 'Biscuits' }))
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog.nights[0]).toEqual(corrected.nights[0])
  expect(catalog.catalog.photos[0]).toEqual(corrected.photos[0])
  expect(catalog.catalog.nights[1]).toMatchObject({ id: '2024-08-29-thalia-2', coverId: 'biscuits-2024-08-29-2' })
})

test('a new Photo joins the published Night of its date without changing it', async () => {
  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  const first = { 'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:29 23:09:37') }
  await importing(catalog.catalog, first)
  await describe(withDetails(THALIA))
  await publishBatch(catalog, storage, folder)
  const [night] = structuredClone(catalog.catalog.nights)

  await importing(catalog.catalog, { ...first, 'IMG_2.jpg': await phoneOriginal(61, 40, '2024:08:29 21:00:00') })
  await describe(withDetails({}))
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog.nights).toEqual([night])
  expect(catalog.catalog.photos.map(({ id }) => id)).toEqual([
    'the-disco-biscuits-2024-08-29',
    'the-disco-biscuits-2024-08-29-2',
  ])
})

test('uses the Cover the owner chose, and a Photo’s own Artist in its link', async () => {
  const catalog = memoryCatalog()
  await importing(catalog.catalog, {
    'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:03 21:45:53'),
    'IMG_2.jpg': await phoneOriginal(61, 40, '2024:08:03 21:52:20'),
    'IMG_3.jpg': await phoneOriginal(62, 40, '2024:08:03 22:30:00'),
  })
  await describe((draft) => {
    const chosen = draft.photos.find(({ originalName }) => originalName === 'IMG_2.jpg')!
    chosen.artist = 'Skrillex'
    withDetails({
      venue: 'Grant Park',
      city: 'Chicago',
      event: 'Lollapalooza',
      coverHash: chosen.originalHash,
    })(draft)
  })
  await publishBatch(catalog, memoryStorage().storage, folder)
  expect(catalog.catalog.nights).toMatchObject([{ event: 'Lollapalooza', coverId: 'skrillex-2024-08-03' }])
  expect(catalog.catalog.photos.map(({ id, artist }) => [id, artist])).toEqual([
    ['lollapalooza-2024-08-03', undefined],
    ['skrillex-2024-08-03', 'Skrillex'],
    ['lollapalooza-2024-08-03-2', undefined],
  ])
})

test('an undated Photo joins the published Night the owner says it is from', async () => {
  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  await oneReady(catalog.catalog)
  await publishBatch(catalog, storage, folder)
  const [night] = structuredClone(catalog.catalog.nights)

  const scan = { 'scan.jpg': await plain(62, 40).jpeg().toBuffer() }
  await importing(catalog.catalog, scan)
  const from = (details: Partial<Draft['nights'][number]>) =>
    describe((draft) => {
      Object.assign(draft.nights.find(({ id }) => id.startsWith('undated'))!, details)
      withDetails({})(draft)
    })
  await from({ date: '2024-08-29', ...THALIA, city: 'Boston' })
  await expect(publishBatch(catalog, storage, folder)).rejects.toThrow(/city is "Chicago", not "Boston"/)

  await from({ city: 'Chicago', artist: 'Lotus' })
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog.nights).toEqual([night])
  expect(catalog.catalog.photos[1]).toMatchObject({ id: 'lotus-2024-08-29', nightId: night!.id, artist: 'Lotus' })
})

test('never publishes a Rendition that is not the one the import checked', async () => {
  const catalog = memoryCatalog()
  const { storage, files } = memoryStorage()
  await oneReady(catalog.catalog)
  const [photo] = (await readDraft(folder)).photos
  const path = join(folder, 'renditions', photo!.renditions.avif[0]!.file)

  await writeFile(path, await phoneOriginal(60, 40))
  await expect(publishBatch(catalog, storage, folder)).rejects.toThrow(/\.avif has changed[^]*photos:import/)
  await rm(path)
  await expect(publishBatch(catalog, storage, folder)).rejects.toThrow(/\.avif has gone[^]*photos:import/)
  expect(files.size).toBe(0)
  expect(catalog.catalog.photos).toEqual([])
})

test('a later Photo never joins a Night whose date was corrected', async () => {
  const first = { 'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:29 23:09:37') }
  const both = { ...first, 'IMG_2.jpg': await phoneOriginal(61, 40, '2024:08:29 21:00:00') }
  const needsEverything = /IMG_2\.jpg +Venue, city$/
  const describeAll = (draft: Draft) => {
    for (const photo of draft.photos) photo.description = 'Lasers.'
  }

  // Corrected in the Draft, before publishing.
  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  await importing(catalog.catalog, first)
  await describe(withDetails({ ...THALIA, date: '2024-08-28' }))
  await importing(catalog.catalog, both)
  await describe(describeAll)
  await expect(publishBatch(catalog, storage, folder)).rejects.toThrow(needsEverything)

  // Corrected in the Catalog, after publishing.
  await rm(join(folder, 'draft.json'))
  await importing(catalog.catalog, first)
  await describe(withDetails(THALIA))
  await publishBatch(catalog, storage, folder)
  catalog.catalog.nights[0]!.date = '2024-08-28'
  await importing(catalog.catalog, both)
  await describe(describeAll)
  await expect(publishBatch(catalog, storage, folder)).rejects.toThrow(needsEverything)
})

test('keeps the chosen Cover when two proposed Nights turn out to be one', async () => {
  const catalog = memoryCatalog()
  await importing(catalog.catalog, {
    'a scan.jpg': await plain(62, 40).jpeg().toBuffer(),
    'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:29 21:00:00'),
    'IMG_2.jpg': await phoneOriginal(61, 40, '2024:08:29 23:09:37'),
  })
  await describe((draft) => {
    withDetails({ ...THALIA, date: '2024-08-29' })(draft)
    const chosen = draft.photos.find(({ originalName }) => originalName === 'IMG_2.jpg')!
    draft.nights.find(({ id }) => id === chosen.nightId)!.coverHash = chosen.originalHash
  })
  await publishBatch(catalog, memoryStorage().storage, folder)
  const { nights, photos } = catalog.catalog
  expect(nights).toHaveLength(1)
  expect(photos.find(({ id }) => id === nights[0]!.coverId)?.originalName).toBe('IMG_2.jpg')
})

test('a Photo waiting for a Night still has one after an uncommitted Catalog is discarded', async () => {
  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  const first = { 'IMG_1.jpg': await phoneOriginal(60, 40, '2024:08:29 21:00:00') }
  const both = { ...first, 'IMG_2.jpg': await phoneOriginal(61, 40, '2024:08:29 23:09:37') }
  await importing(catalog.catalog, first)
  await describe(withDetails(THALIA))
  await publishBatch(catalog, storage, folder)
  await importing(catalog.catalog, both)
  await describe(withDetails({}))

  catalog.catalog = { nights: [], photos: [] }
  await importing(catalog.catalog, both)
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog.nights).toMatchObject([{ id: '2024-08-29-thalia-hall', ...THALIA }])
  expect(catalog.catalog.photos).toHaveLength(2)
})

test('never overwrites an edit made to the Catalog while it was publishing', async () => {
  const catalog = memoryCatalog()
  const { storage } = memoryStorage()
  await oneReady(catalog.catalog)
  await publishBatch(catalog, storage, folder)
  await importing(catalog.catalog, { 'IMG_2.jpg': await phoneOriginal(61, 40, '2024:12:29 22:10:00') })
  await describe((draft) => Object.assign(draft.nights.at(-1)!, THALIA) && withDetails({})(draft))
  const editing: RenditionStorage = {
    ...storage,
    async publishRendition(file, bytes) {
      catalog.catalog.nights[0]!.city = 'Boston'
      return storage.publishRendition(file, bytes)
    },
  }
  await expect(publishBatch(catalog, editing, folder)).rejects.toThrow(/Catalog changed[^]*again/)
  await publishBatch(catalog, storage, folder)
  expect(catalog.catalog.nights.map(({ city }) => city)).toEqual(['Boston', 'Chicago'])
})
