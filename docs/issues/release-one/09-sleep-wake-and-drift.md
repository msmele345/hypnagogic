# 09: Sleep, wake and Drift

**What to build:** Leave the page alone and it falls asleep. The Photo and its title melt together, then the page Drifts slowly from Photo to Photo. Touch anything and it snaps awake.

**Spec:** Visitor requirements 9, 10 and 11

**Blocked by:** 06, 08

**Status:** ready-for-agent

- [ ] Test-first with a fake clock: Sleep starts after 20 seconds without input, Drift moves every 12 seconds, and Drift follows the same order as Next.
- [ ] Test-first: every exception in requirement 11 prevents Sleep, and a button that was only clicked or tapped doesn't.
- [ ] Any input wakes the page within half a second, on the Photo it is showing.
- [ ] The input that wakes the page does nothing else, whether it is a tap, click, key or swipe.
- [ ] The title melts with the Photo, and screen readers still read it normally and aren't interrupted by Drift.
- [ ] Drift adds nothing to the Back history, and the address matches the Photo on waking.
- [ ] If the next Photo hasn't loaded, Drift waits rather than showing a gap.
- [ ] The page never sleeps in Still.
- [ ] If ticket 10 has landed, Sleep also works in Room view.
- [ ] **Owner:** the 20 and 12 second timings feel right.
