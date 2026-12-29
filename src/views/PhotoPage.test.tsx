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
  vi.useRealTimers()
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

const seconds = (count: number) => act(() => vi.advanceTimersByTimeAsync(count * 1000))
const asleep = () => screen.getByTestId('light').dataset.inputs!.includes('asleep')
const title = () => screen.getByRole('heading').textContent

/** The four Photos of `showPhotos`, asleep. The first Drift is 12 seconds away. */
async function showAsleep() {
  vi.useFakeTimers()
  showPhotos()
  await seconds(20)
  expect(asleep()).toBe(true)
}

test('an untouched page falls asleep after 20 seconds, and any input wakes it', async () => {
  vi.useFakeTimers()
  showPhotos()
  await seconds(19)
  expect(asleep()).toBe(false)
  await seconds(1)
  expect(asleep()).toBe(true)
  fireEvent.pointerMove(window)
  expect(asleep()).toBe(false)
  await seconds(19)
  expect(asleep()).toBe(false)
  await seconds(1)
  expect(asleep()).toBe(true)
})

test('Drift follows the order of Next, and keeps the address up to date without adding Back entries', async () => {
  const { length } = history
  await showAsleep()
  fireEvent.load(screen.getByAltText('Red lasers.'))
  await seconds(12)
  expect([title(), location.pathname]).toEqual(['Second', '/photo/second'])
  fireEvent.load(screen.getByAltText('Green lasers.'))
  await seconds(12)
  expect([title(), location.pathname]).toEqual(['Third', '/photo/third'])
  fireEvent.keyDown(window, { key: 'a' })
  expect(asleep()).toBe(false)
  expect([title(), location.pathname]).toEqual(['Third', '/photo/third'])
  expect(history.length).toBe(length)
})

function hideTab(hidden: boolean) {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
  fireEvent(document, new Event('visibilitychange'))
}

test('never falls asleep in Still, and Still turned on by the device wakes the page', async () => {
  const reduceMotion = stubReducedMotion(false)
  await showAsleep()
  reduceMotion(true)
  expect(asleep()).toBe(false)
  await seconds(120)
  expect(asleep()).toBe(false)
  reduceMotion(false)
  await seconds(20)
  expect(asleep()).toBe(true)
})

test('never falls asleep while a control shows its keyboard focus ring', async () => {
  vi.useFakeTimers()
  showPhotos()
  const next = screen.getByRole('button', { name: 'Next' })
  act(() => next.focus())
  expect(next.matches(':focus-visible')).toBe(true)
  await seconds(120)
  expect(asleep()).toBe(false)
  act(() => next.blur())
  await seconds(20)
  expect(asleep()).toBe(true)
})

test('a focus ring that comes back while the page is asleep wakes it', async () => {
  await showAsleep()
  act(() => screen.getByRole('button', { name: 'Next' }).focus())
  expect(asleep()).toBe(false)
})

test('never sleeps while its tab is hidden, and has 20 seconds from when it is shown again', async () => {
  await showAsleep()
  hideTab(true)
  expect(asleep()).toBe(false)
  await seconds(130)
  expect(asleep()).toBe(false)
  hideTab(false)
  await seconds(19)
  expect(asleep()).toBe(false)
  await seconds(1)
  expect(asleep()).toBe(true)
})

test('leaving the page ends Sleep', async () => {
  await showAsleep()
  fireEvent.load(screen.getByAltText('Red lasers.'))
  cleanup()
  await seconds(60)
  expect(location.pathname).toBe('/')
})

test('Drift waits for a Photo that has not loaded, and waking forgets it', async () => {
  await showAsleep()
  await seconds(30)
  expect(title()).toBe('Phish')
  fireEvent.keyDown(window, { key: 'a' })
  fireEvent.load(screen.getByAltText('Red lasers.'))
  expect(title()).toBe('Phish')
  await seconds(20 + 12)
  expect(title()).toBe('Second')
})

test('a Photo that failed to load is not mentioned during Sleep', async () => {
  await showAsleep()
  fireEvent.error(screen.getByAltText('Red lasers.'))
  await seconds(30)
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.keyDown(window, { key: 'a' })
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(screen.getByRole('alert')).toBeTruthy()
})

/** The events browsers send, in their order. */
const gestures = {
  click(target: Element) {
    fireEvent.pointerDown(target, { isPrimary: true, buttons: 1 })
    fireEvent.mouseDown(target)
    fireEvent.pointerUp(target, { isPrimary: true })
    fireEvent.mouseUp(target)
    fireEvent.click(target, { detail: 1 })
  },
  tap(target: Element) {
    const touch = { identifier: 1, clientX: 180, clientY: 180 }
    fireEvent.pointerDown(target, { isPrimary: true, buttons: 1, pointerType: 'touch' })
    fireEvent.touchStart(target, { touches: [touch], changedTouches: [touch] })
    fireEvent.pointerUp(target, { isPrimary: true, pointerType: 'touch' })
    fireEvent.touchEnd(target, { touches: [], changedTouches: [touch] })
    fireEvent.mouseMove(target)
    fireEvent.mouseDown(target)
    fireEvent.mouseUp(target)
    fireEvent.click(target, { detail: 1 })
  },
  swipe(target: Element) {
    const at = (clientX: number) => ({ identifier: 1, clientX, clientY: 180 })
    const pointer = { isPrimary: true, buttons: 1, pointerType: 'touch' }
    fireEvent.pointerDown(target, pointer)
    fireEvent.touchStart(target, { touches: [at(180)], changedTouches: [at(180)] })
    fireEvent.pointerMove(target, { ...pointer, screenX: 120 })
    fireEvent.touchMove(target, { touches: [at(120)], changedTouches: [at(120)] })
    fireEvent.pointerUp(target, { ...pointer, buttons: 0 })
    fireEvent.touchEnd(target, { touches: [], changedTouches: [at(50)] })
  },
  key(target: Element) {
    fireEvent.keyDown(target, { key: 'ArrowRight' })
    fireEvent.keyUp(target, { key: 'ArrowRight' })
  },
}

/** Assistive technology can press a button without a pointer or a key. */
const press = (target: Element) => fireEvent.click(target)

for (const [name, gesture] of Object.entries(gestures)) {
  test(`a ${name} that wakes the page does nothing else, and the next one works`, async () => {
    await showAsleep()
    fireEvent.load(screen.getByAltText('Red lasers.'))
    const next = screen.getByRole('button', { name: 'Next' })
    gesture(next)
    expect(asleep()).toBe(false)
    expect(title()).toBe('Phish')
    gesture(next)
    expect(title()).toBe('Second')
  })
}

test('holding the key that woke the page still does nothing', async () => {
  await showAsleep()
  fireEvent.load(screen.getByAltText('Red lasers.'))
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  for (let i = 0; i < 5; i++) fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true })
  expect(title()).toBe('Phish')
})

test('waking with a browser shortcut leaves the shortcut to the browser', async () => {
  await showAsleep()
  // fireEvent returns false when the page has taken the event for itself.
  expect(fireEvent.keyDown(window, { key: 'r', metaKey: true })).toBe(true)
  expect(asleep()).toBe(false)
})

test('moving the mouse wakes the page, and the click after it works', async () => {
  await showAsleep()
  fireEvent.load(screen.getByAltText('Red lasers.'))
  const next = screen.getByRole('button', { name: 'Next' })
  fireEvent.pointerMove(next, { screenX: 10 })
  expect(asleep()).toBe(false)
  gestures.click(next)
  expect(title()).toBe('Second')
})

test('a mouse that rests while the page moves under it is not input', async () => {
  vi.useFakeTimers()
  showPhotos()
  fireEvent.pointerMove(window, { screenX: 10, screenY: 10 })
  await seconds(20)
  fireEvent.pointerMove(window, { screenX: 10, screenY: 10 })
  fireEvent.mouseMove(window, { screenX: 10, screenY: 10 })
  expect(asleep()).toBe(true)
  fireEvent.pointerMove(window, { screenX: 11, screenY: 10 })
  expect(asleep()).toBe(false)
})

test('Drift announces nothing, and waking announces the Photo it reached', async () => {
  await showAsleep()
  const announcement = screen.getByRole('status')
  fireEvent.load(screen.getByAltText('Red lasers.'))
  await seconds(12)
  expect(title()).toBe('Second')
  expect(announcement.textContent).toBe('')
  fireEvent.keyDown(window, { key: 'a' })
  expect(announcement.textContent).toBe('Second')
  const said = announcement.firstChild
  await seconds(20)
  fireEvent.keyDown(window, { key: 'a' })
  expect(announcement.firstChild).toBe(said)
})

test('waking stops a melt that Drift started, on the Photo it is showing', async () => {
  const viewTransition = stubViewTransition()
  try {
    await showAsleep()
    fireEvent.load(screen.getByAltText('Red lasers.'))
    await seconds(12)
    await viewTransition.flush()
    expect(title()).toBe('Second')
    fireEvent.keyDown(window, { key: 'a' })
    expect(viewTransition.transitions[0]!.skipTransition).toHaveBeenCalled()
    expect(title()).toBe('Second')
  } finally {
    viewTransition.restore()
  }
})

test('the scroll that wakes the page does nothing else, and the next one scrolls', async () => {
  await showAsleep()
  // fireEvent returns false when the page has taken the event for itself.
  expect(fireEvent.wheel(window)).toBe(false)
  expect(asleep()).toBe(false)
  await seconds(0.05)
  expect(fireEvent.wheel(window)).toBe(false)
  await seconds(1)
  expect(fireEvent.wheel(window)).toBe(true)
})

for (const [name, wake] of [
  ['moving the mouse', () => fireEvent.pointerMove(window, { screenX: 10 })],
  ['a swipe', () => gestures.swipe(screen.getByRole('main'))],
] as const) {
  test(`after ${name} wakes the page, a press from assistive technology works`, async () => {
    await showAsleep()
    fireEvent.load(screen.getByAltText('Red lasers.'))
    wake()
    expect(asleep()).toBe(false)
    press(screen.getByRole('button', { name: 'Next' }))
    expect(title()).toBe('Second')
  })
}

test('a press from assistive technology wakes the page and works', async () => {
  await showAsleep()
  fireEvent.load(screen.getByAltText('Red lasers.'))
  press(screen.getByRole('button', { name: 'Next' }))
  expect(asleep()).toBe(false)
  expect(title()).toBe('Second')
  await seconds(20)
  press(screen.getByRole('button', { name: 'Still' }))
  expect(asleep()).toBe(false)
  expect(screen.getByRole('button', { name: 'Still' }).getAttribute('aria-pressed')).toBe('true')
})

test('a press from assistive technology during Drift moves on from the Photo it is showing', async () => {
  const viewTransition = stubViewTransition()
  try {
    await showAsleep()
    fireEvent.load(screen.getByAltText('Red lasers.'))
    await seconds(12)
    await viewTransition.flush()
    expect(title()).toBe('Second')
    press(screen.getByRole('button', { name: 'Previous' }))
    await viewTransition.flush()
    expect(asleep()).toBe(false)
    expect(title()).toBe('Phish')
  } finally {
    viewTransition.restore()
  }
})

test('waking just as Drift starts a melt keeps the Photo, even before the page has caught up', async () => {
  const viewTransition = stubViewTransition()
  try {
    await showAsleep()
    fireEvent.load(screen.getByAltText('Red lasers.'))
    let capture = () => {}
    viewTransition.startViewTransition.mockImplementation((update: () => void) => {
      capture = update
      return { skipTransition: vi.fn(), finished: new Promise<void>(() => {}) }
    })
    await seconds(12)
    act(() => {
      // React puts off what a move changes, so the browser can get to the melt first.
      window.dispatchEvent(new PointerEvent('pointermove', { screenX: 10 }))
      capture()
    })
    expect(asleep()).toBe(false)
    expect(title()).toBe('Phish')
  } finally {
    viewTransition.restore()
  }
})
