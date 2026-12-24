import sharp, { type Sharp } from 'sharp'

/** Spec: "Renditions" under Catalog. */
const AVIF_WIDTHS = [768, 1600, 2880]
const JPEG_WIDTH = 1600
const PREVIEW = { width: 1200, height: 630 }

/** 4:4:4 keeps full color detail, so thin saturated lasers don't smear. */
const AVIF = { quality: 72, effort: 5, chromaSubsampling: '4:4:4' }
const JPEG = { quality: 88, mozjpeg: true, chromaSubsampling: '4:4:4' }

export type PreparedFile = { bytes: Buffer; extension: 'avif' | 'jpg'; width: number; height: number }

export type PreparedRenditions = {
  /** Size of the upright Original. */
  width: number
  height: number
  avif: PreparedFile[]
  jpeg: PreparedFile
  preview: PreparedFile
}

/** Remakes an Original from its pixels at every published size, none larger than the Original. */
export async function prepareRenditions(original: Buffer): Promise<PreparedRenditions> {
  const { autoOrient } = await sharp(original).metadata()
  const { width, height } = autoOrient
  const upright = () => sharp(original).autoOrient()
  const upTo = (limit: number) => Math.min(limit, width)

  const avifWidths = [...new Set(AVIF_WIDTHS.map(upTo))]
  const previewScale = Math.min(1, width / PREVIEW.width, height / PREVIEW.height)

  const [avif, jpeg, preview] = await Promise.all([
    Promise.all(avifWidths.map((size) => encode(upright().resize(size), 'avif'))),
    encode(upright().resize(upTo(JPEG_WIDTH)), 'jpg'),
    encode(
      upright().resize({
        width: Math.round(PREVIEW.width * previewScale),
        height: Math.round(PREVIEW.height * previewScale),
        fit: 'cover',
      }),
      'jpg',
    ),
  ])
  return { width, height, avif, jpeg, preview }
}

async function encode(picture: Sharp, extension: PreparedFile['extension']): Promise<PreparedFile> {
  // Sharp works in standard web color by default, which clips Display P3. Its 16-bit pipeline doesn't.
  const p3 = picture.pipelineColourspace('rgb16').withIccProfile('p3')
  const encoded = extension === 'avif' ? p3.avif(AVIF) : p3.jpeg(JPEG)
  const { data, info } = await encoded.toBuffer({ resolveWithObject: true })
  return { bytes: data, extension, width: info.width, height: info.height }
}
