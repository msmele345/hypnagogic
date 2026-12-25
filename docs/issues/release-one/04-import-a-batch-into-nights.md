# 04: Import a batch into Nights

**What to build:** The owner runs one command, and every Original the Catalog doesn't know yet is sorted into a proposed Night, prepared for the web and listed in a clear report. Running it on the first 20 Photos proposes the 13 Nights in the [build plan](../../../plans/release-one.md#the-first-13-nights).

**Spec:** [How photos get in](../../spec.md#how-photos-get-in), step 2

**Blocked by:** 02

**Status:** ready-for-agent

- [X] Test-first: a Photo taken before 6 am joins the previous date's Night, including across a month and a year end.
- [X] A Photo with no date is kept and listed as needing one. The command never invents a date from a filename or upload time.
- [X] HEIC Originals work and keep their Display P3 color.
- [X] Exact duplicates and videos are skipped. The report names every skipped file and why.
- [X] One damaged file is reported and doesn't stop the rest.
- [X] Running it again changes nothing, and an interrupted run continues where it stopped.
- [X] Unpublished work stays on the owner's Mac and out of git.
- [X] Originals are only ever read.
- [X] The first 20 Photos produce the 13 Nights in the build plan, with `2019_panic_staugie` listed as needing a date.
