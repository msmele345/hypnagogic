import sharp from 'sharp'
import type { Light } from '../../src/catalog/parse.ts'

type Triple = [number, number, number]

/** Big enough that a thin laser keeps its color instead of averaging into the dark around it. */
const SAMPLE_WIDTH = 320
/** Side of one bucket of similar colors, in OKLab. */
const BUCKET = 0.06
/** Two main colors closer than this in OKLab look like the same light. */
const DISTINCT = 0.35
/** OKLab chroma below this looks grey on a dark page. */
const COLORFUL = 0.04
/** A Photo is Grey when less than this share of its light has color. */
const GREY_SHARE = 0.3
/** The bottom quarter is the crowd, where the bright spots are phones. */
const LAMP_AREA = 0.75
/** How far a lamp's glow reaches, as a share of the Photo's width. */
const LAMP_REACH = 0.05

/** Works out what a Photo gives to the page: its three main colors, its brightest lamps, and whether it is Grey. */
export async function readLight(original: Buffer): Promise<Light> {
  const { data, info } = await sharp(original)
    .autoOrient()
    .resize({ width: SAMPLE_WIDTH })
    .pipelineColourspace('rgb16')
    .withIccProfile('p3')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const pixels: Pixel[] = []
  for (let at = 0; at < data.length; at += info.channels) {
    const p3: Triple = [data[at]! / 255, data[at + 1]! / 255, data[at + 2]! / 255]
    const lab = toOklab(p3)
    pixels.push({ p3, lab, chroma: Math.hypot(lab[1], lab[2]) })
  }

  return {
    colors: mainColors(pixels),
    lamp: brightestLamp(pixels, info.width),
    grey: isGrey(pixels),
  }
}

type Pixel = { p3: Triple; lab: Triple; chroma: number }

function isGrey(pixels: Pixel[]): boolean {
  let all = 0
  let colored = 0
  for (const { lab, chroma } of pixels) {
    const light = lab[0] ** 2
    all += light
    if (chroma > COLORFUL) colored += light
  }
  return colored < all * GREY_SHARE
}

/** Groups similar pixels, then takes the group giving the most light, and twice more the most that looks different. */
function mainColors(pixels: Pixel[]): [Triple, Triple, Triple] {
  const buckets = new Map<string, { weight: number; p3: Triple; lab: Triple }>()
  for (const { p3, lab, chroma } of pixels) {
    // Light counts, colored light counts more. The dark room counts for almost nothing.
    const weight = lab[0] ** 3 * (0.02 + chroma)
    const key = lab.map((value) => Math.round(value / BUCKET)).join()
    const bucket = buckets.get(key) ?? { weight: 0, p3: [0, 0, 0], lab: [0, 0, 0] }
    bucket.weight += weight
    for (const i of [0, 1, 2] as const) {
      bucket.p3[i] += p3[i] * weight
      bucket.lab[i] += lab[i] * weight
    }
    buckets.set(key, bucket)
  }

  const groups = [...buckets.values()]
    .filter(({ weight }) => weight > 0)
    .map(({ weight, p3, lab }) => ({
      weight,
      p3: p3.map((sum) => sum / weight) as Triple,
      lab: lab.map((sum) => sum / weight) as Triple,
    }))
  if (groups.length === 0) return [[0, 0, 0], [0, 0, 0], [0, 0, 0]]

  const chosen: typeof groups = []
  while (chosen.length < 3) {
    const score = (group: (typeof groups)[number]) => {
      const nearest = Math.min(DISTINCT, ...chosen.map(({ lab }) => distance(lab, group.lab)))
      return group.weight * (nearest / DISTINCT) ** 2
    }
    chosen.push(groups.reduce((best, group) => (score(group) > score(best) ? group : best)))
  }
  return chosen.map(({ p3 }) => p3.map(round) as Triple) as [Triple, Triple, Triple]
}

/** Finds the brightest spot in the upper part of the Photo, then centers on the light around it. */
function brightestLamp(pixels: Pixel[], width: number): Light['lamp'] {
  const height = pixels.length / width
  const reach = Math.round(width * LAMP_REACH)
  const rows = Math.max(1, Math.floor(height * LAMP_AREA))
  const glow = (x: number, y: number) => pixels[y * width + x]!.lab[0] ** 6

  let best = { x: width / 2, y: height / 2, light: -1 }
  for (let y = 0; y < rows; y += 2) {
    for (let x = 0; x < width; x += 2) {
      let light = 0
      let sumX = 0
      let sumY = 0
      for (let j = Math.max(0, y - reach); j <= Math.min(rows - 1, y + reach); j += 2) {
        for (let i = Math.max(0, x - reach); i <= Math.min(width - 1, x + reach); i += 2) {
          const here = glow(i, j)
          light += here
          sumX += here * (i + 0.5)
          sumY += here * (j + 0.5)
        }
      }
      if (light > best.light) best = { x: light ? sumX / light : x, y: light ? sumY / light : y, light }
    }
  }
  return { x: round(best.x / width), y: round(best.y / height) }
}

const round = (value: number) => Math.round(value * 1000) / 1000
const distance = (a: Triple, b: Triple) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** OKLab measures color the way eyes do. Input is Display P3 from 0 to 1. */
function toOklab(p3: Triple): Triple {
  const [r, g, b] = p3.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Triple
  // Display P3 to XYZ (D65), then XYZ to the cone responses OKLab is built on.
  const x = 0.4865709 * r + 0.2656677 * g + 0.1982173 * b
  const y = 0.2289746 * r + 0.6917385 * g + 0.0792869 * b
  const z = 0.0451134 * g + 1.0439444 * b
  const l = Math.cbrt(0.8189330101 * x + 0.3618667424 * y - 0.1288597137 * z)
  const m = Math.cbrt(0.0329845436 * x + 0.9293118715 * y + 0.0361456387 * z)
  const s = Math.cbrt(0.0482003018 * x + 0.2643662691 * y + 0.633851707 * z)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
