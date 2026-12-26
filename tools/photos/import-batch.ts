import { access, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Catalog, Light, Photo } from '../../src/catalog/parse.ts'
import { nightDateOf } from '../../src/catalog/photos.ts'
import { unusedId } from './add-photo.ts'
import { readDraft, unpublishedIn, writeDraft, type Draft } from './draft.ts'
import { preparePhoto, renditionsOf, sha256, stopIfPrivate, type PreparedPhoto } from './prepare-photo.ts'
import { prepareRenditions } from './renditions.ts'

/** The private container. There is no way to change it from here. */
export type Originals = {
  listOriginals(): Promise<string[]>
  readOriginal(name: string): Promise<Buffer>
}

/** Every Original is named once: in `nights`, `skipped` or `damaged`. */
export type ImportReport = {
  /** Every Night with unpublished Photos, oldest first and undated last. */
  nights: ProposedNight[]
  /** The Originals this run imported, by name. The others in `nights` were waiting already. */
  added: string[]
  /** Every Original left out on purpose. */
  skipped: LeftOut[]
  /** Every Original that couldn't be read. The next run tries them again. */
  damaged: LeftOut[]
  /** Photos in the Draft whose Original has gone. They are kept, in case it comes back. */
  missing: string[]
}

type ProposedNight = {
  date?: string
  /** The Venue, when this Night is already in the Catalog. */
  joins?: string
  photos: ProposedPhoto[]
}

type ProposedPhoto = Pick<Photo, 'originalName' | 'takenAt'> & Pick<Light, 'grey'>

type LeftOut = { originalName: string; reason: string }

const VIDEO = /\.(mov|mp4|m4v|avi|mkv|webm|3gp|3g2|mts|mpe?g|wmv)$/i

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
  const save = (next: Draft) => {
    draft = next
    return writeDraft(folder, draft)
  }
  const renditions = join(folder, 'renditions')
  await mkdir(renditions, { recursive: true })

  // Their Night was only in a Catalog that has since been discarded.
  const stranded = draft.photos.filter(({ nightId }) => ![...catalog.nights, ...draft.nights].some(({ id }) => id === nightId))
  for (const photo of stranded) {
    await save(withNew({ ...draft, photos: draft.photos.filter((other) => other !== photo) }, catalog, photo))
  }

  const added: string[] = []
  const skipped: LeftOut[] = []
  const damaged: LeftOut[] = []

  const names = await originals.listOriginals()
  const seen = new Set<string>()
  for (const [index, originalName] of names.sort(byName).entries()) {
    onProgress(index + 1, names.length, originalName)
    const skip = (reason: string) => skipped.push({ originalName, reason })
    if (VIDEO.test(originalName)) {
      skip('a video')
      continue
    }

    const original = await originals.readOriginal(originalName)
    const originalHash = sha256(original)
    seen.add(originalHash)
    const isThisFile = (photo: Pick<Photo, 'originalHash'>) => photo.originalHash === originalHash
    const published = catalog.photos.find(isThisFile)
    const drafted = draft.photos.find(isThisFile)
    const recordedAs = (published ?? drafted)?.originalName
    // When the name on record has gone, this is that Original renamed, and not a copy of it.
    if (recordedAs && recordedAs !== originalName && names.includes(recordedAs)) {
      skip(`the same file as ${recordedAs}`)
      continue
    }
    if (published) {
      skip('already in the Catalog')
      continue
    }

    const waiting = drafted && { ...drafted, originalName }
    if (waiting && (await hasRenditions(waiting, renditions))) {
      if (recordedAs !== originalName) await save(withChanged(draft, waiting))
      continue
    }

    let prepared: PreparedPhoto
    try {
      prepared = await preparePhoto(original, originalHash.slice(0, 16), prepare)
    } catch (error) {
      if (isTroubleHere(error)) throw error
      damaged.push({ originalName, reason: error instanceof Error ? error.message : String(error) })
      continue
    }
    const { facts, files } = prepared
    await stopIfPrivate(files)
    for (const [file, bytes] of files) await writeFile(join(renditions, file), bytes)
    if (waiting) {
      await save(withChanged(draft, { ...waiting, renditions: facts.renditions }))
    } else {
      await save(withNew(draft, catalog, { originalName, originalHash, ...facts }))
      added.push(originalName)
    }
  }

  const unpublished = unpublishedIn(draft, catalog).photos
  const here = unpublished.filter(({ originalHash }) => seen.has(originalHash))
  const missing = unpublished.filter(({ originalHash }) => !seen.has(originalHash))
  return {
    nights: nightsOf(here, draft, catalog),
    added,
    skipped,
    damaged,
    missing: missing.map(({ originalName }) => originalName),
  }
}

type DraftPhoto = Draft['photos'][number]

const hasRenditions = async (photo: DraftPhoto, folder: string) => {
  const found = await Promise.allSettled(renditionsOf(photo).map(({ file }) => access(join(folder, file))))
  return found.every(({ status }) => status === 'fulfilled')
}

/** A full disk or a missing folder, not a bad Original. Node names the system call only for those. */
const isTroubleHere = (error: unknown) => error instanceof Error && 'syscall' in error

const withChanged = (draft: Draft, changed: DraftPhoto): Draft => ({
  ...draft,
  photos: draft.photos.map((photo) => (photo.originalHash === changed.originalHash ? changed : photo)),
})

/**
 * A Photo joins the Night of its date, unless all that Night's Photos are published and the Catalog has
 * since corrected its date. One without a date gets a Night of its own until the owner supplies it.
 */
function withNew(draft: Draft, catalog: Catalog, photo: Omit<DraftPhoto, 'nightId'>): Draft {
  const date = photo.takenAt && nightDateOf(photo.takenAt)
  const sameDate = date && [...catalog.nights, ...unpublishedIn(draft, catalog).nights].find((night) => night.date === date)
  const id = unusedId(date ?? `undated-${photo.originalHash.slice(0, 16)}`, draft.nights)
  const night = sameDate || { id, ...(date && { date }) }
  return {
    nights: sameDate ? draft.nights : [...draft.nights, night],
    photos: [...draft.photos, { ...photo, nightId: night.id }],
  }
}

function nightsOf(photos: DraftPhoto[], draft: Draft, catalog: Catalog): ProposedNight[] {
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

const proposed = ({ originalName, takenAt, light }: DraftPhoto): ProposedPhoto => ({
  originalName,
  ...(takenAt && { takenAt }),
  grey: light.grey,
})

const UNDATED_LAST = '9999'

export const byTimeTaken = (a: Pick<Photo, 'takenAt'>, b: Pick<Photo, 'takenAt'>) =>
  (a.takenAt ?? '').localeCompare(b.takenAt ?? '')

/** IMG_9 before IMG_10, so the same file is always the one that counts as the duplicate. */
const byName = new Intl.Collator('en', { numeric: true }).compare
