# 07: Borrowed light

**What to build:** A Grey photo no longer looks flat. It glows with color from a more vivid Photo of the same Night, as if the rest of that Night's lights were still on around it.

**Spec:** Visitor requirement 6

**Blocked by:** 03, 05

**Status:** in-review

- [x] Test-first: a Grey photo borrows from the most colorful Photo of its Night, or of the nearest Night by date when its own has none, and never from another Grey photo.
- [x] A lender chosen by hand in the Catalog wins, and naming one that doesn't exist fails the build.
- [x] `2024_phish-2` and `2024_arc_expansions2` each borrow from their own Night.
- [x] The Grey photo itself is never tinted. Only the light around it changes.
- [x] Borrowed light also appears in the motionless wash used by Still and by browsers without WebGL2.
- [ ] **Owner:** both Grey photos look like they belong.
