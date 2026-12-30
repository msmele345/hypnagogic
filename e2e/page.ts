import { expect, type Page } from '@playwright/test'
import catalog from '../src/catalog/catalog.json' with { type: 'json' }

/** Waits until the Photo itself has loaded. */
export const loaded = (page: Page) =>
  expect
    .poll(() => page.getByRole('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeTruthy()

/** Waits until a neighbor's picture has loaded, so a change to it is not held up. */
export const preloaded = (page: Page, id: string) => {
  const { description } = catalog.photos.find((photo) => photo.id === id)!
  return expect
    .poll(() => page.getByAltText(description).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeTruthy()
}

/** Whether the two-second Photo melt transition is currently running. */
export const melting = (page: Page) =>
  page.evaluate(() => document.getAnimations().some((animation) =>
    animation.playState === 'running' && animation.effect?.getTiming().duration === 2000))
