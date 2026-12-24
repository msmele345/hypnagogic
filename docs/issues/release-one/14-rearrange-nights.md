# 14: Rearrange Nights

**What to build:** The import can only guess Nights from the clock. When it guesses wrong, such as an afternoon festival and a late club show on the same date, the owner fixes it in the Review sheet.

**Spec:** [How photos get in](../../spec.md#how-photos-get-in), steps 2 and 3

**Blocked by:** 13

**Status:** ready-for-agent

- [ ] A Night can be split in two, and two Nights can be merged.
- [ ] One or several Photos can be moved to another Night.
- [ ] After any change, each Night still has exactly one Cover, and a Night left with no Photos disappears.
- [ ] Two Nights can share a date when their Venues differ, and both appear correctly in Next order.
- [ ] The last change can be undone.
- [ ] Rearranging published Photos never changes their links.
- [ ] A later import doesn't undo any arrangement the owner made.
