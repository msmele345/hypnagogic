import sharp from 'sharp'

/**
 * Names every block of metadata in a picture that could hold a place or a device. A Rendition needs
 * none of them, so any block at all counts, whatever is inside it.
 */
export async function privateDataIn(bytes: Buffer): Promise<string[]> {
  const { exif, xmp, iptc, tifftagPhotoshop, comments } = await sharp(bytes).metadata()
  const blocks = { Exif: exif, XMP: xmp, IPTC: iptc, Photoshop: tifftagPhotoshop, comments: comments?.length }
  return Object.entries(blocks).flatMap(([name, found]) => (found ? [name] : []))
}
