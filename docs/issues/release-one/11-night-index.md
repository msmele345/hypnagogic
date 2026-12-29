# 11: Night index

**What to build:** A page showing every Night at a glance. Visitors scan Covers by year, narrow them to an Artist or Venue, open a Night, and come back to exactly where they were.

**Spec:** Visitor requirements 13, 14 and 15, [Photo page controls](../../spec.md#photo-page-controls), [06b](06b-photo-page-controls.md)

**Blocked by:** 06, 06b

**Status:** ready-for-agent

- [ ] Every Night appears once by its Cover, newest first, under its year, with its title, Venue, date and number of Photos.
- [ ] Links jump between years.
- [ ] Artist and Venue filters work together and are part of the address, so a filtered view can be shared or reloaded.
- [ ] Filtering by an Artist finds Nights where any Photo has that Artist.
- [ ] A filter with no matches says so and offers to clear it.
- [ ] Opening a Night goes to its Cover. Back returns to the same filters and scroll position.
- [ ] Tested with 300 made-up Photos: scrolling stays smooth, and only Covers near the screen load.
- [ ] The Photo page has a visible link to the Night index in the layout from 06b. Everything works by keyboard.
- [ ] The Night index carries through the typography, spacing and focus treatment from 06b. Opening a Cover returns to the familiar Photo page layout.
- [ ] The page never sleeps while the Night index is open (from 09).
- [ ] **Owner:** it is easy to find a Night you have in mind.
