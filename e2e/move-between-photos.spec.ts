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

test('the Photo and title melt for two seconds and Next skips ahead during the melt', async ({ page }) => {
  await page.goto('/')
  await loaded(page)
  const next = page.getByRole('button', { name: 'Next' })
  await next.click()
  await expect(page.getByRole('heading')).toHaveText('909')
  const melting = () => page.evaluate(() => document.getAnimations().some((animation) =>
    animation.playState === 'running' && animation.effect?.getTiming().duration === 2000))
  await expect.poll(melting).toBe(true)
  // A normal click would wait for an overlay to disappear, hiding a blocked button.
  const { x, y, width, height } = (await next.boundingBox())!
  await page.mouse.click(x + width / 2, y + height / 2)
  await expect(page.getByRole('heading')).toHaveText('Chris Stussy')
  await expect(page.getByRole('img')).toHaveAttribute('alt', catalog.photos.find(({ id }) => id === 'chris-stussy-2024-10-25')!.description)
  await expect.poll(melting).toBe(false)
  await expect(page.getByRole('heading')).toHaveText('Chris Stussy')
  await expect(page.getByRole('button', { name: 'Previous' })).toBeInViewport()
  await expect(next).toBeInViewport()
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
  await expect(page.getByRole('img')).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('heading')).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('button', { name: 'Previous' })).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 0.99 })
})
