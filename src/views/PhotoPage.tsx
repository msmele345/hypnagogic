import { flushSync } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Catalog, Light, Photo } from '../catalog/parse.ts'
import { photoOrder, titleOf, type PhotoWithNight } from '../catalog/photos.ts'
import { renditionUrl } from '../catalog/rendition-url.ts'
import { LightStage } from '../light/LightStage.tsx'
import './PhotoPage.css'

export function PhotoPage({ catalog }: { catalog: Catalog }) {
  const [order] = useState(() => photoOrder(catalog))
  const [current, setCurrent] = useState(() => {
    const id = /^\/photo\/([^/]+)\/?$/.exec(location.pathname)?.[1]
    return (id && order.find(id)) || order.opening
  })
  const [changed, setChanged] = useState(false)
  const [wanted, setWanted] = useState(current)
  const [still, toggleStill] = useStill()
  const swipe = useRef<React.Touch | undefined>(undefined)
  const activeTransition = useRef<ViewTransition | null>(null)
  const previousButton = useRef<HTMLButtonElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const previous = order.move(current, -1)
  const next = order.move(current, 1)

  const stopTransition = useCallback(() => {
    activeTransition.current?.skipTransition()
    activeTransition.current = null
  }, [])

  const trackTransition = useCallback((transition: ViewTransition) => {
    activeTransition.current = transition
    const clear = () => {
      if (activeTransition.current === transition) activeTransition.current = null
    }
    transition.finished?.then(clear, clear)
  }, [])

  useEffect(() => {
    if (still) stopTransition()
  }, [still, stopTransition])

  const show = useCallback((entry: PhotoWithNight) => {
    history.replaceState(history.state, '', `/photo/${entry.photo.id}`)
    setChanged(true)
    setCurrent(entry)
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      event.preventDefault()
      setWanted(event.key === 'ArrowRight' ? next : previous)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [previous, next])

  return (
    <main
      className="photo-page"
      data-still={still || undefined}
      style={washOf(current.lightFrom.light)}
      onTouchStart={({ touches }) => {
        swipe.current = touches.length === 1 ? touches[0] : undefined
      }}
      onTouchCancel={() => { swipe.current = undefined }}
      onTouchEnd={({ changedTouches }) => {
        const start = swipe.current
        swipe.current = undefined
        const end = changedTouches[0]
        if (!start || !end || start.identifier !== end.identifier) return
        const dx = end.clientX - start.clientX
        const dy = end.clientY - start.clientY
        if (Math.abs(dx) >= 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
          setWanted(dx < 0 ? next : previous)
        }
      }}
    >
      {[...new Set([current, previous, next])].map((entry) => (
        <PhotoArticle
          key={entry.photo.id}
          entry={entry}
          current={entry === current}
          wanted={entry === wanted}
          still={still}
          onReady={show}
          onTransition={trackTransition}
          onRetry={() => (entry === next ? nextButton : previousButton).current?.focus()}
        />
      ))}
      <div className="announcement" role="status" aria-atomic="true">
        {changed && <span key={current.photo.id}>{titleOf(current.photo, current.night)}</span>}
      </div>
      <nav className="photo-controls" aria-label="Photos">
        {previous !== current && (
          <>
            <button type="button" ref={previousButton} onClick={() => setWanted(previous)}>
              <Arrow direction="left" /> <span className="direction-label">Previous</span>
            </button>
            <button type="button" ref={nextButton} onClick={() => setWanted(next)}>
              <span className="direction-label">Next</span> <Arrow direction="right" />
            </button>
            <span className="control-rule" aria-hidden="true" />
          </>
        )}
        <button
          type="button"
          className="still-control"
          aria-pressed={still}
          onClick={() => {
            if (!still) stopTransition()
            toggleStill()
          }}
        >
          <StillSymbol active={still} />
          <span className="still-label">Still</span>
        </button>
      </nav>
    </main>
  )
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={direction === 'left' ? 'M21 12H3m7-7-7 7 7 7' : 'M3 12h18m-7-7 7 7-7 7'} />
    </svg>
  )
}

function StillSymbol({ active }: { active: boolean }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={active ? 'M5 13l4 4L19 7' : 'M9 5v14M15 5v14'} />
    </svg>
  )
}

function PhotoArticle({ entry, current, wanted, still, onReady, onTransition, onRetry }: {
  entry: PhotoWithNight
  current: boolean
  wanted: boolean
  still: boolean
  onReady: (entry: PhotoWithNight) => void
  onTransition: (transition: ViewTransition) => void
  onRetry: () => void
}) {
  const { photo, night, lightFrom } = entry
  const { avif, jpeg } = photo.renditions
  const width = fittedWidth(photo, '100vw - 2rem', 'max(100svh - 16rem, 55svh)')
  // The sizes attribute can't use env(). Reserve the home bar in the layout only.
  const sidewaysPhotoWidth = (homeBar: string) =>
    fittedWidth(photo, '55vw - 3.5rem', `100svh - 6.5rem - ${homeBar}`)
  const [load, setLoad] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!wanted || current || load !== 'ready') return
    if (still || !document.startViewTransition) {
      onReady(entry)
      return
    }
    // Capture the old light, Photo and title together. A later request can overtake the capture.
    let cancelled = false
    const transition = document.startViewTransition(() => {
      if (!cancelled) flushSync(() => onReady(entry))
    })
    onTransition(transition)
    return () => { cancelled = true }
  }, [wanted, current, load, still, entry, onReady, onTransition])

  return (
    <>
      <article
        hidden={!current}
        style={{ '--photo-width': width, '--sideways-width': sidewaysPhotoWidth('env(safe-area-inset-bottom)') } as CSSProperties}
      >
        <div className="photo-and-caption">
          <div className="photo">
            <picture key={attempt}>
              <source
                type="image/avif"
                srcSet={avif.map((rendition) => `${renditionUrl(rendition.file)} ${rendition.width}w`).join(', ')}
                sizes={`(min-width: 36rem) and (max-height: 35rem) ${sidewaysPhotoWidth('0px')}, ${width}`}
              />
              <img
                src={renditionUrl(jpeg.file)}
                alt={photo.description}
                width={photo.width}
                height={photo.height}
                // Renditions round to whole pixels, so without this the page moves a hair when one loads.
                style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                fetchPriority={current ? 'high' : 'low'}
                onLoad={() => setLoad('ready')}
                onError={() => setLoad('failed')}
              />
            </picture>
            {/* The Photo comes first. Until the light has drawn, and if it never can, the wash shows. */}
            {current && load === 'ready' && <PhotoLight photo={photo} lightFrom={lightFrom} still={still} />}
          </div>
          {current && (
            <div className="caption">
              <h1>{titleOf(photo, night)}</h1>
              <p>
                {night.venue}, {night.city}
              </p>
              <p>
                <time dateTime={night.date}>{longDate(night.date)}</time>
                {photo.takenAt && (
                  <>
                    , <time dateTime={photo.takenAt.slice(11, 16)}>{clockTime(photo.takenAt)}</time>
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      </article>
      {wanted && load === 'failed' && (
        <div className="load-error" role="alert">
          Couldn’t load this Photo.
          <button
            onClick={() => {
              onRetry()
              setLoad('loading')
              setAttempt(attempt + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
    </>
  )
}

function PhotoLight({ photo, lightFrom, still }: { photo: Photo; lightFrom: Photo; still: boolean }) {
  const [lit, setLit] = useState(false)
  if (still && lit) setLit(false)
  return (
    <div className="light" style={{ opacity: !still && lit ? 1 : 0 }}>
      <LightStage
        photo={photo}
        lightFrom={lightFrom}
        view="liquid"
        asleep={false}
        quality={still ? 'still' : 'full'}
        onFirstFrame={() => { if (!still) setLit(true) }}
        onLostGpu={() => setLit(false)}
      />
    </div>
  )
}

/**
 * The widest the whole Photo can be shown with its title in view, never past its own pixels. The
 * browser also uses this to choose a Rendition, so the page and the choice can't disagree.
 */
function fittedWidth({ width, height }: Photo, widest: string, tallest: string): string {
  return `min(${widest}, (${tallest}) * ${(width / height).toFixed(4)}, ${width}px)`
}

/** The Photo's three main colors, for the style sheet to paint the wash with. */
function washOf({ colors }: Light): CSSProperties {
  const channels = colors.map((color) => color.map((channel) => `${channel * 100}%`).join(' '))
  return Object.fromEntries(channels.map((value, index) => [`--color-${index + 1}`, value]))
}

const STILL_KEY = 'still'

function reducedMotionQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : undefined
}

function useStill(): [boolean, () => void] {
  const [choice, setChoice] = useState<boolean | null>(savedStill)
  const [reduced, setReduced] = useState(() => reducedMotionQuery()?.matches ?? false)

  useEffect(() => {
    const media = reducedMotionQuery()
    if (!media) return
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches)
    media.addEventListener?.('change', onChange)
    return () => media.removeEventListener?.('change', onChange)
  }, [])

  const still = choice ?? reduced
  const toggle = useCallback(() => {
    const next = !still
    setChoice(next)
    rememberStill(next)
  }, [still])

  return [still, toggle]
}

function savedStill(): boolean | null {
  try {
    const value = window.localStorage.getItem(STILL_KEY)
    if (value === 'on') return true
    if (value === 'off') return false
    return null
  } catch {
    return null
  }
}

function rememberStill(value: boolean) {
  try {
    window.localStorage.setItem(STILL_KEY, value ? 'on' : 'off')
  } catch {
    // Storage may be blocked; the choice still lasts for this visit.
  }
}

// Catalog dates are local to the Venue. Reading and writing them both as UTC keeps them unchanged.
const longDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date))

const clockTime = (takenAt: string) =>
  new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${takenAt}Z`))
