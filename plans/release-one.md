# Release one: build plan

The order of work for [docs/spec.md](../docs/spec.md). What each step must achieve is in its ticket, under [docs/issues/release-one/](../docs/issues/release-one/). How tickets work is in [docs/agents/issue-tracker.md](../docs/agents/issue-tracker.md).

## Order

The rows show the build order. Each ticket can start as soon as its own blockers are done, even if other work in an earlier row is still open.

| Step | Tickets | Where that leaves the site |
| --- | --- | --- |
| 1 | 01 Repo and storage | Everything has a home |
| 2 | 02 One Photo on the internet | A real Photo on a preview address |
| 3 | 03 Liquid light, 04 Import a batch into Nights | One Photo is alive, and 20 are sorted |
| 4 | 05 Publish the first 13 Nights | All 20 Photos are published |
| 5 | 06 Move between Photos, 07 Borrowed light, 13 Review sheet | Visitors can explore all 13 Nights, including the Grey photos |
| 6 | [06b Photo page controls](../docs/issues/release-one/06b-photo-page-controls.md), 14 Rearrange Nights, 15 Swap in full-size Originals | Previous and Next use the chosen layout for the full set of controls |
| 7 | 08 Still, 11 Night index, 12 Links | Visitors can stop motion, find a Night and share a Photo |
| 8 | [08b Bring Liquid light to life](../docs/issues/release-one/08b-bring-liquid-light-to-life.md) | The light follows the stage lamps and flows through each melt |
| 9 | 09 Sleep, wake and Drift, 10 Room view | The controls and light carry through Sleep and Room view |
| 10 | 16 Publish the new Photos, 17 Every screen shape, 18 Slow devices and lost GPU | The full collection, on every device |
| 11 | 19 Measure and fix | Proven against every quality bar |
| 12 | 20 Launch | Live |

03 and 04 both build on 02 but touch different code, so they are the best pair to run in parallel.

## Design reviews

- **06b, after 06.** Compare at least two layouts with all six controls on a computer and phone. The owner reviews the chosen design on a Vercel preview. Only Previous and Next ship in 06b. Still, Night index and Share can follow independently in 08, 11 and 12.
- **08b, after 06, 07 and 08.** The owner compares Liquid light on the same six Photos before and after the change on a computer and phone. Recordings show how the light moves and frame rates show the cost. Sleep and Room view build on both reviews in 09 and 10.

## The first 13 Nights

Dates come from the files. Everything else is a guess from the filename, for the owner to correct in ticket 05.

| Night of | Photos (`.jpg`) | Guess |
| --- | --- | --- |
| 2019, date unknown | `2019_panic_staugie` | Panic, St. Augustine |
| 2023-10-21 | `2023_panic_milwaukee` | Panic, Milwaukee |
| 2024-04-21 | `2024_phishAtTheSphere`, `2024_phish_sphere`, `2024_phish-2` (Grey) | Phish, Sphere |
| 2024-05-24 | `2024_billy_strings` | Billy Strings, venue unknown |
| 2024-06-29 | `2024_boiler_room` | Boiler Room event, venue unknown |
| 2024-08-03 | `2024_lolla1`, `2024_lolla2` | Lollapalooza, artist unknown |
| 2024-08-29 | `2024_biscuits_thalia`, `2024_biscuits_thalia2` | Biscuits, Thalia |
| 2024-08-30 | `2024_arcEllrow`, `2024_arc_main` | Arc, Elrow and main stages |
| 2024-09-01 | `2024_arc_expansions2` (Grey), `2024_arc_expansions`, `2024_arc` | Arc, Expansions stage |
| 2024-09-27 | `2024_vintage_culture` | Vintage Culture, venue unknown |
| 2024-10-25 | `2024_chrisStussyRoundHouse` (taken 12:51 am) | Chris Stussy, Round House |
| 2024-11-09 | `2024_909Radius` | 909, Radius |
| 2024-12-29 | `2024_meduza_radius` (taken 1:58 am) | Meduza, Radius |

## Found along the way

Anything noticed during one ticket that belongs to another, one line each.

- 15: `photos:add` recognizes a Photo by its Original's hash, so a full-size replacement under the same name would become a second Photo with a new link.
- 04: only `2024_phish-2` and `2024_arc_expansions2` come out Grey when all 20 Originals are read, matching the table above.
- 05: Renditions keep the name the import gave them, after their Original's hash, so correcting an Artist before publishing leaves no strays in the container. Only the first Photo's are named after its `id`.
- 13: the Draft keeps its entry for a Photo after it is published, and publish ignores it. Until the Review sheet exists, correct a published Photo in `catalog.json`.
- 19: the light loads its own small Rendition only when a Photo is shown, so on a slow connection the last Photo's colors stay until it arrives. Loading the neighbors' ahead would fix it.
- 19: holding an arrow key changes the Photo about five times a second. The light can't flash at that speed, but nothing limits the Photo itself.
- 18: when the next Photo fails to load, Drift stays where it is until someone wakes the page and presses Retry. A page left running overnight could retry by itself.
