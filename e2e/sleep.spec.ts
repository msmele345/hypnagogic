import { expect, test, type Page } from '@playwright/test'
import catalog from '../src/catalog/catalog.json' with { type: 'json' }
import { RENDITION_CONTAINER } from '../src/catalog/rendition-url.ts'
import { loaded, preloaded } from './page.ts'

const title = (page: Page) => page.getByRole('heading')
const button = (page: Page, name: string) => page.getByRole('button', { name })
const asleep = (page: Page) => page.locator('.photo-page[data-asleep]')

/** Opens the newest Cover with its neighbors loaded. The page's timers pass only when a test says so. */
async function open(page: Page) {
  await page.clock.install()
  await page.goto('/')
  await loaded(page)
  await preloaded(page, '909-2024-11-09')
  await page.evaluate(() => document.fonts.ready)
}

async function fallAsleep(page: Page) {
  await page.clock.fastForward(20_000)
  await expect(asleep(page)).toHaveCount(1)
}

const middle = async (page: Page, name: string) => {
  const { x, y, width, height } = (await button(page, name).boundingBox())!
  return [x + width / 2, y + height / 2] as const
}

/** How strongly the Photo and each control show, and how far the title has melted. */
const look = (page: Page) =>
  page.evaluate(() => {
    const opacity = (element: Element | null) => Math.round(Number(getComputedStyle(element!).opacity) * 100) / 100
    const symbol = (name: string) =>
      opacity([...document.querySelectorAll('.photo-controls button')].find((it) => it.textContent!.includes(name))!.querySelector('svg'))
    const settings = getComputedStyle(document.querySelector('h1')!).fontVariationSettings
    return {
      photo: opacity(document.querySelector('article:not([hidden]) img')),
      year: Math.round(Number(/"YEAR" ([\d.]+)/.exec(settings)?.[1])),
      previous: symbol('Previous'),
      next: symbol('Next'),
      still: symbol('Still'),
    }
  })

const AWAKE = { photo: 1, year: 1979, previous: 1, next: 1, still: 1 }

/** Wakes the page, and checks that everything returns within half a second however slowly this machine draws. */
async function wake(page: Page) {
  await page.keyboard.press('a')
  await expect(asleep(page)).toHaveCount(0)
  const longest = await page.evaluate(() => Math.max(0, ...document.getAnimations()
    .filter(({ effect }) => !(effect as KeyframeEffect).target?.matches('.light'))
    .map(({ effect }) => Number(effect!.getComputedTiming().endTime))))
  expect(longest).toBeLessThanOrEqual(500)
  await expect.poll(() => look(page)).toEqual(AWAKE)
}

test('the title melts slowly and the controls recede in place, and all return within half a second', async ({ page }) => {
  await open(page)
  const places = () => Promise.all(['Previous', 'Next', 'Still'].map((name) => button(page, name).boundingBox()))
  const before = await places()
  await expect.poll(() => look(page)).toEqual(AWAKE)

  await fallAsleep(page)
  expect((await look(page)).year).toBeLessThan(2040)
  await expect.poll(() => look(page)).toMatchObject({ year: 2050, previous: 0.25, next: 0.25, still: 1 })
  expect((await look(page)).photo).toBeLessThan(1)
  expect(await places()).toEqual(before)
  await expect(title(page)).toHaveText('Meduza')

  await wake(page)
  expect(await places()).toEqual(before)
})

test('without WebGL2, the Photo softens in place of melting, and comes back', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await open(page)
  await fallAsleep(page)
  await expect.poll(() => look(page)).toMatchObject({ photo: 0.6, year: 2050 })
  await expect(page.getByRole('img')).toHaveCSS('filter', 'blur(20px)')
  await wake(page)
  await expect(page.getByRole('img')).toHaveCSS('filter', 'none')
})

test('a control that was clicked or tapped lets the page sleep, and one with a keyboard focus ring does not', async ({ page, isMobile }) => {
  await open(page)
  const at = await middle(page, 'Next')
  await (isMobile ? page.touchscreen.tap(...at) : page.mouse.click(...at))
  await expect(title(page)).toHaveText('909')
  await fallAsleep(page)

  await page.keyboard.press('a')
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus-visible')).toHaveCount(1)
  for (let i = 0; i < 3; i++) await page.clock.fastForward(20_000)
  await expect(asleep(page)).toHaveCount(0)
})

test('the click, tap, swipe or key that wakes the page does nothing else', async ({ page, isMobile }) => {
  await open(page)
  const next = await middle(page, 'Next')
  const device = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
    device.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 200 }] })
  const swipe = async () => {
    await touch('touchStart', 300)
    for (const x of [250, 180, 100]) await touch('touchMove', x)
    await touch('touchEnd')
  }
  // Leaves the button focused without a ring, so a key pressed during Sleep has something to press.
  await (isMobile ? page.touchscreen.tap(...next) : page.mouse.click(...next))
  await expect(title(page)).toHaveText('909')
  await preloaded(page, 'chris-stussy-2024-10-25')

  const inputs: Array<() => Promise<unknown>> = [
    () => page.keyboard.press('ArrowRight'),
    () => page.keyboard.press('Space'),
    () => page.keyboard.press('Enter'),
    isMobile ? () => page.touchscreen.tap(...next) : () => page.mouse.down().then(() => page.mouse.up()),
    ...(isMobile ? [swipe] : []),
  ]
  for (const input of inputs) {
    await fallAsleep(page)
    await input()
    await expect(asleep(page)).toHaveCount(0)
    await page.waitForTimeout(300)
    await expect(title(page)).toHaveText('909')
    // Only asleep. A key can bring back the ring of the button it is on, which would prevent the next Sleep.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  }
  await (isMobile ? swipe() : page.mouse.click(...next))
  await expect(title(page)).toHaveText('Chris Stussy')
})

test('a press from assistive technology wakes the page and works', async ({ page }) => {
  await open(page)
  await fallAsleep(page)
  // Sends the click alone, with no pointer or key before it.
  await button(page, 'Next').evaluate((next: HTMLButtonElement) => next.click())
  await expect(asleep(page)).toHaveCount(0)
  await expect(title(page)).toHaveText('909')
})

test('Drift moves in the order of Next without Back entries, and waking stops its melt on the Photo it shows', async ({ page }) => {
  await open(page)
  const length = await page.evaluate(() => history.length)
  await fallAsleep(page)
  await page.clock.fastForward(12_000)
  await expect(title(page)).toHaveText('909')
  await expect(page).toHaveURL('/photo/909-2024-11-09')
  await expect(page.getByRole('status')).toBeEmpty()
  const drifting = () => page.evaluate(() => document.getAnimations().some(({ effect }) =>
    (effect as KeyframeEffect).pseudoElement?.startsWith('::view-transition')))
  await expect.poll(drifting).toBe(true)
  await wake(page)
  expect(await drifting()).toBe(false)
  await expect(title(page)).toHaveText('909')
  await expect(page).toHaveURL('/photo/909-2024-11-09')
  expect(await page.evaluate(() => history.length)).toBe(length)
})

for (const what of ['Photo', 'light'] as const) {
  test(`Drift waits while the next Photo’s ${what === 'Photo' ? 'picture' : 'light'} is still loading`, async ({ page }) => {
    const files = catalog.photos.find(({ id }) => id === '909-2024-11-09')!.renditions.avif.map(({ file }) => file)
    let arrive = () => {}
    const held = new Promise<void>((resolve) => (arrive = resolve))
    await page.route(`${RENDITION_CONTAINER}**`, async (route) => {
      // Only the light asks for a picture it can read, which is a request that names its origin.
      const forLight = route.request().headers().origin !== undefined
      if (files.some((file) => route.request().url().endsWith(file)) && forLight === (what === 'light')) await held
      await route.continue()
    })
    await page.clock.install()
    await page.goto('/')
    await loaded(page)
    if (what === 'light') await preloaded(page, '909-2024-11-09')
    await fallAsleep(page)
    await page.clock.fastForward(12_000)
    await page.waitForTimeout(500)
    await expect(title(page)).toHaveText('Meduza')
    await expect(page).toHaveURL('/')
    await expect(asleep(page)).toHaveCount(1)
    arrive()
    await expect(title(page)).toHaveText('909')
    await expect(asleep(page)).toHaveCount(1)
  })
}
