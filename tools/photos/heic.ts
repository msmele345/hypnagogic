import { sips } from './sips.ts'

/** How a file names itself as HEIC, whatever its name ends in. AVIF uses the same layout with other names. */
const HEIC_BRAND = /^(heic|heix|heim|heis|hevc|hevx)$/

/** Sharp can't open HEIC, so a HEIC Original becomes a PNG, which loses nothing. Any other is returned as it is. */
export const asReadablePicture = async (original: Buffer): Promise<Buffer> =>
  isHeic(original) ? sips(original, 'png') : original

function isHeic(bytes: Buffer): boolean {
  if (bytes.toString('latin1', 4, 8) !== 'ftyp') return false
  const names = bytes.toString('latin1', 8, Math.min(bytes.readUInt32BE(0), 256))
  return names.match(/.{4}/gs)?.some((name) => HEIC_BRAND.test(name)) ?? false
}
