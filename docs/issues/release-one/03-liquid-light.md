# 03: Liquid light

**What to build:** The Photo comes alive. Its own colors pour off its edges and flow through the page like ink, and moving a pointer or finger stirs them. The Photo itself stays sharp.

The prototype in `prototypes/` shows the intended look. Rebuild it as tested code and import nothing from it.

**Spec:** Visitor requirements 1 and 2, [Structure](../../spec.md#structure), [ADR 0001](../../adr/0001-one-hand-written-light-stage.md)

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] `LightStage` is the only code that touches WebGL and has the inputs and reports listed in the spec. Everything above it is tested with a fake.
- [ ] The Photo appears as a normal image first, then the light takes over with no visible jump in position, size or color.
- [ ] Every color in the light comes from the Photo.
- [ ] The light is drawn in Display P3 where the browser supports it, and looks correct where it doesn't.
- [ ] Without WebGL2, the page shows the sharp Photo on a motionless wash of its three main colors.
- [ ] Drawing stops while the tab is hidden and resumes without a jump.
- [ ] A browser test proves the real `LightStage` draws, that brightness never flashes more than three times a second, and that text keeps a contrast of at least 4.5 to 1.
- [ ] **Owner:** on your computer and phone, it looks at least as good as the prototype.
