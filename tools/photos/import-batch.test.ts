import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Catalog } from '../../src/catalog/parse.ts'
import { sampleCatalog } from '../../src/catalog/sample.ts'
import { IMPORT_FOLDER } from './draft.ts'
import { importBatch, type ImportReport, type Originals } from './import-batch.ts'
import { asHeic, PHONE_EXIF, phoneOriginal, plain, strongestP3Red, withMoreBrands } from './originals.fixture.ts'
import { privateDataIn } from './private-data.ts'
import { sha256 } from './prepare-photo.ts'
import { prepareRenditions } from './renditions.ts'

const EMPTY: Catalog = { nights: [], photos: [] }

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'import-test-'))
})
afterEach(() => rm(folder, { recursive: true }))

function container(files: Record<string, Buffer>): Originals {
  return {
    listOriginals: async () => Object.keys(files),
    readOriginal: async (name) => files[name]!,
  }
}

/** Every file the import has left in its folder, by path. */
async function saved(): Promise<Map<string, Buffer>> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  const paths = entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name))
  return new Map(await Promise.all(paths.sort().map(async (path) => [path, await readFile(path)] as const)))
}

/** Which Photos each Night holds, by the Night's date. */
const nightsIn = ({ nights }: ImportReport) =>
  nights.map(({ date, photos }) => [date, photos.map(({ originalName }) => originalName)])

test('sorts a batch into proposed Nights, oldest first, by when each Photo was taken', async () => {
  const originals = container({
    'IMG_1.jpg': await phoneOriginal(60, 40, '2024:12:30 01:58:29'),
    'IMG_2.jpg': await phoneOriginal(61, 40, '2024:12:29 22:10:00'),
    'IMG_3.jpg': await phoneOriginal(62, 40, '2024:12:30 21:00:00'),
    'IMG_4.jpg': await phoneOriginal(63, 40, '2023:10:21 21:00:00'),
  })
  expect(nightsIn(await importBatch(EMPTY, originals, folder))).toEqual([
    ['2023-10-21', ['IMG_4.jpg']],
    ['2024-12-29', ['IMG_2.jpg', 'IMG_1.jpg']],
    ['2024-12-30', ['IMG_3.jpg']],
  ])
})

test('keeps Renditions without location or device data in its own folder', async () => {
  await importBatch(EMPTY, container({ 'IMG_1.jpg': await phoneOriginal(900, 600) }), folder)
  const pictures = [...(await saved())].filter(([path]) => /\.(avif|jpg)$/.test(path))
  // AVIF at 768 and 900, one JPEG and one link preview.
  expect(pictures).toHaveLength(4)
  for (const [, bytes] of pictures) expect(await privateDataIn(bytes)).toEqual([])
})

test('keeps a Photo with no date in a Night of its own, last, and never guesses one', async () => {
  const originals = container({
    '2019-06-01_panic.jpg': await plain(60, 40).jpeg().toBuffer(),
    'IMG_1.jpg': await phoneOriginal(61, 40, '2024:12:29 22:10:00'),
    'clock-never-set.jpg': await phoneOriginal(62, 40, '0000:00:00 00:00:00'),
    'impossible-day.jpg': await phoneOriginal(63, 40, '2023:02:30 21:00:00'),
  })
  const report = await importBatch(EMPTY, originals, folder)
  expect(nightsIn(report)).toEqual([
    ['2024-12-29', ['IMG_1.jpg']],
    [undefined, ['2019-06-01_panic.jpg']],
    [undefined, ['clock-never-set.jpg']],
    [undefined, ['impossible-day.jpg']],
  ])
  for (const { photos } of report.nights.slice(1)) expect(photos[0]).not.toHaveProperty('takenAt')
})

/** A Catalog with one Photo, from the Phish Night of 2024-04-21 at Sphere. */
function published(originalName: string, original: Buffer): Catalog {
  const catalog = sampleCatalog()
  Object.assign(catalog.photos[0]!, { originalName, originalHash: sha256(original) })
  return catalog
}

test('leaves out Photos the Catalog has, and adds new ones from the same date to their Night', async () => {
  const known = await phoneOriginal(60, 40, '2024:04:21 20:43:11')
  const originals = container({
    'IMG_1.jpg': known,
    'IMG_2.jpg': await phoneOriginal(61, 40, '2024:04:22 00:10:00'),
  })
  const report = await importBatch(published('IMG_1.jpg', known), originals, folder)
  expect(report.nights).toMatchObject([
    { date: '2024-04-21', joins: 'Sphere', photos: [{ originalName: 'IMG_2.jpg' }] },
  ])
  expect(report.skipped).toEqual([{ originalName: 'IMG_1.jpg', reason: 'already in the Catalog' }])
})

test('skips exact duplicates and videos, naming each one and why', async () => {
  const known = await phoneOriginal(60, 40)
  const fresh = await phoneOriginal(61, 40)
  const originals = container({
    'IMG_1.jpg': known,
    'IMG_1 copy.jpg': known,
    'IMG_2.jpg': fresh,
    'IMG_3.jpg': fresh,
    'IMG_4.MOV': Buffer.from('not opened'),
    'clip.mp4': Buffer.from('not opened'),
    'old.MPG': Buffer.from('not opened'),
  })
  const report = await importBatch(published('IMG_1.jpg', known), originals, folder)
  expect(nightsIn(report)).toEqual([['2024-08-29', ['IMG_2.jpg']]])
  expect(report.skipped).toEqual([
    { originalName: 'clip.mp4', reason: 'a video' },
    { originalName: 'IMG_1 copy.jpg', reason: 'the same file as IMG_1.jpg' },
    { originalName: 'IMG_1.jpg', reason: 'already in the Catalog' },
    { originalName: 'IMG_3.jpg', reason: 'the same file as IMG_2.jpg' },
    { originalName: 'IMG_4.MOV', reason: 'a video' },
    { originalName: 'old.MPG', reason: 'a video' },
  ])
})

test('reports a damaged file and imports the rest', async () => {
  const whole = await phoneOriginal(900, 600)
  const originals = container({
    'IMG_1.jpg': whole.subarray(0, whole.length / 2),
    'IMG_2.HEIC': Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic and then nothing', 'latin1'),
    'IMG_3.jpg': Buffer.alloc(0),
    'IMG_4.jpg': await phoneOriginal(60, 40),
  })
  const report = await importBatch(EMPTY, originals, folder)
  expect(nightsIn(report)).toEqual([['2024-08-29', ['IMG_4.jpg']]])
  expect(report.damaged).toEqual([
    { originalName: 'IMG_1.jpg', reason: expect.stringMatching(/./) },
    { originalName: 'IMG_2.HEIC', reason: expect.stringMatching(/./) },
    { originalName: 'IMG_3.jpg', reason: expect.stringMatching(/./) },
  ])
})

test('stops the whole run, saving nothing, if location or device data survived', async () => {
  const leaky: typeof prepareRenditions = async (original) => {
    const renditions = await prepareRenditions(original)
    renditions.jpeg.bytes = await plain(60, 40).withExif(PHONE_EXIF).jpeg().toBuffer()
    return renditions
  }
  const originals = container({ 'IMG_1.jpg': await phoneOriginal(60, 40) })
  await expect(importBatch(EMPTY, originals, folder, { prepare: leaky })).rejects.toThrow(/still contains Exif/)
  expect((await saved()).size).toBe(0)
})

// macOS converts HEIC, and the import only ever runs on the owner's Mac.
test.runIf(process.platform === 'darwin')('imports a HEIC Original upright, with its date and Display P3 color', async () => {
  const sideways = await plain(80, 60).withExif(PHONE_EXIF).withMetadata({ orientation: 6 }).jpeg().toBuffer()
  const originals = container({
    'IMG_1.HEIC': await asHeic(sideways),
    'IMG_2.HEIC': await asHeic(await strongestP3Red(90, 60)),
    'IMG_3.HEIC': withMoreBrands(await asHeic(await phoneOriginal(120, 80, '2024:08:30 01:10:00'))),
  })
  const report = await importBatch(EMPTY, originals, folder)
  expect(report.damaged).toEqual([])
  expect(nightsIn(report)).toEqual([
    ['2024-08-29', ['IMG_1.HEIC', 'IMG_3.HEIC']],
    [undefined, ['IMG_2.HEIC']],
  ])

  const pictures = [...(await saved())].filter(([path]) => path.endsWith('.avif')).map(([, bytes]) => bytes)
  const sizes = await Promise.all(pictures.map((bytes) => sharp(bytes).metadata()))
  expect(sizes.map(({ width, height }) => `${width} × ${height}`).sort()).toEqual(['120 × 80', '60 × 80', '90 × 60'])

  const red = pictures[sizes.findIndex(({ width }) => width === 90)]!
  // Squeezed into standard web color, this red would be stored as 234, 51, 35.
  const [r, g] = await sharp(red, { ignoreIcc: true }).raw().toBuffer()
  expect(r).toBeGreaterThan(245)
  expect(g).toBeLessThan(10)
})

test('running it again changes nothing', async () => {
  const originals = container({
    'IMG_1.jpg': await phoneOriginal(60, 40),
    'IMG_2.jpg': await plain(61, 40).jpeg().toBuffer(),
    'IMG_3.jpg': Buffer.from('damaged'),
  })
  const report = await importBatch(EMPTY, originals, folder)
  const before = await saved()
  expect(await importBatch(EMPTY, originals, folder)).toEqual({ ...report, added: [] })
  expect(await saved()).toEqual(before)
})

test('an interrupted run continues where it stopped', async () => {
  const files = { 'IMG_1.jpg': await phoneOriginal(60, 40), 'IMG_2.jpg': await phoneOriginal(61, 40) }
  const originals = container(files)
  const offline: Originals = {
    ...originals,
    async readOriginal(name) {
      if (name === 'IMG_2.jpg') throw new Error('The connection was lost')
      return originals.readOriginal(name)
    },
  }
  await expect(importBatch(EMPTY, offline, folder)).rejects.toThrow('The connection was lost')

  const report = await importBatch(EMPTY, originals, folder)
  expect(report.added).toEqual(['IMG_2.jpg'])
  expect(nightsIn(report)).toEqual([['2024-08-29', ['IMG_1.jpg', 'IMG_2.jpg']]])
})

test('a Rendition cut short by an interruption is made whole', async () => {
  const originals = container({ 'IMG_1.jpg': await phoneOriginal(60, 40) })
  await importBatch(EMPTY, originals, folder)
  const whole = await saved()
  for (const [path, bytes] of whole) {
    if (path.endsWith('draft.json')) await rm(path)
    else await writeFile(path, bytes.subarray(0, 100))
  }
  await importBatch(EMPTY, originals, folder)
  expect(await saved()).toEqual(whole)
})

test('git ignores everything an import leaves behind', () => {
  expect(execFileSync('git', ['check-ignore', join(IMPORT_FOLDER, 'draft.json')], { encoding: 'utf8' })).toContain('draft.json')
})

test('a Photo whose Original was renamed stays in its Night', async () => {
  const original = await phoneOriginal(60, 40)
  await importBatch(EMPTY, container({ 'IMG_1.jpg': original }), folder)
  for (const originalName of ['lasers.jpg', 'lasers.jpg ']) {
    const originals = container({ [originalName]: original })
    for (const _run of ['first', 'second']) {
      const report = await importBatch(EMPTY, originals, folder)
      expect(nightsIn(report)).toEqual([['2024-08-29', [originalName]]])
      expect(report).toMatchObject({ added: [], skipped: [], missing: [] })
    }
  }
})

test('names a waiting Photo whose Original is gone, and keeps it in the Draft', async () => {
  const originals = { 'IMG_1.jpg': await phoneOriginal(60, 40), 'IMG_2.jpg': await phoneOriginal(61, 40) }
  await importBatch(EMPTY, container(originals), folder)
  const before = await saved()
  const report = await importBatch(EMPTY, container({ 'IMG_2.jpg': originals['IMG_2.jpg'] }), folder)
  expect(nightsIn(report)).toEqual([['2024-08-29', ['IMG_2.jpg']]])
  expect(report.missing).toEqual(['IMG_1.jpg'])
  expect(await saved()).toEqual(before)
})

test('makes a waiting Photo’s Renditions again if they were deleted', async () => {
  const originals = container({ 'IMG_1.jpg': await phoneOriginal(60, 40) })
  await importBatch(EMPTY, originals, folder)
  const before = await saved()
  await rm(join(folder, 'renditions'), { recursive: true })
  expect((await importBatch(EMPTY, originals, folder)).added).toEqual([])
  expect(await saved()).toEqual(before)
})

test('a new Photo joins the published Night of its date, even if a proposed one has that date too', async () => {
  const [first, second] = [await phoneOriginal(60, 40, '2024:04:21 20:00:00'), await phoneOriginal(61, 40, '2024:04:21 21:00:00')]
  await importBatch(EMPTY, container({ 'IMG_1.jpg': first }), folder)
  const report = await importBatch(sampleCatalog(), container({ 'IMG_1.jpg': first, 'IMG_2.jpg': second }), folder)
  expect(report.nights.find(({ joins }) => joins === 'Sphere')?.photos).toMatchObject([{ originalName: 'IMG_2.jpg' }])
})

test('trouble on this Mac stops the run instead of calling the Original damaged', async () => {
  vi.stubEnv('TMPDIR', join(folder, 'nowhere'))
  try {
    const heic = Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1')
    await expect(importBatch(EMPTY, container({ 'IMG_1.HEIC': heic }), folder)).rejects.toThrow(/ENOENT/)
  } finally {
    vi.unstubAllEnvs()
  }
})
