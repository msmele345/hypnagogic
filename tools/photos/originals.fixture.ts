import sharp from 'sharp'
import { sips } from './sips.ts'

/** Made-up coordinates and device, written the way a phone writes them. */
export const PHONE_EXIF = {
  IFD0: { Make: 'Apple', Model: 'iPhone 15 Pro' },
  IFD2: { DateTimeOriginal: '2024:08:29 23:09:37' },
  IFD3: {
    GPSLatitudeRef: 'N',
    GPSLatitude: '10/1 20/1 30/1',
    GPSLongitudeRef: 'E',
    GPSLongitude: '40/1 50/1 0/1',
  },
}

export const plain = (width: number, height: number, background = '#f00') =>
  sharp({ create: { width, height, channels: 3, background } })

/** An Original as a phone makes it: Display P3, with GPS and device data. */
export const phoneOriginal = (width: number, height: number, taken = PHONE_EXIF.IFD2.DateTimeOriginal) =>
  plain(width, height)
    .withIccProfile('p3')
    .withExif({ ...PHONE_EXIF, IFD2: { DateTimeOriginal: taken } })
    .jpeg()
    .toBuffer()

/**
 * Pure Display P3 red, which standard web color cannot hold. Sharp converts pixels when it adds a
 * profile, so the profile is copied into the untouched PNG by hand.
 */
export async function strongestP3Red(width: number, height: number): Promise<Buffer> {
  const pixels = await plain(width, height).png().toBuffer()
  const withProfile = await plain(8, 8).withIccProfile('p3').png().toBuffer()
  const endOfHeader = 33
  return Buffer.concat([
    pixels.subarray(0, endOfHeader),
    pngChunk(withProfile, 'iCCP'),
    pixels.subarray(endOfHeader),
  ])
}

function pngChunk(png: Buffer, type: string): Buffer {
  for (let at = 8; at < png.length; ) {
    const end = at + 12 + png.readUInt32BE(at)
    if (png.toString('latin1', at + 4, at + 8) === type) return png.subarray(at, end)
    at = end
  }
  throw new Error(`No ${type} chunk`)
}

/** The same picture as an iPhone stores it. Only macOS can write one. */
export const asHeic = (picture: Buffer) => sips(picture, 'heic')

/**
 * The same HEIC naming more formats it is compatible with, as newer iPhones do. That makes its first
 * box longer, so the places its `iloc` box points to all move along.
 */
export function withMoreBrands(heic: Buffer): Buffer {
  const brands = Buffer.from('MiHAheixMiHEtmap', 'latin1')
  const endOfBrands = heic.readUInt32BE(0)
  const longer = Buffer.concat([heic.subarray(0, endOfBrands), brands, heic.subarray(endOfBrands)])
  longer.writeUInt32BE(endOfBrands + brands.length, 0)

  const iloc = longer.indexOf('iloc') + 4
  const [items, itemSize, toOffset] = [longer.readUInt16BE(iloc + 6), 14, 6]
  for (let item = 0; item < items; item++) {
    const at = iloc + 8 + item * itemSize + toOffset
    longer.writeUInt32BE(longer.readUInt32BE(at) + brands.length, at)
  }
  return longer
}
