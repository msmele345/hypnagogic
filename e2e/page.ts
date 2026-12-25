import { expect, type Page } from '@playwright/test'

/** Waits until the Photo itself has loaded. */
export const loaded = (page: Page) =>
  expect
    .poll(() => page.getByRole('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeTruthy()
