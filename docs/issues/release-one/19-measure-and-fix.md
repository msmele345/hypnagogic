# 19: Measure and fix

**What to build:** Proof that the finished site meets every quality bar with the real collection, and fixes for anything that doesn't.

**Spec:** [Quality bars](../../spec.md#quality-bars), all of it

**Blocked by:** 07, 09, 12, 16, 17, 18

**Status:** ready-for-agent

- [ ] On a mid-range phone profile over 4G, the first Photo is visible within 2.5 seconds. Result recorded.
- [ ] First-load JavaScript is at most 120 KB compressed. Result recorded.
- [ ] Liquid light holds 60 frames per second on a recent phone. Device and result recorded.
- [ ] Text contrast is at least 4.5 to 1 over the light of every published Photo.
- [ ] No published Photo flashes more than three times a second in either view.
- [ ] An automated accessibility check passes on every page, followed by a full pass by keyboard and with VoiceOver.
- [ ] Current Chrome, Safari and Firefox all work, including without Display P3 and without AVIF.
- [ ] No secret, Original link or Review sheet code is in the production build.
- [ ] Every miss is fixed here, or accepted by the **Owner** in writing in the pull request.
