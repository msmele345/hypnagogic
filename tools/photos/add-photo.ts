import { createHash } from 'node:crypto'
import exifr from 'exifr'
import { parseCatalog, type Catalog, type Night, type Photo, type Rendition } from '../../src/catalog/parse.ts'
import { titleOf } from '../../src/catalog/photos.ts'
import { readLight } from './light.ts'
import { privateDataIn } from './private-data.ts'
import { prepareRenditions, type PreparedFile } from './renditions.ts'

/** What the owner supplies. Everything except the description belongs to the whole Night. */
export type Details = {
  date: string
  venue: string
  city: string
  artist?: string | undefined
  event?: string | undefined
  description: string
}

export type Storage = {
  readOriginal(name: string): Promise<Buffer>
  /** Makes a Rendition public. Publishing one that is already there does nothing. */
  publishRendition(file: string, bytes: Buffer): Promise<void>
}

/**
 * Prepares one Original, publishes its Renditions, and returns the Catalog with the Photo in it.
 * Running it again on the same Original updates its details and keeps its link.
 */
export async function addPhoto(
  catalog: Catalog,
  originalName: string,
  details: Details,
  storage: Storage,
  prepare = prepareRenditions,
): Promise<Catalog> {
  const original = await storage.readOriginal(originalName)
  const originalHash = createHash('sha256').update(original).digest('hex')
  const known = catalog.photos.find((photo) => photo.originalHash === originalHash)

  const id = known?.id ?? newPhotoId(catalog, details)
  const night = nightFor(catalog, details, known, id)
  const [prepared, light, takenAt] = await Promise.all([
    prepare(original),
    readLight(original),
    readTakenAt(original),
  ])

  const files = new Map<string, Buffer>()
  const name = (label: string | number, { bytes, extension, width, height }: PreparedFile): Rendition => {
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
    const file = `${id}-${label}.${hash}.${extension}`
    files.set(file, bytes)
    return { file, width, height }
  }

  const photo: Photo = {
    id,
    nightId: night.id,
    originalName,
    originalHash,
    ...(takenAt && { takenAt }),
    ...(known?.artist && { artist: known.artist }),
    description: details.description,
    width: prepared.width,
    height: prepared.height,
    renditions: {
      avif: prepared.avif.map((file) => name(file.width, file)),
      jpeg: name(prepared.jpeg.width, prepared.jpeg),
      preview: name('preview', prepared.preview),
    },
    light: { ...light, ...(known?.light.borrowFrom && { borrowFrom: known.light.borrowFrom }) },
  }

  const updated = parseCatalog({
    nights: replaceOrAppend(catalog.nights, night),
    photos: replaceOrAppend(catalog.photos, photo),
  })

  // Check every file before the first one becomes public.
  for (const [file, bytes] of files) {
    const found = await privateDataIn(bytes)
    if (found.length > 0) throw new Error(`Stopped: ${file} still contains ${found.join(', ')} data`)
  }
  for (const [file, bytes] of files) await storage.publishRendition(file, bytes)
  return updated
}

/** The Photo's own Night if it has one, or the Night at that Venue on that date, or a new one. */
function nightFor(catalog: Catalog, details: Details, known: Photo | undefined, photoId: string): Night {
  const { date, venue, city, artist, event } = details
  const existing = catalog.nights.find((night) =>
    known ? night.id === known.nightId : night.date === date && night.venue === venue,
  )
  return {
    id: existing?.id ?? `${date}-${slug(venue)}`,
    date,
    venue,
    city,
    ...(event && { event }),
    ...(artist && { artist }),
    coverId: existing?.coverId ?? photoId,
  }
}

function newPhotoId(catalog: Catalog, details: Details): string {
  const base = `${slug(titleOf({}, details))}-${details.date}`
  const taken = new Set(catalog.photos.map(({ id }) => id))
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
  return id
}

const slug = (words: string) =>
  words
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const replaceOrAppend = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some(({ id }) => id === item.id)
    ? list.map((entry) => (entry.id === item.id ? item : entry))
    : [...list, item]

/** Local time at the Venue, as the camera wrote it. */
async function readTakenAt(original: Buffer): Promise<string | undefined> {
  const tags = await exifr.parse(original, { pick: ['DateTimeOriginal'], reviveValues: false }).catch(() => undefined)
  const parts = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(tags?.DateTimeOriginal ?? '')
  return parts ? `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}` : undefined
}
