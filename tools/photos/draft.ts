import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { nightSchema, photoSchema } from '../../src/catalog/parse.ts'

/** Unpublished work. It stays on the owner's Mac, and git ignores it. */
export const IMPORT_FOLDER = fileURLToPath(new URL('../../.photos', import.meta.url))

/**
 * Imported Photos and proposed Nights that aren't published yet: a Catalog with gaps for the owner
 * to fill. A Photo has no `id` until it is published, and may join a Night that is in the Catalog.
 */
const draftSchema = z.strictObject({
  nights: z.array(
    nightSchema
      .omit({ coverId: true })
      .partial()
      .required({ id: true })
      /** The Cover, by its Original's hash. Without one, it is the first Photo taken. */
      .extend({ coverHash: photoSchema.shape.originalHash.optional() }),
  ),
  photos: z.array(photoSchema.omit({ id: true }).partial({ description: true })),
})

export type Draft = z.infer<typeof draftSchema>

const fileIn = (folder: string) => join(folder, 'draft.json')

export async function readDraft(folder: string): Promise<Draft> {
  const text = await readFile(fileIn(folder), 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined
    throw error
  })
  if (text === undefined) return { nights: [], photos: [] }
  return checked(JSON.parse(text))
}

/** Replaces the whole file in one step, so stopping halfway leaves the old Draft and not half a new one. */
export async function writeDraft(folder: string, draft: Draft): Promise<void> {
  const unfinished = `${fileIn(folder)}.unfinished`
  await mkdir(folder, { recursive: true })
  await writeFile(unfinished, `${JSON.stringify(checked(draft), null, 2)}\n`)
  await rename(unfinished, fileIn(folder))
}

/** Also puts every field in the same order, so saving the same Draft twice gives the same file. */
function checked(input: unknown): Draft {
  const result = draftSchema.safeParse(input)
  if (!result.success) throw new Error(`The Draft is not valid:\n${z.prettifyError(result.error)}`)
  return result.data
}
