import { expect, test } from '@playwright/test'
import { loaded } from './page.ts'

const RENDITIONS = 'https://reactblob1.blob.core.windows.net/photos/'

test('shows the complete Photo, never cropped or stretched', async ({ page }) => {
  await page.goto('/')
  await loaded(page)
  const photo = await page.getByRole('img').evaluate((img: HTMLImageElement) => {
    const { left, right, top, width, height } = img.getBoundingClientRect()
    return {
      left, right, top,
      shape: width / height,
      ownShape: img.naturalWidth / img.naturalHeight,
      source: img.currentSrc,
      window: document.documentElement.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
    }
  })
  expect(photo.shape).toBeCloseTo(photo.ownShape, 2)
  expect(photo.left).toBeGreaterThanOrEqual(0)
  expect(photo.top).toBeGreaterThanOrEqual(0)
  expect(photo.right).toBeLessThanOrEqual(photo.window)
  expect(photo.pageWidth).toBe(photo.window)
  expect(photo.source).toMatch(new RegExp(`^${RENDITIONS}.+\\.avif$`))
})

test('the Photo and its title are in view together', async ({ page }) => {
  await page.goto('/')
  await loaded(page)
  await expect(page.getByRole('img')).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 0.99 })
})

test('long text never makes the page scroll sideways', async ({ page }) => {
  await page.goto('/')
  await loaded(page)
  await page.locator('.caption p').first().evaluate((venue) => (venue.textContent = 'A Venue With a Long Name, '.repeat(8)))
  const { page: width, window } = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    window: document.documentElement.clientWidth,
  }))
  expect(width).toBe(window)
})

test('the Photo’s space is reserved before it loads', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(`${RENDITIONS}**`, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const before = await page.getByRole('img').boundingBox()
  expect(before!.height).toBeGreaterThan(200)

  release()
  await loaded(page)
  expect(await page.getByRole('img').boundingBox()).toEqual(before)
})

test('uses both fonts, served by the site itself', async ({ page, baseURL }) => {
  const fonts: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'font') fonts.push(request.url())
  })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  const family = (selector: string) =>
    page.locator(selector).first().evaluate((element) => getComputedStyle(element).fontFamily)
  expect(await family('h1')).toContain('Climate Crisis')
  expect(await family('p')).toContain('Familjen Grotesk')

  const inUse = await page.evaluate(() =>
    [...document.fonts].filter(({ status }) => status === 'loaded').map(({ family: name }) => name),
  )
  expect(inUse.join()).toMatch(/Climate Crisis/)
  expect(inUse.join()).toMatch(/Familjen Grotesk/)
  expect(fonts.length).toBeGreaterThan(0)
  for (const url of fonts) expect(new URL(url).origin).toBe(baseURL)
})

test('the security policy allows pictures only from the Rendition container', async ({ page }) => {
  await page.addInitScript(() => {
    const blocked: string[] = []
    Object.assign(window, { blocked })
    document.addEventListener('securitypolicyviolation', (event) => blocked.push(event.blockedURI))
  })
  const blocked = () => page.evaluate(() => (window as unknown as { blocked: string[] }).blocked)
  await page.goto('/')
  await loaded(page)
  expect(await blocked()).toEqual([])

  const elsewhere = [
    'https://reactblob1.blob.core.windows.net/sa1/picture.jpg',
    'https://example.com/picture.jpg',
    'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
  ]
  for (const url of elsewhere) {
    const outcome = await page.evaluate(
      (src) =>
        new Promise((resolve) => {
          const img = new Image()
          img.onload = () => resolve('loaded')
          img.onerror = () => resolve('refused')
          img.src = src
        }),
      url,
    )
    expect(outcome).toBe('refused')
  }
  expect(await blocked()).toHaveLength(elsewhere.length)
})
