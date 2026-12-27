import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'
import { loaded } from './page.ts'

const countFrames = (page: Page) =>
  page.addInitScript(() => {
    let frames = 0
    const original = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => original((time) => {
      frames += 1
      callback(time)
    })
    Object.assign(window, {
      frameCount: () => frames,
      resetFrameCount: () => { frames = 0 },
    })
  })

const frameCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { frameCount: () => number }).frameCount())

const resetFrameCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { resetFrameCount: () => void }).resetFrameCount())

const melting = (page: Page) =>
  page.evaluate(() => document.getAnimations().some((animation) =>
    animation.playState === 'running' && animation.effect?.getTiming().duration === 2000))

const average = (data: Buffer) => data.reduce((sum, value) => sum + value, 0) / data.length

async function waitForLit(page: Page) {
  await expect(page.locator('.light canvas')).toHaveCount(1)
  await expect(page.locator('.light')).toHaveCSS('opacity', '1', { timeout: 20_000 })
}

test('Still stops drawing, keeps identical screenshots seconds apart, and resumes without reloading', async ({ page }) => {
  await countFrames(page)
  await page.goto('/')
  await waitForLit(page)
  await page.evaluate(() => { Object.assign(window, { sameVisit: true }) })

  const still = page.getByRole('button', { name: 'Still' })
  await still.click()
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.light canvas')).toHaveCount(0)
  await expect(page.locator('.light')).toHaveCSS('opacity', '0')
  await page.evaluate(() => document.fonts.ready)

  const photo = (await page.getByRole('img').boundingBox())!
  const wash = { x: 0, y: 0, width: page.viewportSize()!.width, height: Math.max(1, Math.floor(photo.y) - 1) }
  const washPixels = await sharp(await page.screenshot({ clip: wash })).removeAlpha().raw().toBuffer()
  expect(average(washPixels)).toBeGreaterThan(5)

  await page.mouse.move(wash.width * 0.25, wash.height / 2)
  await resetFrameCount(page)
  const before = await page.screenshot()
  await page.mouse.move(wash.width * 0.75, wash.height / 2)
  await page.waitForTimeout(2500)
  const after = await page.screenshot()

  expect(await frameCount(page)).toBe(0)
  expect(after.equals(before)).toBe(true)

  await resetFrameCount(page)
  await still.click()
  await expect(still).toHaveAttribute('aria-pressed', 'false')
  await waitForLit(page)
  await expect.poll(() => frameCount(page)).toBeGreaterThan(0)
  expect(await page.evaluate(() => (window as unknown as { sameVisit?: boolean }).sameVisit)).toBe(true)
})

test('Still stops an active melt immediately, and changing Photo in Still is an immediate swap', async ({ page }) => {
  await page.goto('/')
  await loaded(page)
  const next = page.getByRole('button', { name: 'Next' })
  const still = page.getByRole('button', { name: 'Still' })
  await next.click()
  await expect(page.getByRole('heading')).toHaveText('909')
  await expect.poll(() => melting(page)).toBe(true)

  const { x, y, width, height } = (await still.boundingBox())!
  await page.mouse.click(x + width / 2, y + height / 2)
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => melting(page), { timeout: 500 }).toBe(false)
  await expect(page.locator('.light canvas')).toHaveCount(0)

  await next.click()
  await expect(page.getByRole('heading')).toHaveText('Chris Stussy')
  expect(await melting(page)).toBe(false)
  await expect(still).toHaveAttribute('aria-pressed', 'true')
})

test('Still works by keyboard, keeps its active mark across focus and Photo changes, and fits the 06b strip', async ({ page }) => {
  const device = await page.context().newCDPSession(page)
  await page.goto('/')
  await loaded(page)
  await page.evaluate(() => document.fonts.ready)

  const still = page.getByRole('button', { name: 'Still' })
  const label = still.locator('.still-label')
  const symbol = () => still.locator('svg path').getAttribute('d')
  const underline = () => label.evaluate((element) => getComputedStyle(element).textDecorationLine)
  const restingSymbol = await symbol()
  expect(await underline()).toBe('none')

  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(still).toBeFocused()
  await expect(still).not.toHaveCSS('outline-style', 'none')
  await page.keyboard.press('Space')

  await expect(still).toHaveAttribute('aria-pressed', 'true')
  expect(await symbol()).not.toBe(restingSymbol)
  expect(await underline()).toContain('underline')

  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading')).toHaveText('909')
  await expect(still).not.toBeFocused()
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  expect(await symbol()).not.toBe(restingSymbol)
  expect(await underline()).toContain('underline')

  for (const { width, height, left, bottom } of [
    { width: 320, height: 568, left: 0, bottom: 0 },
    { width: 375, height: 667, left: 0, bottom: 34 },
    { width: 667, height: 375, left: 44, bottom: 21 },
  ]) {
    await page.setViewportSize({ width, height })
    await device.send('Emulation.setSafeAreaInsetsOverride', { insets: { left, bottom } })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)
    const caption = (await page.getByRole('heading').boundingBox())!
    for (const name of ['Previous', 'Next', 'Still']) {
      const box = (await page.getByRole('button', { name }).boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.x).toBeGreaterThanOrEqual(left)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.y).toBeGreaterThanOrEqual(caption.y + caption.height)
      expect(box.y + box.height).toBeLessThanOrEqual(height - bottom)
    }
  }
})

test('Still is remembered across reloads', async ({ page }) => {
  await page.goto('/')
  await waitForLit(page)
  const still = page.getByRole('button', { name: 'Still' })

  await still.click()
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await loaded(page)
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.light canvas')).toHaveCount(0)

  await still.click()
  await expect(still).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await waitForLit(page)
  await expect(still).toHaveAttribute('aria-pressed', 'false')
})

test('Still works for the visit when the browser blocks storage', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/')
  await waitForLit(page)

  const still = page.getByRole('button', { name: 'Still' })
  await still.click()
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.light canvas')).toHaveCount(0)

  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('heading')).toHaveText('909')
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.light canvas')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a device set to reduce motion starts in Still with no frames, and the visitor’s choice wins', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await countFrames(page)
  await page.goto('/')
  await loaded(page)
  await page.waitForTimeout(500)

  const still = page.getByRole('button', { name: 'Still' })
  await expect(still).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.light canvas')).toHaveCount(0)
  expect(await frameCount(page)).toBe(0)

  await still.click()
  await expect(still).toHaveAttribute('aria-pressed', 'false')
  await waitForLit(page)
  await expect.poll(() => frameCount(page)).toBeGreaterThan(0)

  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('heading')).toHaveText('909')
  await expect.poll(() => melting(page)).toBe(true)

  await page.reload()
  await waitForLit(page)
  await expect(still).toHaveAttribute('aria-pressed', 'false')
})
