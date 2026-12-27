import { expect, test, type Page } from '@playwright/test'
import catalog from '../src/catalog/catalog.json' with { type: 'json' }
import { RENDITION_CONTAINER } from '../src/catalog/rendition-url.ts'
import { loaded } from './page.ts'

async function swipe(page: Page, dx: number, dy: number) {
  await page.getByRole('img').evaluate((target, [dx, dy]) => {
    const finger = (clientX: number, clientY: number) => new Touch({ identifier: 1, target, clientX, clientY })
    const start = finger(180, 180)
    const end = finger(180 + dx, 180 + dy)
    target.dispatchEvent(new TouchEvent('touchstart', { touches: [start], bubbles: true }))
    target.dispatchEvent(new TouchEvent('touchend', { changedTouches: [end], bubbles: true }))
  }, [dx, dy] as const)
}

test('swipes change a linked Photo horizontally only, without extending Back history', async ({ page }) => {
  await page.goto('/photo/909-2024-11-09')
  await loaded(page)
  const length = await page.evaluate(() => history.length)
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toHaveText('909')
  await swipe(page, -80, 160)
  await expect(title).toHaveText('909')
  await swipe(page, -130, 12)
  await expect(title).toHaveText('Chris Stussy')
  await expect(page).toHaveURL('/photo/chris-stussy-2024-10-25')
  await swipe(page, 140, 4)
  await expect(title).toHaveText('909')
  expect(await page.evaluate(() => history.length)).toBe(length)
})

test('only the newest Cover and both neighbors load on opening', async ({ page }) => {
  const requested = new Set<string>()
  page.on('request', (request) => {
    if (request.url().startsWith(RENDITION_CONTAINER)) {
      const file = request.url().slice(RENDITION_CONTAINER.length)
      const match = catalog.photos.find(({ renditions: { avif, jpeg } }) =>
        [...avif, jpeg].some((rendition) => rendition.file === file))
      requested.add(match?.id ?? file)
    }
  })
  await page.goto('/')
  await loaded(page)
  await expect(page.getByRole('heading')).toHaveText('Meduza')
  expect([...requested].sort()).toEqual(['909-2024-11-09', 'meduza-2024-12-29', 'widespread-panic-2019-08-02'])
})

const melting = (page: Page) => page.evaluate(() => document.getAnimations().some((animation) =>
  animation.playState === 'running' && animation.effect?.getTiming().duration === 2000))

test('the Photo and title melt for two seconds and Next skips ahead during the melt', async ({ page }) => {
  await page.goto('/')
  await loaded(page)
  const next = page.getByRole('button', { name: 'Next' })
  await next.click()
  await expect(page.getByRole('heading')).toHaveText('909')
  await expect.poll(() => melting(page)).toBe(true)
  // A normal click would wait for an overlay to disappear, hiding a blocked button.
  const { x, y, width, height } = (await next.boundingBox())!
  await page.mouse.click(x + width / 2, y + height / 2)
  await expect(page.getByRole('heading')).toHaveText('Chris Stussy')
  await expect(page.getByRole('img')).toHaveAttribute('alt', catalog.photos.find(({ id }) => id === 'chris-stussy-2024-10-25')!.description)
  await expect.poll(() => melting(page)).toBe(false)
  await expect(page.getByRole('heading')).toHaveText('Chris Stussy')
  await expect(page.getByRole('button', { name: 'Previous' })).toBeInViewport()
  await expect(next).toBeInViewport()
})

test('both buttons stay put and respond during a melt to and from a long title', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 1280, height: 720 })
  await page.goto('/')
  await loaded(page)
  await page.evaluate(() => document.fonts.ready)
  const previous = page.getByRole('button', { name: 'Previous' })
  const next = page.getByRole('button', { name: 'Next' })
  const positions = () => Promise.all([previous.boundingBox(), next.boundingBox()])
  const before = await positions()
  const title = page.getByRole('heading')
  await page.keyboard.press('ArrowLeft')
  await expect(title).toHaveText('Widespread Panic')
  for (const [button, expected] of [[before[1], 'Meduza'], [before[0], 'Widespread Panic']] as const) {
    await expect.poll(() => melting(page)).toBe(true)
    expect(await positions()).toEqual(before)
    const { x, y, width, height } = button!
    await page.mouse.click(x + width / 2, y + height / 2)
    await expect(title).toHaveText(expected)
  }
  await page.keyboard.press('ArrowRight')
  await expect(title).toHaveText('Meduza')
})

test('the Photo controls distinguish keyboard focus, hover and press', async ({ page, isMobile }) => {
  await page.goto('/')
  await loaded(page)
  const controls = page.getByRole('navigation', { name: 'Photos' })
  await expect(controls.getByRole('button')).toHaveCount(3)
  for (const name of ['Previous', 'Next', 'Still']) {
    const button = controls.getByRole('button', { name })
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await expect(button).not.toHaveCSS('outline-style', 'none')
  }
  await page.keyboard.press('Shift+Tab')
  const next = controls.getByRole('button', { name: 'Next' })
  await expect(next).toBeFocused()
  const fill = () => next.evaluate((button) => getComputedStyle(button).backgroundColor)
  const resting = await fill()
  if (!isMobile) {
    await next.hover()
    expect(await fill()).not.toBe(resting)
  }
  const beforePress = await fill()
  await page.keyboard.down('Space')
  expect(await fill()).not.toBe(beforePress)
  await page.keyboard.up('Space')
  await expect(page.getByRole('heading')).toHaveText('909')
  await expect(next).toBeFocused()
})

test('a refused neighbor leaves the current Photo in place and Retry requests it again', async ({ page }) => {
  const neighbor = catalog.photos.find(({ id }) => id === '909-2024-11-09')!
  const files = neighbor.renditions.avif.map(({ file }) => file)
  let refuse = true
  await page.route(`${RENDITION_CONTAINER}**`, (route) =>
    refuse && files.some((file) => route.request().url().endsWith(file)) ? route.abort() : route.continue())
  await page.goto('/')
  await loaded(page)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('heading')).toHaveText('Meduza')
  await expect(page).toHaveURL('/')
  const alert = (await page.getByRole('alert').boundingBox())!
  const caption = (await page.getByText(/December 29, 2024/).boundingBox())!
  expect(caption.y + caption.height).toBeLessThanOrEqual(alert.y)
  refuse = false
  await page.getByRole('button', { name: 'Retry' }).press('Enter')
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused()
  await expect(page.getByRole('heading')).toHaveText('909')
  await expect(page).toHaveURL('/photo/909-2024-11-09')
  await loaded(page)
})

test('the navigation stays in view on a sideways phone with a portrait Photo', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 })
  await page.goto('/photo/phish-2024-04-21-3')
  await loaded(page)
  const device = await page.context().newCDPSession(page)
  await device.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 44, bottom: 21 } })
  await expect(page.getByRole('img')).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('heading')).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('button', { name: 'Previous' })).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 0.99 })
})

test('Previous and Next clear the caption, notch and home bar when the phone turns', async ({ page }) => {
  const device = await page.context().newCDPSession(page)
  await page.goto('/photo/widespread-panic-2019-08-02')
  await loaded(page)
  await page.evaluate(() => document.fonts.ready)
  for (const { width, height, left, bottom } of [
    { width: 375, height: 667, left: 0, bottom: 34 },
    { width: 667, height: 375, left: 44, bottom: 21 },
  ]) {
    await page.setViewportSize({ width, height })
    await device.send('Emulation.setSafeAreaInsetsOverride', { insets: { left, bottom } })
    const caption = (await page.getByText('August 2, 2019').boundingBox())!
    for (const name of ['Previous', 'Next']) {
      const button = (await page.getByRole('button', { name }).boundingBox())!
      expect(button.height).toBeGreaterThanOrEqual(44)
      expect(button.x).toBeGreaterThanOrEqual(left)
      expect(button.x + button.width).toBeLessThanOrEqual(width)
      expect(button.y).toBeGreaterThanOrEqual(caption.y + caption.height)
      expect(button.y + button.height).toBeLessThanOrEqual(height - bottom)
    }
  }
})
