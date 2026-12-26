import sharp from 'sharp'
import { expect, test } from 'vitest'
import { phoneOriginal, plain, strongestP3Red } from './originals.fixture.ts'
import { prepareRenditions } from './renditions.ts'

const sizes = (list: { width: number; height: number }[]) => list.map(({ width, height }) => [width, height])

// Encoding a full-size picture takes about 5 seconds on GitHub's machines, the usual limit for a test.
test('makes every size in the spec from a large Original', async () => {
  const { width, height, avif, jpeg, preview } = await prepareRenditions(await phoneOriginal(4032, 3024))
  expect([width, height]).toEqual([4032, 3024])
  expect(sizes(avif)).toEqual([[768, 576], [1600, 1200], [2880, 2160]])
  expect(sizes([jpeg, preview])).toEqual([[1600, 1200], [1200, 630]])
}, 30_000)

test('stops at the size of a smaller Original', async () => {
  const { avif, jpeg, preview } = await prepareRenditions(await phoneOriginal(1000, 500))
  expect(sizes(avif)).toEqual([[768, 384], [1000, 500]])
  expect(sizes([jpeg, preview])).toEqual([[1000, 500], [952, 500]])
})

test('records the size and type that each file really has', async () => {
  const { avif, jpeg, preview } = await prepareRenditions(await phoneOriginal(900, 600))
  for (const rendition of [...avif, jpeg, preview]) {
    const actual = await sharp(rendition.bytes).metadata()
    expect(actual).toMatchObject({ width: rendition.width, height: rendition.height })
    expect(actual.format).toBe(rendition.extension === 'avif' ? 'heif' : 'jpeg')
  }
})

test('turns a sideways Original upright', async () => {
  const sideways = await plain(800, 600).withMetadata({ orientation: 6 }).jpeg().toBuffer()
  const { width, height, avif } = await prepareRenditions(sideways)
  expect([width, height]).toEqual([600, 800])
  expect(sizes(avif)).toEqual([[600, 800]])
})

test('keeps Display P3 color that standard web color cannot hold', async () => {
  const { avif, jpeg, preview } = await prepareRenditions(await strongestP3Red(900, 600))
  for (const { bytes } of [...avif, jpeg, preview]) {
    const stored = await sharp(bytes, { ignoreIcc: true }).raw().toBuffer()
    // Squeezed into standard web color, this red would be stored as 234, 51, 35.
    expect(stored[0]).toBeGreaterThan(250)
    expect(stored[1]).toBeLessThan(6)
    // sP3C is how the profile names Display P3.
    expect((await sharp(bytes).metadata()).icc?.toString('latin1').replaceAll('\0', '')).toContain('sP3C')
  }
})

test('an Original with GPS and device data gives Renditions with neither', async () => {
  const original = await phoneOriginal(900, 600)
  expect((await sharp(original).metadata()).exif?.toString('latin1')).toContain('iPhone')

  const { avif, jpeg, preview } = await prepareRenditions(original)
  for (const { bytes } of [...avif, jpeg, preview]) {
    const { exif, xmp, iptc } = await sharp(bytes).metadata()
    expect({ exif, xmp, iptc }).toEqual({ exif: undefined, xmp: undefined, iptc: undefined })
    expect(bytes.toString('latin1')).not.toMatch(/iPhone|Apple/)
  }
})
