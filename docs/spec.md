# Hypnagogic: release one spec

The owner approved the original spec on 2026-12-24. The Photo page controls and Liquid light revisions are awaiting review. Capitalized terms such as Night, Rendition and Sleep are defined in [GLOSSARY.md](../GLOSSARY.md). The work is split into [tickets](issues/release-one/), and [the build plan](../plans/release-one.md) gives their order.

## Problem

Screens, the 2024 version, shows 20 vivid concert photos inside purple cards that compete with them. Year tabs put 18 of the 20 under one tab, titles are cut from filenames and come out wrong ("billy"), upload doesn't work, and a 27 MB video sits above everything. Another 50 to 75 newer photos are coming, which that design can't organize.

## Solution

Hypnagogic opens on one photo, and that photo lights the page. Its own colors pour off the edges and flow. Leave it alone and it falls asleep; touch it and it wakes. Photos are organized by the Night they were taken. A command on the owner's Mac prepares new photos, and the public site is static files with nothing to log in to.

## What visitors get

**Looking**

1. The site opens on the newest Night's Cover in Liquid light. The Photo is sharp and complete, never cropped.
2. Currents of color flow from the brightest parts of the Photo. Dark areas stay quieter. The light moves gently on its own, varying in direction, speed and scale. A pointer or finger stirs it locally, and the disturbance carries on briefly before settling.
3. Next and Previous work by swipe, arrow keys and visible buttons. A Night plays its Cover first, then its other Photos in the order taken. Next then moves back in time to the Night before it, and from the oldest Night returns to the newest.
4. Changing Photo melts one into the next in about two seconds. Pressing Next again during the melt skips ahead instead of queuing. The surrounding light blends continuously through both changes, with no visible restart or abrupt shift in color.
5. The title is the Artist, or the Event, or the Venue, in that order of preference. Venue, city, date and time taken sit beside it in plain type.
6. A Grey photo uses Borrowed light. The same currents flow around it while the Photo keeps its own colors.

**Room view**

7. One button or the `F` key opens Room view, using the browser's full screen where the device allows it. `Escape` or the same button returns to Liquid light on the same Photo.
8. Room view may crop the Photo to fill the display. Haze drifts, stage lamps glow and the crowd shifts gently as the visitor moves a pointer or finger. Faces and lasers stay readable, with no loss of detail from the glow.

**Sleep and Still**

9. After 20 seconds without input, the Photo and title melt over a few seconds. Every 12 seconds after that, the page Drifts to the next Photo, without adding to the browser's Back history. The light keeps flowing through Sleep, Drift and waking.
10. Any input wakes the page within half a second, on the Photo it is showing. That first input only wakes the page, except that a button pressed through assistive technology also does what it says.
11. The page never sleeps while the Night index is open, while a control is showing its keyboard focus ring, or while its tab is hidden. A button that was only clicked or tapped doesn't keep it awake.
12. Still stops all motion immediately, even during a melt, and prevents Sleep. Changing Photos in Still is an immediate swap. The choice is remembered. A device set to reduce motion starts in Still.

**Finding**

13. The Night index lists every Night by its Cover, grouped by year with links to jump between years. It is built to stay easy to scan at 100 Photos and to keep working at 300.
14. It can be filtered by Artist and by Venue. The filter is part of the link.
15. Opening a Night goes to its Cover. Going back returns to the same scroll position.

**Sharing**

16. Every Photo has a permanent link such as `/photo/phish-2024-04-21-2`. Sent in a message, it previews that Photo with its title, Venue and date.
17. Links survive edits. Correcting an Artist or date never changes an existing link.

### Photo page controls

Previous, Next, Still, Room view, Night index and Share belong together. The Photo and title draw the eye first. Controls use only black, white and colors from the Photo's light. They stay in place and usable through a melt. Touch targets are at least 44 pixels tall and clear of the title, notches and home bar.

Hover, press, keyboard focus and active choices are easy to distinguish. Still stays visible in both views and shows its state even after focus moves away. Controls recede during Sleep and return to full prominence within half a second on waking. Room view keeps the way out visible.

The Night index carries over the typography, spacing and focus treatment. Share opens the device's share menu where available. Otherwise it copies the Photo's link and confirms a successful copy visibly and to screen readers without moving focus.

## How photos get in

New Photos arrive in batches of up to 75, mostly as phone Originals named like `IMG_4312.HEIC`, so filenames can't supply details. Details are entered per Night, not per Photo.

1. **Upload Originals** to the private `originals` container, with any tool.
2. **`npm run photos:import`** finds Originals not yet in the Catalog and, for each:
   - reads the date and time taken, and proposes a Night using the 6 am rule. Different Venues on one date can be split in the Review sheet;
   - converts HEIC using macOS's built-in `sips`;
   - makes Renditions, then re-reads each one and stops if any location or device data survived;
   - works out its light: three main colors, where the brightest lamps are, and whether it is a Grey photo;
   - skips exact duplicates and videos, and reports each skip by name.
3. **`npm run photos:review`** opens the Review sheet at a localhost address. It shows new Photos grouped by proposed Night. The owner enters Venue, city, Event and Artist once per Night, overrides the Artist on single Photos, supplies missing dates, picks the Cover, writes or edits descriptions, and leaves out any Photo.
4. **`npm run photos:publish`** uploads Renditions, then updates the Catalog. It refuses to run while a Photo is missing a date, Venue or description.
5. The owner commits and pushes, and the site deploys.

Every step can be run again safely. An interrupted import or publish continues where it stopped, and nothing here deletes an Original.

## Catalog

One JSON file in the repo, checked against a schema by the tests and the build.

| Record | Fields |
| --- | --- |
| Night | `id`, `date`, `venue`, `city`, `event?`, `artist?`, `coverId` |
| Photo | `id`, `nightId`, `originalName`, `originalHash`, `takenAt?`, `artist?`, `description`, `width`, `height`, `renditions`, `light` |
| Light | `colors` (three), `lamp` (x, y), `grey`, `borrowFrom?` |

- `takenAt` is local time at the Venue, stored without a time zone.
- A Photo's `id` is its link. It is created at first publish and never changes.
- `borrowFrom` is set only by hand. Without it, the lender is worked out from the Catalog, because Photo ids don't exist at import and Nights can be rearranged.

**Renditions** are AVIF at 768, 1600 and 2880 pixels wide, never larger than the Original, plus one 1600 pixel JPEG for older browsers and one 1200 × 630 JPEG for link previews. AVIF is used because it can keep full color detail along laser edges, where ordinary JPEG and WebP settings smear saturated red and blue. File names include a content hash, so browsers can cache them for a year.

**Wide color.** 19 of the first 20 Photos are in Display P3, which holds stronger reds and greens than standard web color. Renditions keep P3, and `LightStage` draws in P3 where the browser supports it.

## Structure

| Part | Responsibility |
| --- | --- |
| `catalog/` | Schema, loading, ordering, Night grouping, titles, filters. Pure functions. |
| `light/` | `LightStage` and its shaders. The only code that touches WebGL. |
| `sleep/` | The Sleep, wake and Drift timing as a state machine with an injected clock. |
| `views/` | Liquid light page, Room view, Night index, Still. |
| `tools/photos/` | Import, Review sheet and publish. Never shipped to the site. |

`LightStage` takes a Photo, the Photo its light comes from, the element the Photo fills, a view (`liquid` or `room`), whether it is asleep, and a quality tier (`full`, `reduced` or `still`). It reports when it has drawn its first frame and when it has lost the GPU. Nothing else crosses that boundary.

**Stack:** React 19, TypeScript, Vite, plain CSS, Zod, Vitest and Playwright, as a static site on Vercel. Azure Blob Storage holds the pictures. The title font is Climate Crisis and all other text is Familjen Grotesk, both self-hosted.

## Quality bars

**Speed**

- The first Photo is visible within 2.5 seconds on a mid-range phone over 4G, before any light effect starts.
- First-load JavaScript is at most 120 KB compressed.
- Liquid light holds 60 frames per second on a recent phone. If it can't, it lowers effect resolution, then moves to the `reduced` tier. The Photo itself stays sharp.
- Only the current Photo and its two neighbors are loaded at full size. Drawing stops when the tab is hidden.

**Accessibility**

- WCAG 2.2 AA. Everything works by keyboard and with a screen reader, and focus is always visible.
- Text over moving light keeps a contrast of at least 4.5 to 1 on every published Photo, checked by an automated test.
- Nothing flashes more than three times a second.
- Titles melt visually only. Assistive technology always reads the normal text.

**Security and privacy**

- The site contains no secrets and no server code. The photo tools use the owner's own Azure sign-in.
- No published file contains location or device data.
- A content security policy allows pictures only from the Rendition container.
- The Review sheet listens on localhost only and is excluded from the production build.

## Testing

- Vitest covers `catalog/`, `sleep/`, the import rules and every view, using a fake `LightStage`.
- Import tests use small fixture files, including one with GPS data, one without a date, one taken at 1:58 am and one HEIC.
- Playwright checks the real `LightStage`: it draws, survives a lost GPU, stays readable, and Still shows no motion.
- How it looks is judged by the owner on a Vercel preview, on a computer and a phone. Tests don't replace that.
- Compare the complete control layouts in [06b](issues/release-one/06b-photo-page-controls.md). For [08b](issues/release-one/08b-bring-liquid-light-to-life.md), compare the same six Photos and include short recordings and frame rates from before and after the change in the pull request.

## Decided with the owner

Visitors only look. Photos light the page, with no fixed background or theme. Liquid light is the main view and Room view is full screen; the points-of-light idea is dropped. Feedback, Spring Boot, the banner video and the Material UI library are gone. The site is hosted on Vercel, in a public repo.

## Later, not now

Light that reacts to music, tilting a phone to move the scene, video clips, adding Photos from a phone, visitor uploads, accounts and comments.
