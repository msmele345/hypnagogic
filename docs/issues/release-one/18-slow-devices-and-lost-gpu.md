# 18: Slow devices and lost GPU

**What to build:** An old laptop or a hot phone still gets a smooth, good-looking page. The light gets simpler before it ever stutters, and the Photo stays sharp throughout.

**Spec:** [Speed](../../spec.md#quality-bars), [Structure](../../spec.md#structure)

**Blocked by:** 10

**Status:** ready-for-agent

- [ ] Test-first: when frames run slow for a sustained time, effect resolution drops first, then the `reduced` tier starts. One slow moment changes nothing.
- [ ] The tier doesn't bounce up and down.
- [ ] The Photo's own sharpness never changes.
- [ ] If the browser takes the GPU away, the page falls back to the motionless wash at once and returns to light when it can. After repeated losses, it stays on the wash.
- [ ] Moving through 100 Photos doesn't steadily increase memory use.
- [ ] Applies to both Liquid light and Room view.
- [ ] **Owner:** five minutes on your own phone without noticeable heat or stutter.
