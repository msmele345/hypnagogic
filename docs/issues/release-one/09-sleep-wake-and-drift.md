# 09: Sleep, wake and Drift

**What to build:** Leave the page alone and it falls asleep. The Photo and its title melt together, then the page Drifts slowly from Photo to Photo. Touch anything and it snaps awake.

**Spec:** Visitor requirements 2, 4 and 9–12, [Photo page controls](../../spec.md#photo-page-controls), [06b](06b-photo-page-controls.md), [08b](08b-bring-liquid-light-to-life.md)

**Blocked by:** 06, 08, 08b

**Status:** ready-for-agent

- [ ] Test-first with a fake clock: Sleep starts after 20 seconds without input, Drift moves every 12 seconds, and Drift follows the same order as Next.
- [ ] Test-first: every exception in requirement 11 prevents Sleep, and a button that was only clicked or tapped doesn't.
- [ ] Any input wakes the page within half a second, on the Photo it is showing.
- [ ] Controls recede during Sleep as designed in 06b. Still stays visible. On waking, the controls regain full prominence within the same half second, in their original positions.
- [ ] The input that wakes the page does nothing else, whether it is a tap, click, key or swipe.
- [ ] The title melts with the Photo, and screen readers still read it normally and aren't interrupted by Drift.
- [ ] Liquid light keeps flowing as the page falls asleep, through each change of Photo during Drift and on waking. There is no sudden change in brightness or visible restart.
- [ ] Drift adds nothing to the Back history, and the address matches the Photo on waking.
- [ ] If the next Photo hasn't loaded, Drift waits rather than showing a gap.
- [ ] The page never sleeps in Still.
- [ ] If ticket 10 has landed, Sleep also works in Room view.
- [ ] **Owner:** the 20 and 12 second timings feel right.
