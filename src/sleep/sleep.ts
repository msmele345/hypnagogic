/** Seconds without input before the page falls asleep. */
const UNTIL_SLEEP = 20
/** Seconds that Drift stays on each Photo. */
const EACH_PHOTO = 12

export type Clock = {
  /** Calls `then` once, after this many seconds. Returns a way to cancel it. */
  after(seconds: number, then: () => void): () => void
}

export type Sleep = {
  /** The visitor did something, or Sleep can't carry on. Returns whether it woke the page, and so should do nothing else. */
  input(): boolean
  /** Another Photo is on the page. During Drift, its time starts now. */
  shown(): void
  stop(): void
}

/** Decides when the page falls asleep, wakes and Drifts. It starts awake. */
export function startSleep({ clock, prevented, onChange, onDrift }: {
  clock: Clock
  /** Asked when the page would fall asleep. If something prevents it, the page waits as long again. */
  prevented: () => boolean
  onChange: (asleep: boolean) => void
  /** Time for the next Photo. Isn't called again until `shown`, so Drift waits for one that is loading. */
  onDrift: () => void
}): Sleep {
  let asleep = false
  /** Only one thing is ever due: falling asleep, or the next Photo. */
  let cancel = () => {}
  const next = (seconds: number, then: () => void) => {
    cancel()
    cancel = clock.after(seconds, then)
  }

  const stayAwake = () => next(UNTIL_SLEEP, () => (prevented() ? stayAwake() : fallAsleep()))
  const stayOnPhoto = () => next(EACH_PHOTO, onDrift)
  const fallAsleep = () => {
    asleep = true
    stayOnPhoto()
    onChange(true)
  }
  stayAwake()

  return {
    input() {
      const woke = asleep
      asleep = false
      stayAwake()
      if (woke) onChange(false)
      return woke
    },
    shown() {
      if (asleep) stayOnPhoto()
    },
    stop: () => cancel(),
  }
}
