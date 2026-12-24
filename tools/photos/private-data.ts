import sharp from 'sharp'

/**
 * Names everything in a picture that could hold a place or a device. A Rendition needs only its
 * pixels and color profile, so anything else counts, whatever is inside it.
 */
export async function privateDataIn(bytes: Buffer): Promise<string[]> {
  const { format, exif, xmp, iptc } = await sharp(bytes).metadata()
  const known = Object.entries({ Exif: exif, XMP: xmp, IPTC: iptc }).flatMap(([name, block]) => (block ? [name] : []))
  const unexpected = format === 'jpeg' ? unexpectedInJpeg(bytes) : unexpectedInAvif(bytes)
  return [...known, ...unexpected]
}

const JPEG_START = 0xd8
const JPEG_END = 0xd9
const JPEG_SCAN = 0xda
const JPEG_COLOR_PROFILE = 0xe2

/** Walks a JPEG segment by segment. Only the header, color profile and picture data may be there. */
function unexpectedInJpeg(bytes: Buffer): string[] {
  const found: string[] = []
  let at = 2
  while (at + 4 <= bytes.length) {
    const marker = bytes[at + 1]!
    if (bytes[at] !== 0xff || marker === JPEG_START) return [...found, 'unreadable']
    if (marker === JPEG_END) break

    const end = at + 2 + bytes.readUInt16BE(at + 2)
    const isAppData = marker >= 0xe1 && marker <= 0xef
    const isProfile =
      marker === JPEG_COLOR_PROFILE && bytes.toString('latin1', at + 4, at + 15) === 'ICC_PROFILE'
    if ((isAppData && !isProfile) || marker === 0xfe) found.push(`JPEG segment ${marker.toString(16)}`)
    at = marker === JPEG_SCAN ? endOfScan(bytes, end) : end
  }
  if (bytes[at + 1] !== JPEG_END || at + 2 !== bytes.length) found.push('extra bytes after the picture')
  return found
}

/** Picture data runs to the next marker that isn't an escaped 0xff or a restart. */
function endOfScan(bytes: Buffer, from: number): number {
  let at = from
  while (at + 1 < bytes.length) {
    const next = bytes[at + 1]!
    if (bytes[at] === 0xff && next !== 0 && !(next >= 0xd0 && next <= 0xd7)) return at
    at++
  }
  return bytes.length
}

const AVIF_BOXES = ['ftyp', 'meta', 'mdat', 'free']

/** Walks the outer boxes of an AVIF. Sharp has already looked for Exif and XMP inside `meta`. */
function unexpectedInAvif(bytes: Buffer): string[] {
  const found: string[] = []
  for (let at = 0; at < bytes.length; ) {
    const size = at + 8 <= bytes.length ? bytes.readUInt32BE(at) : 0
    if (size < 8 || at + size > bytes.length) return [...found, 'unreadable']
    const type = bytes.toString('latin1', at + 4, at + 8)
    if (!AVIF_BOXES.includes(type)) found.push(`AVIF box ${type}`)
    at += size
  }
  return found
}
