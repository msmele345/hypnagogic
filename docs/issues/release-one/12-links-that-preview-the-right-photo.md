# 12: Links that preview the right Photo

**What to build:** Text someone a link to the Billy Strings Photo, and the message shows that Photo with its title, Venue and date before they tap it.

**Spec:** Visitor requirements 16 and 17, [ADR 0002](../../adr/0002-catalog-in-the-repo.md)

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] The build writes one real page per Photo, with its own title, description and 1200 × 630 preview picture, all readable without running JavaScript.
- [ ] Adding a Photo to the Catalog adds its page with no other change.
- [ ] A Share button uses the device's share menu where there is one, and copies the link where there isn't.
- [ ] The home page and Night index have their own previews.
- [ ] An unknown address returns a real "not found" response, on a helpful page that leads back to the Photos.
- [ ] A test fails if an `id` that was ever published disappears from the Catalog, unless it is on a list of deliberate removals.
- [ ] **Owner:** a link sent in Messages previews the right Photo.
