import { z } from 'zod'

const text = z.string().trim().min(1)
/** Part of a permanent link, so only characters that never need escaping. */
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens')
const fraction = z.number().min(0).max(1)

/** Red, green and blue from 0 to 1, in Display P3. */
const color = z.tuple([fraction, fraction, fraction])

const rendition = z.strictObject({
  /** File name in the Rendition container. It carries a content hash, so it can be cached for good. */
  file: z.string().regex(/^[a-z0-9-]+\.[0-9a-f]{16}\.(avif|jpg)$/, 'Not a Rendition file name'),
  width: z.int().positive(),
  height: z.int().positive(),
})

const light = z.strictObject({
  colors: z.tuple([color, color, color]),
  /** Center of the brightest lamps, as fractions of the Photo from its top left. */
  lamp: z.strictObject({ x: fraction, y: fraction }),
  grey: z.boolean(),
  /** The Photo a Grey photo takes its color from. */
  borrowFrom: slug.optional(),
})

export const nightSchema = z.strictObject({
  id: slug,
  date: z.iso.date(),
  venue: text,
  city: text,
  event: text.optional(),
  artist: text.optional(),
  coverId: slug,
})

export const photoSchema = z.strictObject({
  id: slug,
  nightId: slug,
  /** Exactly as the Original is named, spaces and all. */
  originalName: z.string().min(1),
  originalHash: z.string().regex(/^[0-9a-f]{64}$/, 'Not a SHA-256 hash'),
  /** Local time at the Venue. */
  takenAt: z.iso
    .datetime({ local: true, precision: 0 })
    .refine((value) => !value.endsWith('Z'), 'Store local time without a time zone')
    .optional(),
  artist: text.optional(),
  description: text,
  width: z.int().positive(),
  height: z.int().positive(),
  renditions: z.strictObject({
    avif: z.array(rendition).min(1),
    jpeg: rendition,
    preview: rendition,
  }),
  light,
})

const catalog = z
  .strictObject({ nights: z.array(nightSchema).min(1), photos: z.array(photoSchema).min(1) })
  .check(({ value, issues }) => {
    const report = (path: (string | number)[], message: string) =>
      issues.push({ code: 'custom', input: value, path, message })

    for (const list of ['nights', 'photos'] as const) {
      const seen = new Set<string>()
      value[list].forEach(({ id }, index) => {
        if (seen.has(id)) report([list, index, 'id'], `"${id}" is used more than once`)
        seen.add(id)
      })
    }

    const photos = new Map(value.photos.map((entry) => [entry.id, entry]))
    const nightIds = new Set(value.nights.map((entry) => entry.id))
    value.nights.forEach(({ id, coverId }, index) => {
      if (photos.get(coverId)?.nightId !== id) {
        report(['nights', index, 'coverId'], `"${coverId}" is not a Photo of this Night`)
      }
    })
    value.photos.forEach(({ nightId, light: { grey, borrowFrom } }, index) => {
      if (!nightIds.has(nightId)) report(['photos', index, 'nightId'], `No Night has the id "${nightId}"`)
      if (borrowFrom && !photos.has(borrowFrom)) {
        report(['photos', index, 'light', 'borrowFrom'], `No Photo has the id "${borrowFrom}"`)
      }
      if (grey && borrowFrom && photos.get(borrowFrom)?.light.grey) {
        report(['photos', index, 'light', 'borrowFrom'], `"${borrowFrom}" is a Grey photo, with no color to lend`)
      }
    })
  })

export type Catalog = z.infer<typeof catalog>
export type Night = Catalog['nights'][number]
export type Photo = Catalog['photos'][number]
export type Rendition = z.infer<typeof rendition>
export type Light = Photo['light']

/** Checks a Catalog, and names every missing or malformed field if it is wrong. */
export function parseCatalog(input: unknown): Catalog {
  const result = catalog.safeParse(input)
  if (!result.success) throw new Error(`The Catalog is not valid:\n${z.prettifyError(result.error)}`)
  return result.data
}
