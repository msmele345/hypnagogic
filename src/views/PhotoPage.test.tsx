// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { sampleCatalog } from '../catalog/sample.ts'
import { PhotoPage } from './PhotoPage.tsx'

vi.mock('../light/LightStage.tsx', () => import('../light/LightStage.fake.tsx'))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  try {
    localStorage.clear()
  } catch {
    // Some tests block storage access.
  }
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

test('the light carries on through a change of Photo', () => {
  showPhotos()
  const light = screen.getByTestId('light')
  const visible = () => getComputedStyle(light.parentElement!).opacity
  fireEvent.click(screen.getByText('first frame'))
  fireEvent.load(screen.getByAltText('Red lasers.'))

  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(screen.getByTestId('light')).toBe(light)
  expect(visible()).toBe('1')
  expect(light.dataset.inputs).toBe('second liquid awake full')

  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(screen.getByTestId('light')).toBe(light)
  expect(visible()).toBe('1')
  expect(light.dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
})

test('Still is always visible, stops and resumes the light, changes its symbol, and stays on across Photos', () => {
  show()
  fireEvent.load(screen.getByRole('img'))
  fireEvent.click(screen.getByText('first frame'))
  const stillButton = screen.getByRole('button', { name: 'Still' })
  const light = () => screen.getByTestId('light')
  const visible = () => getComputedStyle(light().parentElement!).opacity
  const symbol = () => stillButton.querySelector('svg path')!.getAttribute('d')

  expect(stillButton.getAttribute('aria-pressed')).toBe('false')
  expect(light().dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
  expect(visible()).toBe('1')
  const restingSymbol = symbol()

  fireEvent.click(stillButton)
  expect(stillButton.getAttribute('aria-pressed')).toBe('true')
  expect(light().dataset.inputs).toBe('phish-2024-04-21 liquid awake still')
  expect(visible()).toBe('0')
  expect(symbol()).not.toBe(restingSymbol)

  fireEvent.click(stillButton)
  expect(stillButton.getAttribute('aria-pressed')).toBe('false')
  expect(light().dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
  expect(visible()).toBe('0')
  fireEvent.click(screen.getByText('first frame'))
  expect(visible()).toBe('1')
  expect(symbol()).toBe(restingSymbol)
})

test('Still stays pressed and keeps quality still after changing Photos', () => {
  showPhotos()
  const stillButton = screen.getByRole('button', { name: 'Still' })
  fireEvent.click(stillButton)
  expect(stillButton.getAttribute('aria-pressed')).toBe('true')
  fireEvent.load(screen.getByAltText('Red lasers.'))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading').textContent).toBe('Second')
  expect(stillButton.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTestId('light').dataset.inputs).toBe('second liquid awake still')
})

test('remembers Still on and off across visits', () => {
  show()
  fireEvent.load(screen.getByRole('img'))
  fireEvent.click(screen.getByRole('button', { name: 'Still' }))
  cleanup()

  show()
  fireEvent.load(screen.getByRole('img'))
  expect(screen.getByRole('button', { name: 'Still' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake still')

  fireEvent.click(screen.getByRole('button', { name: 'Still' }))
  cleanup()

  show()
  fireEvent.load(screen.getByRole('img'))
  expect(screen.getByRole('button', { name: 'Still' }).getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
})

function blockStorage() {
  const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('blocked', 'SecurityError')
    },
  })
  return () => Object.defineProperty(window, 'localStorage', original)
}

test('works for the visit when the browser blocks storage', () => {
  const restore = blockStorage()
  try {
    showPhotos()
    const stillButton = screen.getByRole('button', { name: 'Still' })
    fireEvent.click(stillButton)
    expect(stillButton.getAttribute('aria-pressed')).toBe('true')
    fireEvent.load(screen.getByAltText('Red lasers.'))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading').textContent).toBe('Second')
    expect(stillButton.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('light').dataset.inputs).toBe('second liquid awake still')
  } finally {
    restore()
  }
})

function stubReducedMotion(initial: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  let matches = initial
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() { return query === '(prefers-reduced-motion: reduce)' && matches },
    media: query,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      if (query === '(prefers-reduced-motion: reduce)') listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener)
    },
  }))
  return (next: boolean) => {
    matches = next
    act(() => {
      for (const listener of listeners) listener({ matches: next } as MediaQueryListEvent)
    })
  }
}

test('starts in Still when the device prefers reduced motion, and the visitor’s choice wins', () => {
  stubReducedMotion(true)
  show()
  fireEvent.load(screen.getByRole('img'))
  const stillButton = screen.getByRole('button', { name: 'Still' })
  expect(stillButton.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake still')

  fireEvent.click(stillButton)
  expect(stillButton.getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
  cleanup()

  show()
  fireEvent.load(screen.getByRole('img'))
  expect(screen.getByRole('button', { name: 'Still' }).getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
})

test('follows a live change to reduced motion until the visitor chooses, even without storage', () => {
  const restore = blockStorage()
  try {
    const changeReducedMotion = stubReducedMotion(false)
    show()
    fireEvent.load(screen.getByRole('img'))
    const stillButton = screen.getByRole('button', { name: 'Still' })
    expect(stillButton.getAttribute('aria-pressed')).toBe('false')

    changeReducedMotion(true)
    expect(stillButton.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake still')

    fireEvent.click(stillButton)
    expect(stillButton.getAttribute('aria-pressed')).toBe('false')

    changeReducedMotion(false)
    changeReducedMotion(true)
    expect(stillButton.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId('light').dataset.inputs).toBe('phish-2024-04-21 liquid awake full')
  } finally {
    restore()
  }
})

function stubViewTransition() {
  const original = Object.getOwnPropertyDescriptor(document, 'startViewTransition')
  const transitions: Array<{ skipTransition: ReturnType<typeof vi.fn> }> = []
  const updates: Promise<void>[] = []
  const startViewTransition = vi.fn((update: () => void) => {
    const transition = {
      skipTransition: vi.fn(),
      finished: new Promise<void>(() => {}),
    }
    transitions.push(transition)
    updates.push(Promise.resolve().then(update))
    return transition
  })
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: startViewTransition,
  })
  return {
    startViewTransition,
    transitions,
    async flush() {
      await act(async () => {
        await Promise.all(updates)
      })
    },
    restore() {
      if (original) Object.defineProperty(document, 'startViewTransition', original)
      else Reflect.deleteProperty(document, 'startViewTransition')
    },
  }
}

test('entering Still stops an active melt and changing Photos in Still swaps immediately', async () => {
  const viewTransition = stubViewTransition()
  try {
    showPhotos()
    fireEvent.load(screen.getByAltText('Red lasers.'))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await viewTransition.flush()
    expect(screen.getByRole('heading').textContent).toBe('Second')
    expect(viewTransition.startViewTransition).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Still' }))
    expect(viewTransition.transitions[0]!.skipTransition).toHaveBeenCalledTimes(1)

    fireEvent.load(screen.getByAltText('Green lasers.'))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading').textContent).toBe('Third')
    expect(viewTransition.startViewTransition).toHaveBeenCalledTimes(1)
  } finally {
    viewTransition.restore()
  }
})

test('turning Still off on a reduced-motion device resumes melts', async () => {
  stubReducedMotion(true)
  const viewTransition = stubViewTransition()
  try {
    showPhotos()
    fireEvent.load(screen.getByAltText('Red lasers.'))
    fireEvent.click(screen.getByRole('button', { name: 'Still' }))
    expect(screen.getByRole('button', { name: 'Still' }).getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await viewTransition.flush()
    expect(screen.getByRole('heading').textContent).toBe('Second')
    expect(viewTransition.startViewTransition).toHaveBeenCalledTimes(1)
  } finally {
    viewTransition.restore()
  }
})
