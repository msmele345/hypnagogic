# 15: Swap in full-size Originals

**What to build:** The first 20 Photos are small copies. When the owner uploads the full-size version of one, the site shows the sharper picture at the same link, with the same details.

**Spec:** [How photos get in](../../spec.md#how-photos-get-in); visitor requirement 17

**Blocked by:** 13

**Status:** ready-for-agent

- [ ] Import recognizes a larger Original with the same date and time taken as a published Photo, and proposes a swap instead of a new Photo.
- [ ] The Review sheet shows both side by side, and nothing is swapped until the owner confirms.
- [ ] Two Photos taken in the same second are never confused without the owner choosing.
- [ ] A Photo without a date, such as `2019_panic_staugie`, can be matched by hand.
- [ ] After a swap, the link, Artist, description and Cover choice are unchanged, and the Renditions and light are remade.
- [ ] The smaller Original is kept and isn't proposed again.
- [ ] Visitors who have the old picture cached get the new one on their next visit.
