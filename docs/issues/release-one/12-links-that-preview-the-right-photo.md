# 12: Links that preview the right Photo

**What to build:** Text someone a link to the Billy Strings Photo, and the message shows that Photo with its title, Venue and date before they tap it.

**Spec:** Visitor requirements 16 and 17, [Photo page controls](../../spec.md#photo-page-controls), [06b](06b-photo-page-controls.md), [ADR 0002](../../adr/0002-catalog-in-the-repo.md)

**Blocked by:** 06, 06b

**Status:** ready-for-agent

- [ ] The build writes one real page per Photo, with its own title, description and 1200 × 630 preview picture, all readable without running JavaScript.
- [ ] Adding a Photo to the Catalog adds its page with no other change.
- [ ] Share uses the layout from 06b and opens the device's share menu where there is one. Otherwise it copies the link to the current Photo.
- [ ] After a successful copy, a visible confirmation is announced to screen readers without moving focus or shifting the controls. A failed copy never reports success.
- [ ] The home page and Night index have their own previews.
- [ ] An unknown address returns a real "not found" response, on a helpful page that leads back to the Photos.
- [ ] A test fails if an `id` that was ever published disappears from the Catalog, unless it is on a list of deliberate removals.
- [ ] **Owner:** a link sent in Messages previews the right Photo.
