# 09: Sleep, wake and Drift

**What to build:** Leave the page alone and it falls asleep. The Photo and its title melt together, then the page Drifts slowly from Photo to Photo. Touch anything and it snaps awake.

**Spec:** Visitor requirements 2, 4 and 9–12, [Photo page controls](../../spec.md#photo-page-controls), [06b](06b-photo-page-controls.md), [08b](08b-bring-liquid-light-to-life.md)

**Blocked by:** 06, 08, 08b

**Status:** in-review

- [x] Test-first with a fake clock: Sleep starts after 20 seconds without input, Drift moves every 12 seconds, and Drift follows the same order as Next.
- [x] Test-first: every exception in requirement 11 prevents Sleep, and a button that was only clicked or tapped doesn't. (The Night index doesn't exist yet, so its part is covered by 11.)
- [x] Any input wakes the page within half a second, on the Photo it is showing.
- [x] Controls recede during Sleep as designed in 06b. Still stays visible. On waking, the controls regain full prominence within the same half second, in their original positions.
- [x] The input that wakes the page does nothing else, whether it is a tap, click, key or swipe.
- [x] A button pressed through assistive technology wakes the page and does what it says. (Added by the owner in review.)
- [x] The title melts with the Photo, and screen readers still read it normally and aren't interrupted by Drift.
- [x] Liquid light keeps flowing as the page falls asleep, through each change of Photo during Drift and on waking. There is no sudden change in brightness or visible restart.
- [x] Drift adds nothing to the Back history, and the address matches the Photo on waking.
- [x] If the next Photo hasn't loaded, Drift waits rather than showing a gap.
- [x] The page never sleeps in Still.
- [ ] If ticket 10 has landed, Sleep also works in Room view. (Covered by 10.)
- [x] **Owner:** the 20 and 12 second timings feel right.
