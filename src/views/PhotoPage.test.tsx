// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { sampleCatalog } from '../catalog/sample.ts'
import { PhotoPage } from './PhotoPage.tsx'

vi.mock('../light/LightStage.tsx', () => import('../light/LightStage.fake.tsx'))

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
})

const show = (change: (catalog: ReturnType<typeof sampleCatalog>) => void = () => {}) => {
  const catalog = sampleCatalog()
  change(catalog)
  render(<PhotoPage catalog={catalog} />)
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

test('the light starts only once the Photo is showing', () => {
  show()
  expect(screen.queryByTestId('light')).toBeNull()
  fireEvent.load(screen.getByRole('img'))
  expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
})

test('the light appears once it has drawn, and gives way to the wash when the GPU is lost', () => {
  show()
  fireEvent.load(screen.getByRole('img'))
  const visible = () => getComputedStyle(screen.getByTestId('light').parentElement!).opacity
  expect(visible()).toBe('0')
  fireEvent.click(screen.getByText('first frame'))
  expect(visible()).toBe('1')
  fireEvent.click(screen.getByText('lost GPU'))
  expect(visible()).toBe('0')
})

test('the wash behind the Photo is made of its three main colors', () => {
  show()
  const { style } = screen.getByRole('main')
  expect(['--color-1', '--color-2', '--color-3'].map((name) => style.getPropertyValue(name))).toEqual([
    '10% 20% 90%',
    '90% 10% 20%',
    '10% 80% 30%',
  ])
})

test('a Grey photo is shown as it is, while its wash and light are borrowed', () => {
  history.replaceState(null, '', '/photo/grey')
  show(({ photos }) => {
    const lender = photos[0]!
    const colors: typeof lender.light.colors = [[0.5, 0.5, 0.5], [0.4, 0.4, 0.4], [0.3, 0.3, 0.3]]
    photos.push({ ...lender, id: 'grey', description: 'Grey smoke.', light: { ...lender.light, colors, grey: true } })
  })
  const picture = screen.getByRole<HTMLImageElement>('img')
  fireEvent.load(picture)
  const { style } = screen.getByRole('main')
  expect(['--color-1', '--color-2', '--color-3'].map((name) => style.getPropertyValue(name))).toEqual([
    '10% 20% 90%',
    '90% 10% 20%',
    '10% 80% 30%',
  ])
  expect(screen.getByTestId('light').dataset.lightFrom).toBe('phish-2024-04-21')
  expect(screen.getByTestId('light').dataset.inputs).toBe('grey liquid awake full')
  expect(picture.alt).toBe('Grey smoke.')
})

function showPhotos() {
  show(({ photos }) => {
    const cover = photos[0]!
    photos.push(
      { ...cover, id: 'second', artist: 'Second', description: 'Red lasers.' },
      { ...cover, id: 'third', artist: 'Third', description: 'Green lasers.' },
      { ...cover, id: 'fourth', artist: 'Fourth', description: 'Blue lasers.' },
    )
  })
  fireEvent.load(screen.getByRole('img'))
}

test('Next keeps the Photo and title together while loading, and Previous goes back', () => {
  showPhotos()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading').textContent).toBe('Phish')
  fireEvent.load(screen.getByAltText('Red lasers.'))
  expect(screen.getByRole('img').getAttribute('alt')).toBe('Red lasers.')
  expect(screen.getByRole('heading').textContent).toBe('Second')
  expect(screen.getByTestId('light').dataset.inputs).toContain('second')
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
  expect(screen.getByRole('heading').textContent).toBe('Phish')
})

test('a failed preload stays quiet until requested, then Retry keeps the current Photo until success', () => {
  showPhotos()
  fireEvent.error(screen.getByAltText('Red lasers.'))
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('alert').textContent).toMatch(/couldn’t load/i)
  expect(screen.getByRole('heading').textContent).toBe('Phish')
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('heading').textContent).toBe('Phish')
  fireEvent.load(screen.getByAltText('Red lasers.'))
  expect(screen.getByRole('heading').textContent).toBe('Second')
})

test('a direct link opens that Photo and arrow keys replace its address without adding Back entries', () => {
  history.replaceState(null, '', '/photo/second')
  const length = history.length
  showPhotos()
  expect(screen.getByRole('heading').textContent).toBe('Second')
  fireEvent.load(screen.getByAltText('Green lasers.'))
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(location.pathname).toBe('/photo/third')
  expect(screen.getByRole('heading').textContent).toBe('Third')
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(location.pathname).toBe('/photo/second')
  expect(history.length).toBe(length)
})

test('a single polite announcement changes even when consecutive Photos have the same title', () => {
  show(({ photos }) => photos.push({ ...photos[0]!, id: 'other', description: 'More blue light.' }))
  const announcement = screen.getByRole('status')
  expect(announcement.textContent).toBe('')
  fireEvent.load(screen.getByAltText('More blue light.'))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(announcement.textContent).toBe('Phish')
  const first = announcement.firstChild
  fireEvent.load(screen.getByAltText('A band on stage under a dome of blue light.'))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(announcement.textContent).toBe('Phish')
  expect(announcement.firstChild).not.toBe(first)
})

test('returning to a preloaded Photo waits for its new light to draw', () => {
  showPhotos()
  fireEvent.click(screen.getByText('first frame'))
  fireEvent.load(screen.getByAltText('Red lasers.'))
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(screen.getByRole('heading').textContent).toBe('Phish')
  expect(getComputedStyle(screen.getByTestId('light').parentElement!).opacity).toBe('0')
})
