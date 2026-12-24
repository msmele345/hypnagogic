# Hypnagogic

A gallery of the owner's concert photos where the photo on screen lights the page. React 19 and TypeScript static site on Vercel, with pictures in Azure Blob Storage.

## Read before working

- `docs/issues/release-one/`: the tickets. Start here to find the next piece of work.
- `docs/agents/issue-tracker.md`: read before choosing a ticket or changing its status.
- `docs/spec.md`: the behavior and quality bars. Read the sections your ticket links.
- `plans/release-one.md`: read for the overall order, or for details of the first 13 Nights.
- `GLOSSARY.md`: the only names to use for types, UI text, tests and commits. Add or change a term in the same change that needs it.
- `docs/adr/`: read before changing `LightStage`, where the Catalog lives, or who can read a storage container.

## Working rules

1. Test-first for features and bug fixes, using the `/tdd` skill. Shader looks are the exception: test that `LightStage` draws, then get the owner's eye on a Vercel preview.
2. Tick an acceptance criterion only after verifying it, and put the evidence in the pull request. Leave **Owner** items for the owner.
3. Stay inside the current ticket. Log anything else you notice at the bottom of the plan under "Found along the way".

## Things the code won't tell you

- **The photo is the design.** Every color on the page comes from the Photo on screen, or is black or white. A fixed accent color is a bug.
- **This repo is public.** Commit only Catalog details and links to Renditions. Originals, their GPS data, keys and account settings stay out of commits, issues and pull requests.
- **Originals are irreplaceable.** Tools read them and never modify, overwrite or delete them.
- **Links are permanent.** A Photo's `id` stays the same through every edit, because people have shared it.
- **Moving light can cause seizures.** Keep brightness changes slow and under three flashes a second, and make every motion obey Still.
- **`prototypes/` is throwaway.** It shows the intended look. Rebuild from it and import nothing from it.

## Git

- Branch from `main` as `feat/NN-ticket-slug`, or `fix/...` and `chore/...` for work without a ticket, and open pull requests into `main`. The owner reviews and squash-merges.
- Start commit messages with `feat:`, `fix:`, `docs:`, `refactor:` or `chore:`.
