# 06: Move between Photos

**What to build:** Visitors travel through the collection by swiping, pressing arrow keys or using visible buttons. Each Photo melts into the next, title included, and has its own address.

**Spec:** Visitor requirements 1, 3 and 4

**Blocked by:** 03, 05

**Status:** ready-for-agent

- [X] The site opens on the newest Night's Cover.
- [X] Test-first: Next follows the order in requirement 3, Previous is its exact reverse, and both wrap around at the ends.
- [X] Swipe, arrow keys and buttons all work, and vertical swipes never change the Photo.
- [X] The melt takes about two seconds. Pressing Next during it skips ahead, and the title always matches the Photo.
- [X] The two neighboring Photos are loaded ahead of time, and nothing else is loaded at full size.
- [X] If the next Photo fails to load, the current one stays, with a message and a way to retry.
- [ ] Opening `/photo/<id>` directly shows that Photo on a Vercel preview. Moving between Photos updates the address without filling the Back history.
- [ ] Screen readers hear the new title once per change.
- [ ] If ticket 08 has landed, changing Photo in Still is an immediate swap. Covered by 08.
- [ ] **Owner:** the melt feels right.
