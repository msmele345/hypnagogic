import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { startSleep, type Clock, type Sleep } from './sleep.ts'

const pageClock: Clock = {
  after(seconds, then) {
    const timer = setTimeout(then, seconds * 1000)
    return () => clearTimeout(timer)
  },
}

/** The events that make up every press, swipe, scroll and key, so none of what woke the page gets through. */
const INPUTS = [
  'pointermove', 'pointerdown', 'pointerup', 'pointercancel',
  'touchstart', 'touchmove', 'touchend', 'touchcancel',
  'mousedown', 'mouseup', 'click', 'auxclick', 'contextmenu', 'wheel',
  'keydown', 'keyup',
] as const

/** Milliseconds without a wheel event before the next one is a new scroll. A trackpad sends them for a while. */
const SCROLL_GAP = 200

/** Whether this event starts something new. The rest carry on with a press, swipe, scroll or held key. */
function startsInput(event: Event, sinceWheel: number): boolean {
  if (event instanceof WheelEvent) return sinceWheel > SCROLL_GAP
  if (event instanceof KeyboardEvent) return event.type === 'keydown' && !event.repeat
  if (!(event instanceof PointerEvent)) return false
  if (event.type === 'pointerdown') return event.isPrimary
  return event.type === 'pointermove' && event.buttons === 0
}

/**
 * A click that counts no presses, as assistive technology sends. It has no pointer events before it, and was
 * aimed at a control by name, by someone who may not know that the page is asleep.
 */
const isAssistivePress = (event: Event) => event.type === 'click' && (event as MouseEvent).detail === 0

/**
 * Tells `sleep` about all input, and keeps the whole of the one that wakes the page from doing anything else.
 * An assistive press still works.
 */
function followInput(sleep: Sleep, signal: AbortSignal) {
  /** What woke the page is still going on, such as a tap whose click is yet to come. */
  let waking = false
  let last = ''
  let lastWheel = -Infinity

  const follow = (event: MouseEvent | TouchEvent | KeyboardEvent) => {
    if (event.type === 'pointermove') {
      // Some browsers send one when the page changes under a mouse that is resting.
      const { screenX, screenY } = event as PointerEvent
      const at = `${screenX} ${screenY}`
      if (at === last) return
      last = at
    }
    const starts = startsInput(event, event.timeStamp - lastWheel)
    if (event.type === 'wheel') lastWheel = event.timeStamp
    const woke = sleep.input()
    waking = !isAssistivePress(event) && (woke || (waking && !starts))
    if (!waking) return
    event.stopImmediatePropagation()
    // The page has no shortcuts with these keys, but the browser does.
    if (!event.ctrlKey && !event.metaKey && !event.altKey) event.preventDefault()
    // Nothing follows these that the page would act on.
    if (event.type === 'click' || event.type === 'keyup') waking = false
  }
  for (const type of INPUTS) window.addEventListener(type, follow, { capture: true, passive: false, signal })
}

/** Whether a control is showing its keyboard focus ring. One that was only clicked or tapped shows none. */
const focusRing = () => document.querySelector(':focus-visible') !== null

/** Whether the page is asleep. It never is in Still, with a keyboard focus ring showing or in a hidden tab. */
export function useSleep({ still, shown, onDrift, onWake }: {
  still: boolean
  /** What is on the page. During Drift, a change starts its time. */
  shown: unknown
  /** Time to show the next Photo. */
  onDrift: () => void
  onWake: () => void
}): boolean {
  const [asleep, setAsleep] = useState(false)
  const sleep = useRef<Sleep | undefined>(undefined)
  const prevented = useEffectEvent(() => still || document.hidden || focusRing())
  const drift = useEffectEvent(onDrift)
  const wake = useEffectEvent(onWake)

  useEffect(() => {
    const started = startSleep({
      clock: pageClock,
      prevented: () => prevented(),
      onChange: (asleep) => {
        setAsleep(asleep)
        if (!asleep) wake()
      },
      onDrift: () => drift(),
    })
    sleep.current = started
    const leaving = new AbortController()
    followInput(started, leaving.signal)
    // Not input, but Sleep can't carry on through them.
    document.addEventListener('visibilitychange', () => started.input(), { signal: leaving.signal })
    document.addEventListener('focusin', () => focusRing() && started.input(), { signal: leaving.signal })
    return () => {
      leaving.abort()
      started.stop()
    }
  }, [])

  useEffect(() => sleep.current?.shown(), [shown])
  useEffect(() => void sleep.current?.input(), [still])

  return asleep
}
