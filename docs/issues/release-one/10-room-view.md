# 10: Room view

**What to build:** One press puts the visitor inside the Photo. It fills the whole display, haze drifts through it, the stage lamps glow, and the crowd shifts gently as you move.

**Spec:** Visitor requirements 7, 8 and 12, [Photo page controls](../../spec.md#photo-page-controls), [06b](06b-photo-page-controls.md), [08b](08b-bring-liquid-light-to-life.md)

**Blocked by:** 06, 08, 08b

**Status:** ready-for-agent

- [ ] Opens with a visible button or `F`, and closes with the same button, `F` or `Escape`, returning to the same Photo with keyboard focus where it was.
- [ ] Uses the browser's full screen where available, and fills the page where it isn't, such as on iPhone.
- [ ] Leaving full screen by any other route also returns to Liquid light.
- [ ] Moving between Photos works exactly as it does in Liquid light.
- [ ] Room view uses the controls from 06b. Previous, Next, Still and the way out of Room view remain easy to find with or without browser full screen.
- [ ] The movement from 08b carries into Room view. Haze drifts slowly, glow stays close to the stage lamps and the crowd shifts gently in response to a pointer or finger.
- [ ] Glow never washes out detail that is visible in the Rendition, checked on the brightest Photo (`2024_meduza_radius`) and the darkest (`2019_panic_staugie`).
- [ ] The three-flash and text contrast checks from ticket 03 also pass here.
- [ ] In Still, Room view shows the Photo filling the display with no motion.
- [ ] If ticket 09 has landed, Sleep also works in Room view.
- [ ] `prototypes/` and its preview entry in `.claude/launch.json` are deleted, because both chosen looks have now been rebuilt.
- [ ] **Owner:** it looks right on a large display.
