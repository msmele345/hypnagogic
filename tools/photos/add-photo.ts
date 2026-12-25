import { parseCatalog, type Catalog, type Night, type Photo } from '../../src/catalog/parse.ts'
import { titleOf } from '../../src/catalog/photos.ts'
import type { Originals } from './import-batch.ts'
import { preparePhoto, sha256, stopIfPrivate } from './prepare-photo.ts'
import { prepareRenditions } from './renditions.ts'

/** What the owner supplies. Everything except the description belongs to the whole Night. */
export type Details = Pick<Night, 'date' | 'venue' | 'city' | 'artist' | 'event'> & Pick<Photo, 'description'>

export type Storage = Pick<Originals, 'readOriginal'> & {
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
  const originalHash = sha256(original)
  const known = catalog.photos.find((photo) => photo.originalHash === originalHash)

  const existingNight = catalog.nights.find((night) =>
    known ? night.id === known.nightId : night.date === details.date && night.venue === details.venue,
  )
  const named = { ...details, artist: details.artist ?? known?.artist ?? existingNight?.artist }
  const id = known?.id ?? newPhotoId(catalog, named.date, titleOf(named, { ...existingNight, ...details }))
  const shared = catalog.photos.some((photo) => photo.nightId === existingNight?.id && photo.id !== id)
  if (existingNight && shared) stopIfNightDiffers(existingNight, details)
  const night =
    existingNight && shared
      ? existingNight
      : nightFrom(details, existingNight ?? { id: newNightId(catalog, details.date, details.venue), coverId: id })
  const ownArtist = named.artist === night.artist ? undefined : named.artist

  const { facts, files } = await preparePhoto(original, id, prepare)
  const photo: Photo = {
    id,
    nightId: night.id,
    originalName,
    originalHash,
    ...(ownArtist && { artist: ownArtist }),
    description: details.description,
    ...facts,
    light: { ...facts.light, ...(known?.light.borrowFrom && { borrowFrom: known.light.borrowFrom }) },
  }

  const updated = parseCatalog({
    nights: replaceOrAppend(catalog.nights, night),
    photos: replaceOrAppend(catalog.photos, photo),
  })

  // Check every file before the first one becomes public.
  await stopIfPrivate(files)
  for (const [file, bytes] of files) await storage.publishRendition(file, bytes)
  return updated
}

/** A Night with this Photo alone in it takes the details given, and keeps the ones left out. */
function nightFrom(details: Details, existing: Pick<Night, 'id' | 'coverId'> & Partial<Night>): Night {
  const { date, venue, city } = details
  const event = details.event ?? existing.event
  const artist = details.artist ?? existing.artist
  return {
    id: existing.id,
    date,
    venue,
    city,
    ...(event && { event }),
    ...(artist && { artist }),
    coverId: existing.coverId,
  }
}

/** Adding a Photo must not rewrite what the others in its Night say. */
export function stopIfNightDiffers(night: Night, details: Partial<Night>): void {
  for (const field of ['date', 'venue', 'city', 'event'] as const) {
    const given = details[field]
    if (given && given !== night[field]) {
      throw new Error(`${night.id} has other Photos, and its ${field} is "${night[field] ?? ''}", not "${given}"`)
    }
  }
}

export const newPhotoId = ({ photos }: Catalog, date: string, title: string) =>
  unusedId(`${slug(title)}-${date}`, photos)

export const newNightId = ({ nights }: Catalog, date: string, venue: string) =>
  unusedId(`${date}-${slug(venue)}`, nights)

/** The first of `base`, `base-2`, `base-3` and so on that nothing has. */
export function unusedId(base: string, existing: { id: string }[]): string {
  const taken = new Set(existing.map(({ id }) => id))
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
