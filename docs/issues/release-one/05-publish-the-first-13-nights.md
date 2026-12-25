# 05: Publish the first 13 Nights

**What to build:** All 20 Photos become part of the site with correct details. The owner runs one publish command, commits and pushes, and the Catalog and its pictures are live together.

**Spec:** [How photos get in](../../spec.md#how-photos-get-in), steps 4 and 5; visitor requirement 17

**Blocked by:** 04

**Status:** ready-for-agent

- [X] Publish refuses to run while a Photo is missing a date, Venue or description, and names each gap.
- [X] Renditions are uploaded and checked before the Catalog changes, so the Catalog never points at a missing picture.
- [X] An interrupted publish finishes correctly when run again, and publishing twice changes nothing.
- [X] Each Photo gets a permanent `id` at first publish. Test-first: correcting its Artist, Venue or date later keeps that `id`.
- [X] Renditions are served with a one-year browser cache.
- [X] Draft descriptions are written for all 20 Photos by looking at each one.
- [ ] **Owner:** Artists, Events, Venues and cities are corrected, the 2019 date is supplied, and a Cover is chosen for each Night.
- [ ] All 20 Photos open from the Rendition container on a Vercel preview.
