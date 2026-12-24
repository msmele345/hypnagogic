# 13: Review sheet

**What to build:** After an import, the owner opens a private page on their Mac and sees the new Photos grouped by proposed Night. They type the Venue and Artist once per Night and publish. Seventy-five files named `IMG_4312` become a described collection without opening a text file.

**Spec:** [How photos get in](../../spec.md#how-photos-get-in), step 3; [Security and privacy](../../spec.md#quality-bars)

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] New Photos appear at a readable size, grouped by proposed Night, with their date and time.
- [ ] Venue, city, Event and Artist are entered once per Night. Venues and Artists already in the Catalog are suggested.
- [ ] A single Photo can have its own Artist and description, supply a missing date, become the Cover, or be left out.
- [ ] A left-out Photo stays among the Originals, isn't proposed again, and can be brought back.
- [ ] Each Night shows what is still missing before it can be published.
- [ ] Work is saved as it is typed and survives closing the browser or stopping the command.
- [ ] Details of Photos that are already published can be corrected here too, without changing their links.
- [ ] It listens on localhost only and refuses requests from other sites. A test proves it is absent from the production build.
- [ ] **Owner:** describing ten Photos feels quick.
