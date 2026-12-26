# 08: Still

**What to build:** Anyone who doesn't want motion can stop all of it with one visible button. The page stays beautiful: a sharp Photo on a motionless wash of its own colors.

**Spec:** Visitor requirement 12, [Photo page controls](../../spec.md#photo-page-controls), [Accessibility](../../spec.md#quality-bars), [06b](06b-photo-page-controls.md)

**Blocked by:** 03, 06b

**Status:** ready-for-agent

- [ ] A Still button is always visible on the Photo page, works by keyboard, and tells assistive technology whether it is on.
- [ ] Still uses the layout from 06b. Its active state remains clear after focus moves away and after changing Photos, without relying on color alone.
- [ ] Turning it on stops all motion immediately. Turning it off resumes without reloading the page.
- [ ] The choice is remembered. If the browser blocks storage, it lasts for the visit and nothing breaks.
- [ ] A device set to reduce motion starts in Still. Once a visitor has chosen, their choice wins.
- [ ] No frames are drawn in Still, so it also saves battery.
- [ ] Changing Photo in Still is an immediate swap.
- [ ] A browser test compares two screenshots taken seconds apart in Still and finds them identical.
