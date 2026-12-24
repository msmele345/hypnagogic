# 02: One Photo on the internet

**What to build:** Open a Vercel preview and see one real Photo, sharp and complete on black, with its title, Venue and date. It got there the way every later Photo will: a command read the Original, made clean Renditions, and recorded it in the Catalog. There is no light effect yet.

Use `2024_biscuits_thalia.jpg`. Its thin, saturated lasers are the hardest test of picture quality.

**Spec:** Visitor requirement 5, [How photos get in](../../spec.md#how-photos-get-in), [Catalog](../../spec.md#catalog), [ADR 0002](../../adr/0002-catalog-in-the-repo.md)

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The app uses the stack named in the spec, and every pull request runs types, tests and build, and gets a Vercel preview.
- [ ] A command prepares one named Original: every Rendition size in the spec, never larger than the Original, with Display P3 color kept.
- [ ] The same command records the Photo's light: three main colors, where the brightest lamps are, and whether it is a Grey photo.
- [ ] Test-first: an Original containing GPS and device data produces Renditions with neither, and the command stops if any survives.
- [ ] A Catalog with a missing or malformed field fails the tests and the build, naming the field.
- [ ] The Photo is never cropped, its space is reserved before it loads, and its description is available to screen readers.
- [ ] The title uses Climate Crisis, all other text uses Familjen Grotesk, and both fonts are served by the site itself.
- [ ] The content security policy allows pictures only from the Rendition container.
- [ ] The build fails if first-load JavaScript passes 120 KB compressed.
- [ ] **Owner:** the Artist, Venue and city are correct.
