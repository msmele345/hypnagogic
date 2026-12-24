# Issue tracker: Markdown in this repo

Tickets are markdown files, not GitHub issues.

- **Tickets:** `docs/issues/<track>/NN-slug.md`. Release one is the `release-one` track. Numbers follow dependency order, and a letter (`06b`) marks a ticket added in between.
- **Spec:** `docs/spec.md`.
- **Order and map:** `plans/release-one.md`.

## Choosing a ticket

Work the **frontier**: any ticket whose blockers all have the status `done`. Lowest number first, unless the owner names one.

## Finding the ticket behind a change

- **From a branch:** `feat/06-move-between-photos` is ticket `06`.
- **From a commit or pull request:** the title starts with the ticket number, as in `feat: 06 move between photos`, and the pull request links the ticket.

## Ticket format

- `**What to build:**` the behavior, from the visitor's or owner's side.
- `**Spec:**` the parts of the spec and decision records to read first.
- `**Blocked by:**` the tickets that must be `done` first.
- `**Status:**` `ready-for-agent`, `in-review` or `done`.
- Acceptance criteria as checkboxes. Those starting with **Owner** are the owner's to tick.

## Changing status

- Opening a pull request sets `in-review`.
- `done` means it is merged and every box is ticked, including the **Owner** ones.
- "If ticket NN has landed" criteria belong to whichever of the two tickets merges second. The first one marks its copy "covered by NN".

## When a skill says

- **"Publish to the issue tracker":** write one file per ticket to `docs/issues/<track>/`, blockers first, with status `ready-for-agent`.
- **"Fetch the ticket":** read the file, then the parts of the spec it links.
- **"Comment on the issue":** add it under a `## Comments` heading at the end of the ticket.
