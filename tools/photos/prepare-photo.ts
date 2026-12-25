import { createHash } from 'node:crypto'
import exifr from 'exifr'
import { photoSchema, type Photo, type Rendition } from '../../src/catalog/parse.ts'
import { asReadablePicture } from './heic.ts'
import { readLight } from './light.ts'
import { privateDataIn } from './private-data.ts'
import { prepareRenditions, type PreparedFile } from './renditions.ts'

export type PreparedPhoto = {
  /** What the Catalog records about a Photo that only its Original can say. */
  facts: Pick<Photo, 'takenAt' | 'width' | 'height' | 'renditions' | 'light'>
  /** Every Rendition by file name. */
  files: Map<string, Buffer>
}

/** Makes an Original's Renditions, named to start with `prefix`, and reads its light and date taken. */
export async function preparePhoto(
  original: Buffer,
  prefix: string,
  prepare = prepareRenditions,
): Promise<PreparedPhoto> {
  const picture = await asReadablePicture(original)
  const [prepared, light, takenAt] = await Promise.all([
    prepare(picture),
    readLight(picture),
    // From the converted picture, because exifr refuses the longer headers some phones give HEIC.
    readTakenAt(picture),
  ])

  const files = new Map<string, Buffer>()
  const addFile = (label: string | number, { bytes, extension, width, height }: PreparedFile): Rendition => {
    const file = `${prefix}-${label}.${contentHash(bytes)}.${extension}`
    files.set(file, bytes)
    return { file, width, height }
  }

  return {
    facts: {
      ...(takenAt && { takenAt }),
      width: prepared.width,
      height: prepared.height,
      renditions: {
        avif: prepared.avif.map((file) => addFile(file.width, file)),
        jpeg: addFile(prepared.jpeg.width, prepared.jpeg),
        preview: addFile('preview', prepared.preview),
      },
      light,
    },
    files,
  }
}

/** Reads every Rendition again, and throws if one could still give away a place or a device. */
export async function stopIfPrivate(files: PreparedPhoto['files']): Promise<void> {
  for (const [file, bytes] of files) {
    const found = await privateDataIn(bytes)
    if (found.length > 0) throw new Error(`Stopped: ${file} still contains ${found.join(', ')} data`)
  }
}

/** Every Rendition of one Photo. */
export const renditionsOf = ({ renditions: { avif, jpeg, preview } }: Pick<Photo, 'renditions'>) => [...avif, jpeg, preview]

/** What a Rendition's file name says about its bytes. */
export const contentHash = (bytes: Buffer) => sha256(bytes).slice(0, 16)

export const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

/** Local time at the Venue, as the camera wrote it. A date that can't exist counts as none. */
async function readTakenAt(picture: Buffer): Promise<string | undefined> {
  const tags = await exifr.parse(picture, { pick: ['DateTimeOriginal'], reviveValues: false }).catch(() => undefined)
  const parts = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(tags?.DateTimeOriginal ?? '')
  if (!parts) return undefined
  const takenAt = `${parts[1]}-${parts[2]}-${parts[3]}T${parts[4]}`
  return photoSchema.shape.takenAt.safeParse(takenAt).success ? takenAt : undefined
}
