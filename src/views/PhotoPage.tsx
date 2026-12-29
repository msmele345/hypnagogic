import { flushSync } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { Catalog, Light, Photo } from '../catalog/parse.ts'
import { photoOrder, titleOf, type PhotoWithNight } from '../catalog/photos.ts'
import { renditionUrl } from '../catalog/rendition-url.ts'
import { LightStage, loadLight } from '../light/LightStage.tsx'
import { useSleep } from '../sleep/useSleep.ts'
import './PhotoPage.css'

/** One Photo turning into the next. Cancelling before the browser has captured the page keeps the old Photo. */
type Melt = { transition: ViewTransition; cancel: () => void }

export function PhotoPage({ catalog }: { catalog: Catalog }) {
  const [order] = useState(() => photoOrder(catalog))
  const [current, setCurrent] = useState(() => {
    const id = /^\/photo\/([^/]+)\/?$/.exec(location.pathname)?.[1]
    return (id && order.find(id)) || order.opening
  })
  const [changed, setChanged] = useState(false)
  const [wanted, setWanted] = useState(current)
  const [still, toggleStill] = useStill()
  // The Photo comes first. The light starts once one is showing, and stays from then on.
  const [lighting, setLighting] = useState(false)
  const startLighting = useCallback(() => setLighting(true), [])
  const photoBox = useRef<HTMLDivElement>(null)
  const swipe = useRef<React.Touch | undefined>(undefined)
  const activeMelt = useRef<Melt | null>(null)
  const previousButton = useRef<HTMLButtonElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const previous = order.move(current, -1)
  const next = order.move(current, 1)

  const stopMelt = useCallback(() => {
    activeMelt.current?.cancel()
    activeMelt.current?.transition.skipTransition()
    activeMelt.current = null
  }, [])

  const asleep = useSleep({
    still,
    shown: current,
    onDrift: () => setWanted(next),
    // The page wakes on the Photo it is showing, not one that Drift is still waiting for.
    onWake: () => {
      setWanted(current)
      stopMelt()
    },
  })
  // Drift doesn't interrupt screen readers. They hear where it got to once the page wakes.
  const [announced, setAnnounced] = useState(current)
  if (!asleep && announced !== current) setAnnounced(current)

  const trackMelt = useCallback((melt: Melt) => {
    activeMelt.current = melt
    const clear = () => {
      if (activeMelt.current === melt) activeMelt.current = null
    }
    melt.transition.finished?.then(clear, clear)
  }, [])

  useEffect(() => {
    if (still) stopMelt()
  }, [still, stopMelt])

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
      data-asleep={asleep || undefined}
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
      {/* Outside the articles, so a melt doesn't capture it and it carries on underneath. */}
      {lighting && <PageLight photo={current.photo} lightFrom={current.lightFrom} photoBox={photoBox} still={still} asleep={asleep} />}
      {[...new Set([current, previous, next])].map((entry) => (
        <PhotoArticle
          key={entry.photo.id}
          entry={entry}
          current={entry === current}
          wanted={entry === wanted}
          still={still}
          asleep={asleep}
          photoBox={photoBox}
          onShowing={startLighting}
          onReady={show}
          onMelt={trackMelt}
          onRetry={() => (entry === next ? nextButton : previousButton).current?.focus()}
        />
      ))}
      <div className="announcement" role="status" aria-atomic="true">
        {changed && announced === current && <span key={current.photo.id}>{titleOf(current.photo, current.night)}</span>}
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
            if (!still) stopMelt()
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

function ControlSymbol({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  )
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
  return <ControlSymbol path={direction === 'left' ? 'M21 12H3m7-7-7 7 7 7' : 'M3 12h18m-7-7 7 7-7 7'} />
}

function StillSymbol({ active }: { active: boolean }) {
  return <ControlSymbol path={active ? 'M5 13l4 4L19 7' : 'M9 5v14M15 5v14'} />
}

function PhotoArticle({ entry, current, wanted, still, asleep, photoBox, onShowing, onReady, onMelt, onRetry }: {
  entry: PhotoWithNight
  current: boolean
  wanted: boolean
  still: boolean
  asleep: boolean
  photoBox: RefObject<HTMLDivElement | null>
  onShowing: () => void
  onReady: (entry: PhotoWithNight) => void
  onMelt: (melt: Melt) => void
  onRetry: () => void
}) {
  const { photo, night } = entry
  const { avif, jpeg } = photo.renditions
  const width = fittedWidth(photo, '100vw - 2rem', 'max(100svh - 16rem, 55svh)')
  // The sizes attribute can't use env(). Reserve the home bar in the layout only.
  const sidewaysPhotoWidth = (homeBar: string) =>
    fittedWidth(photo, '55vw - 3.5rem', `100svh - 6.5rem - ${homeBar}`)
  const [load, setLoad] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (current && load === 'ready') onShowing()
  }, [current, load, onShowing])

  useEffect(() => {
    if (!wanted || current || load !== 'ready') return
    let cancelled = false
    const cancel = () => { cancelled = true }
    const change = () => {
      if (cancelled) return
      if (still || !document.startViewTransition) {
        onReady(entry)
        return
      }
      // Capture the old Photo and title together. A later request can overtake the capture.
      const transition = document.startViewTransition(() => {
        if (!cancelled) flushSync(() => onReady(entry))
      })
      onMelt({ transition, cancel })
    }
    // Asleep, the light draws the Photo, so the title waits for the light too.
    if (asleep) void loadLight(entry.photo, entry.lightFrom).then(change)
    else change()
    return cancel
  }, [wanted, current, load, still, asleep, entry, onReady, onMelt])

  return (
    <>
      <article
        hidden={!current}
        style={{ '--photo-width': width, '--sideways-width': sidewaysPhotoWidth('env(safe-area-inset-bottom)') } as CSSProperties}
      >
        <div className="photo-and-caption">
          <div className="photo" ref={current ? photoBox : undefined}>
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
      {wanted && !asleep && load === 'failed' && (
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

/** Until the light has drawn, and if it never can, the wash shows. */
function PageLight({ photo, lightFrom, photoBox, still, asleep }: {
  photo: Photo
  lightFrom: Photo
  photoBox: RefObject<HTMLElement | null>
  still: boolean
  asleep: boolean
}) {
  const [lit, setLit] = useState(false)
  if (still && lit) setLit(false)
  const showing = !still && lit
  return (
    <div className="light" data-lit={showing || undefined} style={{ opacity: showing ? 1 : 0 }}>
      <LightStage
        photo={photo}
        lightFrom={lightFrom}
        photoBox={photoBox}
        view="liquid"
        asleep={asleep}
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
