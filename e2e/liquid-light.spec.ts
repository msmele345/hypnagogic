import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import catalog from '../src/catalog/catalog.json' with { type: 'json' }
import { mostFlashesInOneSecond, type Reading } from './flashes.ts'
import { loaded, melting, preloaded } from './page.ts'

type Box = { x: number; y: number; width: number; height: number }
type Rgb = { r: number; g: number; b: number }

/** Stops the page's clock, so frames are drawn only by `play` and a slow machine changes nothing. */
async function openLit(page: Page, path = '/') {
  // Browsers clear a WebGL canvas once it has been shown, and a test that reads it then sees black.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      return original.call(this, type, type === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options)
    } as typeof original
  })
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await page.goto(path)
  await untilLit(page)
}

/** Draws frames until the light is fully on the page. */
async function untilLit(page: Page) {
  const light = page.locator('.light')
  await expect
    .poll(async () => {
      await page.clock.fastForward(FRAME)
      return light.evaluateAll(([element]) => (element as HTMLElement | undefined)?.style.opacity)
    }, { intervals: [50], timeout: 20_000 })
    .toBe('1')
  // Fading in runs on the browser's own clock and needs no frames.
  await expect(light).toHaveCSS('opacity', '1')
}

/** Milliseconds between frames. Near the longest step the light takes, so slow machines draw few of them. */
const FRAME = 48

/** Draws this much time, waiting for the GPU to keep up. */
async function play(page: Page, milliseconds: number) {
  for (let played = 0; played < milliseconds; played += FRAME) {
    await page.clock.fastForward(FRAME)
    await brightness(page)
  }
}

/** Each screen value from 0 to 255 in linear light, for working out relative luminance. */
const LINEAR = Array.from({ length: 256 }, (_, value) =>
  value <= 10 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4,
)

/** Relative luminance of the light, over a grid of 16 by 10 patches. */
const brightness = (page: Page) =>
  page.locator('.light canvas').evaluate((light: HTMLCanvasElement, linear) => {
    // Picks out single pixels. Letting the browser shrink the picture would blend them before they are
    // in linear light, which makes small changes near black look like flashes.
    const [columns, rows, each] = [16, 10, 10]
    const [width, height] = [columns * each, rows * each]
    const picked = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    picked.imageSmoothingEnabled = false
    picked.drawImage(light, 0, 0, width, height)
    const { data } = picked.getImageData(0, 0, width, height)
    const patches = Array.from({ length: columns * rows }, () => 0)
    for (let i = 0; i < width * height; i++) {
      const patch = Math.floor(i / width / each) * columns + Math.floor((i % width) / each)
      const [r, g, b] = [linear[data[i * 4]!]!, linear[data[i * 4 + 1]!]!, linear[data[i * 4 + 2]!]!]
      patches[patch]! += (0.2126 * r + 0.7152 * g + 0.0722 * b) / each ** 2
    }
    return patches
  }, LINEAR)

/**
 * The light's own colors in part of the page, in standard color. Read from the canvas, because some test
 * browsers put Display P3 canvases on screen without converting them.
 */
async function lightIn(page: Page, clip: Box): Promise<Rgb[]> {
  const data = await page.locator('.light canvas').evaluate((light: HTMLCanvasElement, { x, y, width, height }) => {
    const scale = light.width / light.getBoundingClientRect().width
    const copy = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    copy.imageSmoothingEnabled = false
    copy.drawImage(light, x * scale, y * scale, width * scale, height * scale, 0, 0, width, height)
    return [...copy.getImageData(0, 0, width, height).data]
  }, clip)
  return Array.from({ length: data.length / 4 }, (_, i) => ({ r: data[i * 4]!, g: data[i * 4 + 1]!, b: data[i * 4 + 2]! }))
}

async function pixels(page: Page, clip?: Box) {
  return sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer()
}

/** The strip of page above the Photo, where there is only light. */
async function above(page: Page): Promise<Box> {
  const photo = (await page.getByRole('img').boundingBox())!
  return { x: 0, y: 0, width: page.viewportSize()!.width, height: Math.floor(photo.y) - 1 }
}

const average = (data: Buffer) => data.reduce((sum, value) => sum + value, 0) / data.length
const difference = (a: Buffer, b: Buffer) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]!), 0) / a.length
const highest = (values: Iterable<number>) => {
  let most = -Infinity
  for (const value of values) most = Math.max(most, value)
  return most
}
/**
 * The most any one pixel changed. Two screenshots of a page that isn't moving can differ by
 * `ROUNDING` steps out of 255, which nobody can see.
 */
const biggestChange = (a: Buffer, b: Buffer) => highest(a.map((value, i) => Math.abs(value - b[i]!)))
const ROUNDING = 2
const colorsIn = (data: Buffer): Rgb[] =>
  Array.from({ length: data.length / 3 }, (_, i) => ({ r: data[i * 3]!, g: data[i * 3 + 1]!, b: data[i * 3 + 2]! }))

/** Replaces every Rendition with a picture made of these colors, side by side. */
const replacePhoto = (page: Page, ...colors: Rgb[]) => replaceRenditions(page, '**', ...colors)

/** Matches every Rendition of one Photo. */
function filesOf(id: string) {
  const { renditions } = catalog.photos.find((photo) => photo.id === id)!
  return `${renditions.jpeg.file.split('-')[0]}-*`
}

/** The latest replacement of a file wins. */
async function replaceRenditions(page: Page, files: string, ...colors: Rgb[]) {
  const width = 800 / colors.length
  const body = await sharp({ create: { width: 800, height: 600, channels: 3, background: colors[0]! } })
    .composite(
      colors.map((background, i) => ({
        input: { create: { width, height: 600, channels: 3, background } },
        left: i * width,
        top: 0,
      })),
    )
    .png()
    .toBuffer()
  await servePicture(page, files, body)
}

const servePicture = (page: Page, files: string, body: Buffer) =>
  page.route(`https://reactblob1.blob.core.windows.net/photos/${files}`, (route) =>
    route.fulfill({ body, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }),
  )

const withoutWebGL2 = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
      return type === 'webgl2' ? null : original.call(this, type, options)
    } as typeof original
  })

/** The lowest contrast between white text and any single pixel behind it. */
async function worstContrast(page: Page) {
  const { lines, box } = await page.locator('.caption').evaluate((caption: HTMLElement) => {
    caption.style.color = 'transparent'
    const { x, y, width, height } = caption.getBoundingClientRect()
    const range = document.createRange()
    const rects = [...caption.children].flatMap((line) => {
      range.selectNodeContents(line)
      return [...range.getClientRects()]
    })
    return {
      box: { x, y, width, height },
      lines: rects.map((rect) => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })),
    }
  })
  expect(lines.length).toBeGreaterThanOrEqual(3)
  expect(box.height).toBeGreaterThan(0)
  let brightest = 0
  for (const line of lines) {
    for (const { r, g, b } of colorsIn(await pixels(page, line))) {
      brightest = Math.max(brightest, 0.2126 * LINEAR[r]! + 0.7152 * LINEAR[g]! + 0.0722 * LINEAR[b]!)
    }
  }
  return 1.05 / (brightest + 0.05)
}

test('the light draws around the Photo and flows', async ({ page }) => {
  await openLit(page)
  const strip = await above(page)
  const before = await pixels(page, strip)
  expect(average(before)).toBeGreaterThan(5)
  await play(page, 1000)
  expect(difference(before, await pixels(page, strip))).toBeGreaterThan(1)
})

test('the light takes over without changing the Photo', async ({ page, browser }, { project }) => {
  const context = await browser.newContext(project.use)
  const plain = await context.newPage()
  await withoutWebGL2(plain)
  await plain.goto('/')
  await loaded(plain)
  const box = (await plain.getByRole('img').boundingBox())!

  await openLit(page)
  expect(await page.getByRole('img').boundingBox()).toEqual(box)
  // The light laps over the outermost pixels. The tests of where they meet cover those.
  const inside = { x: box.x + 2, y: box.y + 2, width: box.width - 4, height: box.height - 4 }
  expect(biggestChange(await pixels(plain, inside), await pixels(page, inside))).toBeLessThanOrEqual(ROUNDING)
  await context.close()
})

test('every color in the light comes from the Photo', async ({ page }) => {
  await replacePhoto(page, { r: 220, g: 0, b: 0 }, { r: 0, g: 0, b: 220 })
  await openLit(page)
  await play(page, 1000)
  const colors = await lightIn(page, await above(page))
  expect(highest(colors.map(({ r }) => r))).toBeGreaterThan(80)
  expect(highest(colors.map(({ b }) => b))).toBeGreaterThan(80)
  // Standard red has a little green in it once it is written in Display P3.
  expect(highest(colors.map(({ r, g, b }) => (g - 2) / Math.max(r, b, 1)))).toBeLessThan(0.15)
})

test('the light of a colorless Photo has no color', async ({ page }) => {
  await replacePhoto(page, { r: 60, g: 60, b: 60 }, { r: 200, g: 200, b: 200 })
  await openLit(page)
  const colors = await lightIn(page, await above(page))
  expect(highest(colors.map(({ r }) => r))).toBeGreaterThan(50)
  expect(highest(colors.map(({ r, g, b }) => Math.max(r, g, b) - Math.min(r, g, b)))).toBeLessThanOrEqual(ROUNDING)
})

const withoutP3 = (page: Page, ...names: string[]) =>
  page.addInitScript((missing) => {
    for (const name of missing) Reflect.deleteProperty(WebGL2RenderingContext.prototype, name)
  }, names)

const farthest = (colors: Rgb[], from: Rgb) =>
  highest(colors.map(({ r, g, b }) => Math.max(Math.abs(r - from.r), Math.abs(g - from.g), Math.abs(b - from.b))))

test('nothing shows between the Photo and the light', async ({ page }) => {
  // Screens show standard color the same way in every test browser.
  await withoutP3(page, 'drawingBufferColorSpace', 'unpackColorSpace')
  const photo = { r: 200, g: 60, b: 120 }
  await replacePhoto(page, photo)
  await openLit(page)
  const box = (await page.getByRole('img').boundingBox())!
  const left = { x: Math.floor(box.x) - 1, y: Math.floor(box.y + box.height / 2), width: 4, height: 1 }
  const top = { x: Math.floor(box.x + box.width / 2), y: Math.floor(box.y) - 1, width: 1, height: 4 }
  for (const seam of [left, top]) expect(farthest(colorsIn(await pixels(page, seam)), photo)).toBeLessThan(8)
})

test('in Display P3, the light leaves the Photo in the Photo’s own color', async ({ page }) => {
  const photo = { r: 200, g: 60, b: 120 }
  await replacePhoto(page, photo)
  await openLit(page)
  const box = (await page.getByRole('img').boundingBox())!
  const beside = { x: Math.floor(box.x) - 2, y: Math.floor(box.y + box.height / 2), width: 1, height: 1 }
  expect(farthest(await lightIn(page, beside), photo)).toBeLessThan(8)
})

const GREY_PHOTO = catalog.photos.find(({ light }) => light.grey)!
const GREY_FILES = filesOf(GREY_PHOTO.id)

const mostColor = (colors: Rgb[]) => highest(colors.map(({ r, g, b }) => Math.max(r, g, b) - Math.min(r, g, b)))

async function inside(page: Page): Promise<Box> {
  const { x, y, width, height } = (await page.getByRole('img').boundingBox())!
  return { x: x + 2, y: y + 2, width: width - 4, height: height - 4 }
}

test('a Grey photo is lit by the Photo it borrows from, and keeps its own color', async ({ page }) => {
  const grey = { r: 120, g: 120, b: 120 }
  await replacePhoto(page, { r: 220, g: 0, b: 0 }, { r: 0, g: 0, b: 220 })
  await replaceRenditions(page, GREY_FILES, grey)
  await openLit(page, `/photo/${GREY_PHOTO.id}`)
  await play(page, 1000)
  expect(mostColor(await lightIn(page, await above(page)))).toBeGreaterThan(80)
  const box = (await page.getByRole('img').boundingBox())!
  const touching = { x: Math.floor(box.x) - 1, y: Math.floor(box.y + box.height / 2), width: 1, height: 1 }
  expect(farthest(await lightIn(page, touching), grey)).toBeLessThan(8)
  expect(mostColor(colorsIn(await pixels(page, await inside(page))))).toBeLessThanOrEqual(ROUNDING)
})

test('without WebGL2, a Grey photo is on a wash of borrowed color, and keeps its own', async ({ page }) => {
  await replaceRenditions(page, GREY_FILES, { r: 120, g: 120, b: 120 })
  await withoutWebGL2(page)
  await page.goto(`/photo/${GREY_PHOTO.id}`)
  await loaded(page)
  expect(mostColor(colorsIn(await pixels(page, await above(page))))).toBeGreaterThan(20)
  expect(mostColor(colorsIn(await pixels(page, await inside(page))))).toBeLessThanOrEqual(ROUNDING)
})

test('the light is drawn in Display P3, and is the same color without it', async ({ page, browser }, { project }) => {
  const photo = { r: 200, g: 60, b: 120 }
  const lightOf = async (target: Page) => {
    await replacePhoto(target, photo)
    await openLit(target)
    const colors = await lightIn(target, await above(target))
    const total = (channel: keyof Rgb) => colors.reduce((sum, color) => sum + color[channel], 0)
    const all = total('r') + total('g') + total('b')
    return { red: total('r') / all, green: total('g') / all }
  }
  const wide = await lightOf(page)
  expect(
    await page
      .locator('.light canvas')
      .evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')!.drawingBufferColorSpace),
  ).toBe('display-p3')

  const lightWithout = async (...names: string[]) => {
    const context = await browser.newContext(project.use)
    const older = await context.newPage()
    await withoutP3(older, ...names)
    const light = await lightOf(older)
    await context.close()
    return light
  }
  const standard = await lightWithout('drawingBufferColorSpace', 'unpackColorSpace')
  expect(Math.abs(standard.red - wide.red)).toBeLessThan(0.05)
  expect(Math.abs(standard.green - wide.green)).toBeLessThan(0.05)
  // A browser with only one of the two settings must use neither, or every color shifts.
  const half = await lightWithout('unpackColorSpace')
  expect(half.red).toBeCloseTo(standard.red, 2)
  expect(half.green).toBeCloseTo(standard.green, 2)
})

test('without WebGL2, the Photo is on a motionless wash', async ({ page }) => {
  await withoutWebGL2(page)
  await page.goto('/')
  await loaded(page)
  await page.evaluate(() => document.fonts.ready)
  expect(average(await pixels(page, await above(page)))).toBeGreaterThan(5)
  const before = await pixels(page)
  await page.waitForTimeout(1000)
  expect(biggestChange(before, await pixels(page))).toBeLessThanOrEqual(ROUNDING)
  await page.getByRole('main').evaluate((main) => {
    for (const name of ['--color-1', '--color-2', '--color-3']) main.style.setProperty(name, '100% 100% 100%')
  })
  expect(await worstContrast(page)).toBeGreaterThanOrEqual(4.5)
})

test('losing the GPU leaves the Photo on the wash', async ({ page }) => {
  await openLit(page)
  await page
    .locator('.light canvas')
    .evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
  await expect(page.locator('.light')).toHaveCSS('opacity', '0')
  await expect(page.locator('.light canvas')).toHaveCount(0)
  expect(average(await pixels(page, await above(page)))).toBeGreaterThan(5)
})

test('the light still draws when the smallest Rendition does not load', async ({ page }) => {
  let refused = false
  await page.route('**/*-768.*.avif', (route) => {
    refused = true
    return route.abort()
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await openLit(page)
  expect(refused).toBe(true)
})

/** Keeps a melt from ending. It runs on the browser's own clock, and a slow machine draws few frames before it ends. */
async function holdMelt(page: Page) {
  await expect.poll(() => melting(page)).toBe(true)
  await page.evaluate(() => document.getAnimations().forEach((animation) => (animation.playbackRate = 0)))
}

const titled = (page: Page, title: string) => expect(page.getByRole('heading')).toHaveText(title)

test('the light carries through a melt, even one that Next interrupts', async ({ page }) => {
  test.slow()
  const [red, green, blue] = [{ r: 220, g: 0, b: 0 }, { r: 0, g: 130, b: 0 }, { r: 0, g: 0, b: 255 }]
  await replaceRenditions(page, filesOf('meduza-2024-12-29'), red)
  await replaceRenditions(page, filesOf('909-2024-11-09'), green)
  await replaceRenditions(page, filesOf('chris-stussy-2024-10-25'), blue)
  await openLit(page)
  await preloaded(page, '909-2024-11-09')
  await play(page, 2000)
  const first = await page.locator('.light canvas').elementHandle()

  let before = await brightness(page)
  let biggest = 0
  const watch = async (frames: number) => {
    for (let i = 0; i < frames; i++) {
      await page.clock.fastForward(FRAME)
      const now = await brightness(page)
      biggest = Math.max(biggest, highest(now.map((luminance, patch) => Math.abs(luminance - before[patch]!))))
      before = now
      expect(await page.locator('.light canvas').evaluate((canvas, original) => canvas === original, first)).toBe(true)
      await expect(page.locator('.light')).toHaveCSS('opacity', '1', { timeout: 0 })
    }
  }

  await page.keyboard.press('ArrowRight')
  await titled(page, '909')
  await holdMelt(page)
  await watch(15)
  await preloaded(page, 'chris-stussy-2024-10-25')
  expect(await melting(page)).toBe(true)
  await page.keyboard.press('ArrowRight')
  await titled(page, 'Chris Stussy')
  await watch(75)

  // The glow can change by .6 of full brightness a second. The Photo's edge, fading in or out over it,
  // adds a little in the patches it crosses.
  expect(biggest).toBeLessThan((0.6 * 1.2 * FRAME) / 1000)

  const colors = await lightIn(page, await above(page))
  const total = (channel: keyof Rgb) => colors.reduce((sum, color) => sum + color[channel], 0)
  expect(total('b')).toBeGreaterThan(2 * Math.max(total('r'), total('g')))
  const box = (await page.getByRole('img').boundingBox())!
  const beside = { x: Math.floor(box.x) - 2, y: Math.floor(box.y + box.height / 2), width: 1, height: 1 }
  expect(farthest(await lightIn(page, beside), blue)).toBeLessThan(8)
})

test('a light that is lost comes back with the next Photo', async ({ page }) => {
  await openLit(page)
  await preloaded(page, '909-2024-11-09')
  await page
    .locator('.light canvas')
    .evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext())
  await expect(page.locator('.light')).toHaveCSS('opacity', '0')
  await expect(page.locator('.light canvas')).toHaveCount(0)

  await page.keyboard.press('ArrowRight')
  await titled(page, '909')
  await untilLit(page)
  await expect(page.locator('.light canvas')).toHaveCount(1)
})

test('a Photo whose light cannot load leaves the next one on the wash', async ({ page }) => {
  // Only the light asks for a picture it can read, which is a request that names its origin. Refusing
  // those leaves the Photo itself on the page.
  await page.route(`https://reactblob1.blob.core.windows.net/photos/${filesOf('909-2024-11-09')}`, (route) =>
    route.request().headers().origin ? route.abort() : route.continue(),
  )
  await openLit(page)
  await preloaded(page, '909-2024-11-09')
  await page.keyboard.press('ArrowRight')
  await titled(page, '909')
  await expect
    .poll(async () => {
      await page.clock.fastForward(FRAME)
      return page.locator('.light canvas').count()
    })
    .toBe(0)
  await expect(page.locator('.light')).toHaveCSS('opacity', '0')
})

test('drawing stops while the tab is hidden and resumes without a jump', async ({ page }) => {
  await openLit(page)
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)

  await play(page, 2000)
  const earlier = await pixels(page)
  await play(page, FRAME * 2)
  await hide(true)
  // The last frame drawn may still be on its way to the screen.
  await page.waitForTimeout(250)
  const before = await pixels(page)
  const ordinary = difference(earlier, before)
  await play(page, 500)
  await page.clock.fastForward(60_000)
  expect(biggestChange(before, await pixels(page))).toBeLessThanOrEqual(ROUNDING)

  await hide(false)
  await play(page, FRAME * 2)
  const resumed = difference(before, await pixels(page))
  expect(resumed).toBeGreaterThan(0)
  expect(resumed).toBeLessThan(ordinary * 2)
})

for (const by of ['a mouse', 'a finger'] as const) {
  test(`${by} stirs the light`, async ({ page, browser }, { project }) => {
    const context = await browser.newContext(project.use)
    const untouched = await context.newPage()
    const move = (x: number, y: number) =>
      by === 'a mouse'
        ? page.mouse.move(x, y)
        : page.evaluate(([clientX, clientY]) => {
            const finger = new Touch({ identifier: 1, target: document.body, clientX, clientY })
            document.body.dispatchEvent(new TouchEvent('touchmove', { touches: [finger], bubbles: true }))
          }, [x, y] as const)

    await openLit(page)
    await openLit(untouched)
    const strip = await above(page)
    for (let i = 0; i <= 12; i++) {
      await move(strip.width * (0.2 + 0.05 * i), strip.height / 2)
      await play(page, FRAME)
      await play(untouched, FRAME)
    }
    expect(difference(await pixels(page, strip), await pixels(untouched, strip))).toBeGreaterThan(5)
    await context.close()
  })
}

test('a lamp deep inside a dark Photo lights its own side of the page', async ({ page }) => {
  test.slow()
  const lamp = await sharp({ create: { width: 160, height: 160, channels: 3, background: { r: 255, g: 160, b: 60 } } }).png().toBuffer()
  const photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .composite([{ input: lamp, left: 120, top: 120 }])
    .png()
    .toBuffer()
  await servePicture(page, '**', photo)
  await openLit(page)
  await play(page, 6000)
  const { width, height, ...strip } = await above(page)
  const red = async (x: number) => {
    const colors = await lightIn(page, { ...strip, x, width: Math.floor(width / 4), height })
    return colors.reduce((sum, { r }) => sum + r, 0) / colors.length
  }
  const [near, far] = [await red(Math.floor(width / 8)), await red(Math.floor((width * 3) / 4))]
  expect(near).toBeGreaterThan(25)
  expect(near).toBeGreaterThan(1.5 * far)
})

test('a stir travels on after the pointer stops, then settles', async ({ page, browser }, { project }) => {
  // Draws two large pages, which takes a machine without a GPU one to three minutes.
  test.setTimeout(240_000)
  const context = await browser.newContext(project.use)
  const untouched = await context.newPage()
  const [dark, bright] = [{ r: 0, g: 0, b: 60 }, { r: 255, g: 60, b: 60 }]
  for (const target of [page, untouched]) {
    // Wide enough to see where the stir goes, on a phone too.
    await target.setViewportSize({ width: 1280, height: 720 })
    await replacePhoto(target, dark, bright, dark, bright, dark, bright, dark, bright)
    await openLit(target)
  }
  const strip = await above(page)
  const both = (milliseconds: number) => Promise.all([play(page, milliseconds), play(untouched, milliseconds)])
  /** How much the stir has changed the strip, and where the middle of that change is, from 0 to 1 across. */
  const stir = async () => {
    const [a, b] = await Promise.all([lightIn(page, strip), lightIn(untouched, strip)])
    let [all, across] = [0, 0]
    a.forEach(({ r, g, b: blue }, i) => {
      const change = Math.abs(r - b[i]!.r) + Math.abs(g - b[i]!.g) + Math.abs(blue - b[i]!.b)
      all += change
      across += change * (i % strip.width)
    })
    return { change: all / a.length, middle: across / all / strip.width }
  }
  for (let i = 0; i <= 8; i++) {
    await page.mouse.move(strip.width * (0.1 + (0.35 * i) / 8), strip.height / 2)
    await both(FRAME)
  }
  await both(400)
  const stopped = await stir()
  await both(1200)
  const later = await stir()
  await both(3500)
  const settled = await stir()
  expect(stopped.change).toBeGreaterThan(5)
  expect(later.middle).toBeGreaterThan(stopped.middle + 0.02)
  expect(settled.change).toBeLessThan(stopped.change / 4)
  await context.close()
})

test('the flash counter counts flashes', () => {
  const strobe = (perSecond: number, depth: number): Reading[] =>
    Array.from({ length: 180 }, (_, i) => ({
      time: i / 60,
      luminance: 0.3 + (depth / 2) * Math.sin((2 * Math.PI * perSecond * i) / 60),
    }))
  expect(mostFlashesInOneSecond(strobe(5, 0.3))).toBeGreaterThanOrEqual(4)
  expect(mostFlashesInOneSecond(strobe(2, 0.3))).toBeLessThanOrEqual(2)
  expect(mostFlashesInOneSecond(strobe(5, 0.08))).toBe(0)
})

test('brightness never flashes more than three times a second, however hard it is stirred', async ({ page }) => {
  test.slow()
  // Hard black and white edges are the most a Photo can flicker.
  const [black, white] = [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }]
  await replacePhoto(page, black, white, black, white, black, white, black, white)
  await openLit(page)
  const { width, height } = page.viewportSize()!
  const patches: Reading[][] = Array.from({ length: 160 }, () => [])
  for (let i = 0; i < 100; i++) {
    await page.mouse.move(width * (i % 6 < 3 ? 0.1 : 0.9), height * (0.05 + 0.9 * ((i * 0.13) % 1)))
    await page.clock.fastForward(32)
    const now = await brightness(page)
    now.forEach((luminance, patch) => patches[patch]!.push({ time: i * 0.032, luminance }))
  }
  expect(Math.max(...patches.map(mostFlashesInOneSecond))).toBeLessThanOrEqual(3)
})

test('brightness never flashes while Photos change between black and white and the light is stirred', async ({ page }) => {
  test.slow()
  const [black, white] = [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }]
  await replaceRenditions(page, filesOf('meduza-2024-12-29'), black)
  await replaceRenditions(page, filesOf('909-2024-11-09'), white)
  await replaceRenditions(page, filesOf('chris-stussy-2024-10-25'), black)
  await openLit(page)
  await preloaded(page, '909-2024-11-09')
  const { width, height } = page.viewportSize()!
  const patches: Reading[][] = Array.from({ length: 160 }, () => [])
  // Black to white, on to black while that melt runs, and back again.
  const changes = new Map<number, [key: string, title: string]>([
    [10, ['ArrowRight', '909']],
    [30, ['ArrowRight', 'Chris Stussy']],
    [60, ['ArrowLeft', '909']],
    [68, ['ArrowLeft', 'Meduza']],
    [76, ['ArrowRight', '909']],
  ])
  for (let i = 0; i < 120; i++) {
    const change = changes.get(i)
    if (change) {
      await page.keyboard.press(change[0])
      await titled(page, change[1])
    }
    await page.mouse.move(width * (i % 6 < 3 ? 0.1 : 0.9), height * (0.05 + 0.9 * ((i * 0.13) % 1)))
    await page.clock.fastForward(FRAME)
    const now = await brightness(page)
    now.forEach((luminance, patch) => patches[patch]!.push({ time: (i * FRAME) / 1000, luminance }))
  }
  const range = (readings: Reading[]) => {
    const luminances = readings.map(({ luminance }) => luminance)
    return highest(luminances) - Math.min(...luminances)
  }
  // The light did follow the Photos, so there was something that could have flashed.
  expect(highest(patches.map(range))).toBeGreaterThan(0.1)
  expect(Math.max(...patches.map(mostFlashesInOneSecond))).toBeLessThanOrEqual(3)
})

test('the edge of the Photo never flashes, however fast Photos change', async ({ page }) => {
  test.slow()
  // A black edge against bright light is the most an edge can flicker.
  const middle = await sharp({ create: { width: 720, height: 520, channels: 3, background: { r: 255, g: 255, b: 255 } } }).png().toBuffer()
  const photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .composite([{ input: middle, left: 40, top: 40 }])
    .png()
    .toBuffer()
  await servePicture(page, '**', photo)
  await openLit(page)
  await preloaded(page, '909-2024-11-09')
  await play(page, 5000)
  const box = (await page.getByRole('img').boundingBox())!
  const rim = { x: Math.round(box.x + box.width * 0.3), y: Math.floor(box.y) - 3, width: Math.round(box.width * 0.4), height: 1 }
  const points: Reading[][] = Array.from({ length: rim.width }, () => [])
  for (let i = 0; i < 60; i++) {
    if (i % 5 === 0) {
      const back = i % 10 === 5
      await page.keyboard.press(back ? 'ArrowLeft' : 'ArrowRight')
      await titled(page, back ? 'Meduza' : '909')
      // The light loads in real time, while the page's clock stands still.
      await page.waitForTimeout(100)
    }
    await page.clock.fastForward(FRAME)
    const now = await lightIn(page, rim)
    now.forEach(({ r }, point) => points[point]!.push({ time: (i * FRAME) / 1000, luminance: LINEAR[r]! }))
  }
  expect(highest(points.map((readings) => highest(readings.map(({ luminance }) => luminance))))).toBeGreaterThan(0.1)
  expect(Math.max(...points.map(mostFlashesInOneSecond))).toBeLessThanOrEqual(3)
})

test('text keeps a contrast of at least 4.5 to 1, even over the brightest Photo', async ({ page }) => {
  test.slow()
  await replacePhoto(page, { r: 255, g: 255, b: 255 })
  await openLit(page)
  const caption = (await page.locator('.caption').boundingBox())!
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(caption.x + caption.width * (i % 2), caption.y + caption.height * (i / 4))
    await play(page, 500)
    expect(await worstContrast(page)).toBeGreaterThanOrEqual(4.5)
  }
})

test('text keeps its contrast through a change of Photo', async ({ page }) => {
  test.slow()
  await replacePhoto(page, { r: 255, g: 255, b: 255 })
  await openLit(page, '/photo/phish-2024-04-21-2')
  await preloaded(page, 'phish-2024-04-21-3')
  // To a Photo of another shape, so the title moves to where the last Photo was.
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL('/photo/phish-2024-04-21-3')
  // The melt runs on the browser's own clock, and until it ends the last title is still on the page.
  await expect.poll(() => melting(page)).toBe(true)
  await expect.poll(() => melting(page)).toBe(false)
  for (let i = 0; i < 6; i++) {
    expect(await worstContrast(page)).toBeGreaterThanOrEqual(4.5)
    await play(page, 300)
  }
})

test('the light carries on through Sleep, Drift and waking, without a jump in brightness', async ({ page }) => {
  test.slow()
  await replaceRenditions(page, filesOf('meduza-2024-12-29'), { r: 255, g: 255, b: 255 })
  await replaceRenditions(page, filesOf('909-2024-11-09'), { r: 0, g: 0, b: 255 })
  await openLit(page)
  await preloaded(page, '909-2024-11-09')
  const first = await page.locator('.light canvas').elementHandle()
  const photo = await inside(page)
  const awake = average(Buffer.from((await lightIn(page, photo)).map(({ r }) => r)))

  let before = await brightness(page)
  let biggest = 0
  const patches: Reading[][] = before.map(() => [])
  let time = 0
  const watch = async (frames: number) => {
    for (let i = 0; i < frames; i++) {
      await page.clock.fastForward(FRAME)
      time += FRAME / 1000
      const now = await brightness(page)
      now.forEach((luminance, patch) => patches[patch]!.push({ time, luminance }))
      biggest = Math.max(biggest, highest(now.map((luminance, patch) => Math.abs(luminance - before[patch]!))))
      before = now
    }
  }
  await page.clock.fastForward(20_000)
  await expect(page.locator('[data-asleep]')).toHaveCount(1)
  // For half a second the sharp Photo still covers the one that the light is starting to draw.
  await play(page, 500)
  before = await brightness(page)
  await watch(80)
  // The melted Photo is part of the light now, so where the Photo was is brighter than the glow alone.
  expect(average(Buffer.from((await lightIn(page, photo)).map(({ r }) => r)))).toBeGreaterThan(awake + 20)

  await page.clock.fastForward(8_000)
  await titled(page, '909')
  await watch(90)
  const drifted = await lightIn(page, photo)
  const total = (channel: keyof Rgb) => drifted.reduce((sum, color) => sum + color[channel], 0)
  expect(total('b')).toBeGreaterThan(2 * total('r'))
  // Asleep, nothing changes faster than the light itself can, plus the slow forming of a Photo over it.
  expect(biggest).toBeLessThan((0.6 * 2 * FRAME) / 1000)

  await page.keyboard.press('a')
  await watch(25)
  expect(Math.max(...patches.map(mostFlashesInOneSecond))).toBeLessThanOrEqual(1)
  expect(await page.locator('.light canvas').evaluate((canvas, original) => canvas === original, first)).toBe(true)
  await expect(page.locator('.light')).toHaveCSS('opacity', '1')
})

test('text keeps its contrast during Sleep, even over the brightest Photo', async ({ page }) => {
  test.slow()
  await replacePhoto(page, { r: 255, g: 255, b: 255 })
  await openLit(page)
  await page.clock.fastForward(20_000)
  await expect(page.locator('[data-asleep]')).toHaveCount(1)
  for (let i = 0; i < 6; i++) {
    await play(page, 1000)
    expect(await worstContrast(page)).toBeGreaterThanOrEqual(4.5)
  }
})
