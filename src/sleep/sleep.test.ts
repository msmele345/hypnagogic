import { expect, test } from 'vitest'
import { startSleep } from './sleep.ts'

/** Time passes only when a test says so. */
function fakeClock() {
  type Timer = { at: number; run: () => void }
  const timers = new Set<Timer>()
  let now = 0
  return {
    after(seconds: number, run: () => void) {
      const timer = { at: now + seconds, run }
      timers.add(timer)
      return () => void timers.delete(timer)
    },
    pass(seconds: number) {
      const end = now + seconds
      for (;;) {
        const [next] = [...timers].filter(({ at }) => at <= end).sort((a, b) => a.at - b.at)
        if (!next) break
        timers.delete(next)
        now = next.at
        next.run()
      }
      now = end
    },
  }
}

/** A page that shows the next Photo as soon as Drift asks, unless `loaded` is false. */
function page() {
  const clock = fakeClock()
  const state = { asleep: false, photo: 0, loaded: true, prevented: false }
  const sleep = startSleep({
    clock,
    prevented: () => state.prevented,
    onChange: (asleep) => (state.asleep = asleep),
    onDrift: () => state.loaded && show(),
  })
  const show = () => {
    state.photo += 1
    sleep.shown()
  }
  return { ...clock, state, sleep, show }
}

test('falls asleep after 20 seconds without input', () => {
  const { pass, state } = page()
  pass(19.9)
  expect(state.asleep).toBe(false)
  pass(0.1)
  expect(state.asleep).toBe(true)
})

test('input starts the 20 seconds again', () => {
  const { pass, sleep, state } = page()
  pass(15)
  expect(sleep.input()).toBe(false)
  pass(19.9)
  expect(state.asleep).toBe(false)
  pass(0.1)
  expect(state.asleep).toBe(true)
})

test('any input wakes the page, and says that it did', () => {
  const { pass, sleep, state } = page()
  pass(20)
  expect(sleep.input()).toBe(true)
  expect(state.asleep).toBe(false)
  expect(sleep.input()).toBe(false)
  pass(20)
  expect(state.asleep).toBe(true)
})

test('Drifts to the next Photo every 12 seconds, until the page wakes', () => {
  const { pass, sleep, state } = page()
  pass(20 + 11.9)
  expect(state.photo).toBe(0)
  pass(0.1)
  expect(state.photo).toBe(1)
  pass(12)
  expect(state.photo).toBe(2)
  pass(6)
  sleep.input()
  pass(19)
  expect(state.photo).toBe(2)
})

test('every Photo gets its 12 seconds, even one that took a while to load', () => {
  const { pass, show, state } = page()
  state.loaded = false
  pass(20 + 12 + 30)
  expect(state.photo).toBe(0)
  state.loaded = true
  show()
  pass(11.9)
  expect(state.photo).toBe(1)
  pass(0.1)
  expect(state.photo).toBe(2)
})

test('a new Photo while awake is not input, so it does not put off Sleep', () => {
  const { pass, show, state } = page()
  pass(15)
  show()
  pass(5)
  expect(state.asleep).toBe(true)
})

test('never falls asleep while it is prevented, and does within 20 seconds once it is not', () => {
  const { pass, state } = page()
  state.prevented = true
  pass(300)
  expect(state.asleep).toBe(false)
  state.prevented = false
  pass(20)
  expect(state.asleep).toBe(true)
})

test('does nothing more once stopped, awake or asleep', () => {
  const awake = page()
  awake.sleep.stop()
  awake.pass(60)
  expect(awake.state.asleep).toBe(false)
  const asleep = page()
  asleep.pass(20)
  asleep.sleep.stop()
  asleep.pass(60)
  expect(asleep.state.photo).toBe(0)
})
