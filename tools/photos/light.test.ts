import sharp from 'sharp'
import { expect, test } from 'vitest'
import { readLight } from './light.ts'
import { plain } from './originals.fixture.ts'

type Block = { color: string; left: number; top: number; width: number; height: number }

/** A 400 × 300 picture: rectangles of light in a dark room. */
async function stage(blocks: Block[], room = '#050505') {
  const overlays = await Promise.all(
    blocks.map(async ({ color, left, top, width, height }) => ({
      input: await plain(width, height, color).png().toBuffer(),
      left,
      top,
    })),
  )
  return plain(400, 300, room).composite(overlays).png().toBuffer()
}

/** Which of red, green and blue leads each color, strongest first. */
const leads = (colors: number[][]) => colors.map((c) => 'rgb'[c.indexOf(Math.max(...c))])

test('finds the three colors that light the Photo, not the dark room', async () => {
  const { colors, grey } = await readLight(
    await stage([
      { color: '#ff1010', left: 0, top: 0, width: 200, height: 150 },
      { color: '#10ff10', left: 200, top: 0, width: 120, height: 150 },
      { color: '#1010ff', left: 320, top: 0, width: 80, height: 150 },
    ]),
  )
  expect(leads(colors).sort()).toEqual(['b', 'g', 'r'])
  expect(grey).toBe(false)
})

test('thin lasers still count as color', async () => {
  const beams = [40, 120, 200, 280, 360].map((left) => ({
    color: '#00ff40', left, top: 0, width: 3, height: 220,
  }))
  const { colors, grey } = await readLight(await stage(beams))
  expect(leads(colors)[0]).toBe('g')
  expect(grey).toBe(false)
})

test('gives three colors even when the Photo has one', async () => {
  const { colors } = await readLight(await stage([{ color: '#2030ff', left: 0, top: 0, width: 400, height: 200 }]))
  expect(colors).toHaveLength(3)
  for (const channel of colors.flat()) {
    expect(channel).toBeGreaterThanOrEqual(0)
    expect(channel).toBeLessThanOrEqual(1)
  }
})

test('a black and white Photo is a Grey photo', async () => {
  const { grey } = await readLight(await stage([{ color: '#e8e8e8', left: 100, top: 40, width: 150, height: 90 }]))
  expect(grey).toBe(true)
})

test('a small colored sign does not stop a Photo from being Grey', async () => {
  const { grey } = await readLight(
    await stage([
      { color: '#c8c8c8', left: 0, top: 0, width: 400, height: 180 },
      { color: '#ff0000', left: 10, top: 200, width: 12, height: 8 },
    ]),
  )
  expect(grey).toBe(true)
})

test('the lamp is where the brightest light is, not between two lamps', async () => {
  const { lamp } = await readLight(
    await stage([
      { color: '#ffffff', left: 290, top: 50, width: 20, height: 20 },
      { color: '#707070', left: 40, top: 60, width: 30, height: 30 },
    ]),
  )
  expect(lamp.x).toBeCloseTo(0.75, 1)
  expect(lamp.y).toBeCloseTo(0.2, 1)
})

test('reads a sideways Original the way it is seen', async () => {
  const lampTopLeft = await stage([{ color: '#ffffff', left: 20, top: 20, width: 24, height: 24 }])
  const sideways = await sharp(lampTopLeft).withMetadata({ orientation: 6 }).jpeg().toBuffer()
  const { lamp } = await readLight(sideways)
  expect(lamp.x).toBeGreaterThan(0.8)
  expect(lamp.y).toBeLessThan(0.2)
})
