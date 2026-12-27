import { expect, type Page } from '@playwright/test'

/** Waits until the Photo itself has loaded. */
export const loaded = (page: Page) =>
  expect
    .poll(() => page.getByRole('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeTruthy()

/** Whether the two-second Photo melt transition is currently running. */
export const melting = (page: Page) =>
  page.evaluate(() => document.getAnimations().some((animation) =>
    animation.playState === 'running' && animation.effect?.getTiming().duration === 2000))
