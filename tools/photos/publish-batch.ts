import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseCatalog, type Catalog, type Night, type Photo } from '../../src/catalog/parse.ts'
import { titleOf } from '../../src/catalog/photos.ts'
import { newNightId, newPhotoId, stopIfNightDiffers, type Storage } from './add-photo.ts'
import { readDraft, unpublishedIn, type Draft } from './draft.ts'
import { byTimeTaken } from './import-batch.ts'
import { contentHash, renditionsOf } from './prepare-photo.ts'

export type CatalogFile = {
  read(): Catalog
  write(catalog: Catalog): void
}

export type PublicRendition = { bytes: Buffer; contentType: string | null; cacheControl: string | null }

export type RenditionStorage = Pick<Storage, 'publishRendition'> & {
  /** Reads a Rendition the way a visitor's browser does: without signing in. */
  openRendition(file: string): Promise<PublicRendition>
}

const ONE_YEAR_IN_SECONDS = 365 * 24 * 60 * 60

/**
 * Uploads the Renditions of every Photo in the Draft, checks each one from outside, and only then
 * records the Photos in the Catalog. Returns the Photos it added.
 */
export async function publishBatch(
  catalogFile: CatalogFile,
  storage: RenditionStorage,
  folder: string,
  onProgress = (_done: number, _of: number, _originalName: string) => {},
): Promise<Photo[]> {
  const catalog = catalogFile.read()
  const draft = unpublishedIn(await readDraft(folder), catalog)
  if (draft.photos.length === 0) return []
  stopIfIncomplete(draft, catalog)
  const updated = parseCatalog(withDraft(catalog, draft))
  const added = updated.photos.slice(catalog.photos.length)

  for (const [index, photo] of added.entries()) {
    onProgress(index + 1, added.length, photo.originalName)
    for (const { file } of renditionsOf(photo)) {
      const bytes = await readRendition(join(folder, 'renditions'), file)
      await storage.publishRendition(file, bytes)
      stopIfWrong(file, bytes, await storage.openRendition(file))
    }
  }
  if (JSON.stringify(catalogFile.read()) !== JSON.stringify(catalog)) {
    throw new Error('The Catalog changed while this was publishing, so it was left alone. Run it again.')
  }
  catalogFile.write(updated)
  return added
}

/** Throws while a Photo lacks something every published Photo has, naming all of it at once. */
function stopIfIncomplete({ nights, photos }: Draft, catalog: Catalog): void {
  const gaps = photos.flatMap(({ originalName, nightId, description }) => {
    const night = [...catalog.nights, ...nights].find(({ id }) => id === nightId)
    const needed = { date: night?.date, Venue: night?.venue, city: night?.city, description }
    const missing = Object.entries(needed).flatMap(([name, value]) => (value ? [] : [name]))
    return missing.length > 0 ? [{ originalName, missing: missing.join(', ') }] : []
  })
  if (gaps.length === 0) return
  const width = Math.max(...gaps.map(({ originalName }) => originalName.length))
  const lines = gaps.map(({ originalName, missing }) => `  ${originalName.padEnd(width)}  ${missing}`)
  throw new Error(`Nothing was published. These Photos are missing details:\n${lines.join('\n')}`)
}

/**
 * Reads a Rendition the import made. Its name holds a hash of the bytes that were checked for location
 * and device data, so a file that still matches is safe to make public.
 */
async function readRendition(renditions: string, file: string): Promise<Buffer> {
  const stop = (what: string) => {
    throw new Error(`Stopped: ${join(renditions, file)} ${what}. Delete it if it is there, and run photos:import again.`)
  }
  const bytes = await readFile(join(renditions, file)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return stop('has gone')
    throw error
  })
  if (contentHash(bytes) !== file.split('.').at(-2)) stop('has changed since the import checked it')
  return bytes
}

/** Throws unless visitors get exactly this picture, as a picture, and may keep it for a year. */
function stopIfWrong(file: string, bytes: Buffer, seen: PublicRendition): void {
  const stop = (what: string) => {
    throw new Error(`Stopped before changing the Catalog: ${file} is public, but ${what}`)
  }
  if (!seen.bytes.equals(bytes)) stop('it is not the picture that was uploaded')
  if (!seen.contentType?.startsWith('image/')) stop(`it is served as ${seen.contentType}`)
  const maxAge = Number(/\bmax-age=(\d+)/.exec(seen.cacheControl ?? '')?.[1] ?? 0)
  if (maxAge < ONE_YEAR_IN_SECONDS) stop(`browsers may only keep it for "${seen.cacheControl}", not a year`)
}

/**
 * The Catalog with every Photo of a complete Draft in it. Nothing already there is changed, except that
 * a Night takes the Cover chosen for it.
 */
function withDraft(catalog: Catalog, { nights, photos }: Draft): Catalog {
  const next: Catalog = structuredClone(catalog)
  for (const [nightId, together] of Map.groupBy(photos, (photo) => photo.nightId)) {
    const proposed = nights.find(({ id }) => id === nightId)
    const existing = proposed
      ? next.nights.find(({ date, venue }) => date === proposed.date && venue === proposed.venue)
      : next.nights.find(({ id }) => id === nightId)
    if (existing && proposed) stopIfNightDiffers(existing, proposed)

    const { date, venue, city, event, artist } = existing ?? (proposed as Night)
    const id = existing?.id ?? newNightId(next, date, venue)
    const added = together.sort(byTimeTaken).map((photo) => {
      const photoArtist = photo.artist ?? proposed?.artist ?? artist
      const recorded: Photo = {
        ...photo,
        id: newPhotoId(next, date, titleOf({ artist: photoArtist }, { event, venue })),
        nightId: id,
        description: photo.description!,
        artist: photoArtist === artist ? undefined : photoArtist,
      }
      next.photos.push(recorded)
      return recorded
    })

    const cover = added.find(({ originalHash }) => originalHash === proposed?.coverHash)
    if (!existing) next.nights.push({ id, date, venue, city, event, artist, coverId: (cover ?? added[0]!).id })
    else if (cover) existing.coverId = cover.id
  }
  return next
}
