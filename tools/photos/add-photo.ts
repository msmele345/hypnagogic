import { createHash } from 'node:crypto'
import exifr from 'exifr'
import { parseCatalog, type Catalog, type Night, type Photo, type Rendition } from '../../src/catalog/parse.ts'
import { titleOf } from '../../src/catalog/photos.ts'
import { readLight } from './light.ts'
import { privateDataIn } from './private-data.ts'
import { prepareRenditions, type PreparedFile } from './renditions.ts'

/** What the owner supplies. Everything except the description belongs to the whole Night. */
export type Details = Pick<Night, 'date' | 'venue' | 'city' | 'artist' | 'event'> & Pick<Photo, 'description'>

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

  const existingNight = catalog.nights.find((night) =>
    known ? night.id === known.nightId : night.date === details.date && night.venue === details.venue,
  )
  const named = { ...details, artist: details.artist ?? known?.artist ?? existingNight?.artist }
  const id = known?.id ?? newPhotoId(catalog, named.date, titleOf(named, { ...existingNight, ...details }))
  const shared = catalog.photos.some((photo) => photo.nightId === existingNight?.id && photo.id !== id)
  const night =
    existingNight && shared ? unchanged(existingNight, details) : nightFrom(details, existingNight, id)
  const ownArtist = named.artist === night.artist ? undefined : named.artist

  const [prepared, light, takenAt] = await Promise.all([
    prepare(original),
    readLight(original),
    readTakenAt(original),
  ])

  const files = new Map<string, Buffer>()
  const stage = (label: string | number, { bytes, extension, width, height }: PreparedFile): Rendition => {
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
    ...(ownArtist && { artist: ownArtist }),
    description: details.description,
    width: prepared.width,
    height: prepared.height,
    renditions: {
      avif: prepared.avif.map((file) => stage(file.width, file)),
      jpeg: stage(prepared.jpeg.width, prepared.jpeg),
      preview: stage('preview', prepared.preview),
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

/** A Night with this Photo alone in it takes the details given, and keeps the ones left out. */
function nightFrom(details: Details, existing: Night | undefined, photoId: string): Night {
  const { date, venue, city } = details
  const event = details.event ?? existing?.event
  const artist = details.artist ?? existing?.artist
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

/** Adding one Photo must not rewrite what the others in its Night say. */
function unchanged(night: Night, details: Details): Night {
  for (const field of ['date', 'venue', 'city', 'event'] as const) {
    const given = details[field]
    if (given && given !== night[field]) {
      throw new Error(`${night.id} has other Photos, and its ${field} is "${night[field] ?? ''}", not "${given}"`)
    }
  }
  return night
}

function newPhotoId(catalog: Catalog, date: string, title: string): string {
  const base = `${slug(title)}-${date}`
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
