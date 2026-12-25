import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Catalog, Light, Photo } from '../../src/catalog/parse.ts'
import { nightDateOf } from '../../src/catalog/photos.ts'
import { readDraft, writeDraft, type Draft } from './draft.ts'
import { preparePhoto, sha256, stopIfPrivate, type PreparedPhoto } from './prepare-photo.ts'
import { prepareRenditions } from './renditions.ts'

/** The private container. There is no way to change it from here. */
export type Originals = {
  listOriginals(): Promise<string[]>
  readOriginal(name: string): Promise<Buffer>
}

export type ImportReport = {
  /** Every Night with unpublished Photos, oldest first and undated last. */
  nights: ProposedNight[]
  /** The Originals this run imported, by name. The others in `nights` were waiting already. */
  added: string[]
  /** Every Original left out on purpose. */
  skipped: Explained[]
  /** Every Original that couldn't be read. The next run tries them again. */
  damaged: Explained[]
}

type ProposedNight = {
  date?: string
  /** The Venue, when this Night is already in the Catalog. */
  joins?: string
  photos: ProposedPhoto[]
}

type ProposedPhoto = Pick<Photo, 'originalName' | 'takenAt'> & Pick<Light, 'grey'>

type Explained = { originalName: string; reason: string }

const VIDEO = /\.(mov|mp4|m4v|avi|mkv|webm|3gp|mts)$/i

/**
 * Proposes a Night for every Original the Catalog doesn't know, and makes its Renditions. All of it
 * stays in `folder`, saved after each Photo, so a run that was cut short continues from there.
 */
export async function importBatch(
  catalog: Catalog,
  originals: Originals,
  folder: string,
  { prepare = prepareRenditions, onProgress = (_done: number, _of: number, _originalName: string) => {} } = {},
): Promise<ImportReport> {
  let draft = await readDraft(folder)
  const renditions = join(folder, 'renditions')
  await mkdir(renditions, { recursive: true })

  const waiting: Draft['photos'] = []
  const added: string[] = []
  const skipped: Explained[] = []
  const damaged: Explained[] = []

  const names = await originals.listOriginals()
  for (const [index, originalName] of names.sort(byName).entries()) {
    onProgress(index + 1, names.length, originalName)
    const skip = (reason: string) => skipped.push({ originalName, reason })
    if (VIDEO.test(originalName)) {
      skip('a video')
      continue
    }

    const original = await originals.readOriginal(originalName)
    const originalHash = sha256(original)
    const isThisFile = (photo: Pick<Photo, 'originalHash'>) => photo.originalHash === originalHash
    const published = catalog.photos.find(isThisFile)
    const drafted = draft.photos.find(isThisFile)
    const known = published ?? drafted
    if (known && known.originalName !== originalName) {
      skip(`the same file as ${known.originalName}`)
      continue
    }
    if (published) {
      skip('already in the Catalog')
      continue
    }
    if (drafted) {
      waiting.push(drafted)
      continue
    }

    let prepared: PreparedPhoto
    try {
      prepared = await preparePhoto(original, originalHash.slice(0, 16), prepare)
    } catch (error) {
      damaged.push({ originalName, reason: error instanceof Error ? error.message : String(error) })
      continue
    }
    const { facts, files } = prepared
    await stopIfPrivate(files)
    for (const [file, bytes] of files) await writeFile(join(renditions, file), bytes)
    draft = withPhoto(draft, catalog, { originalName, originalHash, ...facts })
    await writeDraft(folder, draft)
    waiting.push(draft.photos.at(-1)!)
    added.push(originalName)
  }
  return { nights: nightsOf(waiting, draft, catalog), added, skipped, damaged }
}

/** A Photo joins the Night of its date. One without a date gets a Night of its own until the owner supplies it. */
function withPhoto(draft: Draft, catalog: Catalog, photo: Omit<Draft['photos'][number], 'nightId'>): Draft {
  const date = photo.takenAt && nightDateOf(photo.takenAt)
  const known = date && [...draft.nights, ...catalog.nights].find((night) => night.date === date)
  const night = known || { id: date ?? `undated-${photo.originalHash.slice(0, 16)}`, ...(date && { date }) }
  return {
    nights: known ? draft.nights : [...draft.nights, night],
    photos: [...draft.photos, { ...photo, nightId: night.id }],
  }
}

function nightsOf(photos: Draft['photos'], draft: Draft, catalog: Catalog): ProposedNight[] {
  return [...Map.groupBy(photos, ({ nightId }) => nightId)]
    .map(([nightId, together]) => {
      const published = catalog.nights.find(({ id }) => id === nightId)
      const date = published?.date ?? draft.nights.find(({ id }) => id === nightId)?.date
      return {
        ...(date && { date }),
        ...(published && { joins: published.venue }),
        photos: together.sort(byTimeTaken).map(proposed),
      }
    })
    .sort((a, b) => (a.date ?? UNDATED_LAST).localeCompare(b.date ?? UNDATED_LAST))
}

const proposed = ({ originalName, takenAt, light }: Draft['photos'][number]): ProposedPhoto => ({
  originalName,
  ...(takenAt && { takenAt }),
  grey: light.grey,
})

const UNDATED_LAST = '9999'

const byTimeTaken = (a: Pick<Photo, 'takenAt'>, b: Pick<Photo, 'takenAt'>) =>
  (a.takenAt ?? '').localeCompare(b.takenAt ?? '')

/** IMG_9 before IMG_10, so the same file is always the one that counts as the duplicate. */
const byName = new Intl.Collator('en', { numeric: true }).compare
