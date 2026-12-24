// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { sampleCatalog } from '../catalog/sample.ts'
import { PhotoPage } from './PhotoPage.tsx'

afterEach(cleanup)

const show = (change: (catalog: ReturnType<typeof sampleCatalog>) => void = () => {}) => {
  const catalog = sampleCatalog()
  change(catalog)
  render(<PhotoPage photo={catalog.photos[0]!} night={catalog.nights[0]!} />)
}

test('shows the title, Venue, city, date and time taken', () => {
  show()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Phish')
  const page = screen.getByRole('main').textContent
  expect(page).toContain('Sphere, Las Vegas')
  expect(page).toContain('April 21, 2024')
  expect(page).toContain('8:43 PM')
})

test('leaves out the time when it is not known', () => {
  show(({ photos }) => delete photos[0]!.takenAt)
  expect(screen.getByRole('main').textContent).not.toMatch(/AM|PM/)
})

test('the time taken after midnight keeps the Night’s date', () => {
  show(({ photos }) => (photos[0]!.takenAt = '2024-04-22T00:51:50'))
  const page = screen.getByRole('main').textContent
  expect(page).toContain('April 21, 2024')
  expect(page).toContain('12:51 AM')
})

test('screen readers get the Photo’s description', () => {
  show()
  expect(screen.getByRole('img', { name: 'A band on stage under a dome of blue light.' })).toBeTruthy()
})

test('the Photo’s space is known before it loads', () => {
  show()
  const picture = screen.getByRole('img')
  expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(['1743', '1307'])
})

test('offers every AVIF Rendition, and the JPEG to older browsers', () => {
  show()
  const base = 'https://reactblob1.blob.core.windows.net/photos/'
  const source = document.querySelector('source')!
  expect(source.type).toBe('image/avif')
  expect(source.srcset).toBe(
    `${base}phish-2024-04-21-768.0123456789abcdef.avif 768w, ${base}phish-2024-04-21-1743.0123456789abcdef.avif 1743w`,
  )
  expect(screen.getByRole<HTMLImageElement>('img').src).toBe(`${base}phish-2024-04-21-1600.0123456789abcdef.jpg`)
})
