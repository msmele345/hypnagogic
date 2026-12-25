# Hypnagogic

A gallery of one person's concert photos, where the photo on screen becomes the room around it. Hypnagogic is the state between waking and sleep.

## Language

### The collection

**Photo**:
One concert picture in the collection. Belongs to exactly one **Night**.
_Avoid_: Image, screen, blob, shot

**Night**:
One outing: a date at a venue. A **Photo** taken before 6 am belongs to the previous date's Night.
_Avoid_: Show, concert, album, gallery

**Artist**:
Who is on stage in a **Photo**. Two Photos from one **Night** can have different Artists.
_Avoid_: Band, act, performer

**Event**:
The named festival or party a **Night** was part of, such as Arc or Lollapalooza. Most Nights have none.
_Avoid_: Festival, show

**Venue**:
The place a **Night** happened, with its city.
_Avoid_: Location (that word means GPS here)

**Cover**:
The **Photo** that stands for its **Night** in the **Night index**.
_Avoid_: Thumbnail, hero

**Catalog**:
The complete record of every published **Night** and **Photo**.
_Avoid_: Database, manifest, list

**Light**:
What a **Photo** gives the page: its three main colors, where its brightest lamps are, and whether it is a **Grey photo**.
_Avoid_: Palette, theme

### Getting photos in

**Original**:
A **Photo** file exactly as it left the camera. Private, and may contain location data.
_Avoid_: Source, raw, master

**Rendition**:
A web-ready copy made from an **Original** at one size, with location and device data removed. Public.
_Avoid_: Derivative, thumbnail, variant

**Import**:
Finding **Originals** the **Catalog** doesn't know yet, proposing a **Night** for each, and making their **Renditions**.
_Avoid_: Upload, sync, ingest

**Draft**:
The record, on the owner's Mac only, of imported **Photos** and proposed **Nights** that aren't published yet.
_Avoid_: Queue, staging, pending

**Review sheet**:
The private page, on the owner's Mac only, where imported **Photos** get their details before publishing.
_Avoid_: Admin, CMS, dashboard

**Publish**:
Making reviewed **Photos** part of the **Catalog** and their **Renditions** public.
_Avoid_: Upload, deploy

### The experience

**Liquid light**:
The main view: a sharp **Photo** whose own colors pour off its edges and flow through the page.
_Avoid_: Background, theme, fluid

**Room view**:
The full-screen view: the **Photo** fills the display, with haze, glowing lamps and a crowd that shifts as you move.
_Avoid_: Modal, lightbox, inside the room

**Grey photo**:
A **Photo** with too little color of its own to drive **Liquid light**.

**Borrowed light**:
The color a **Grey photo** takes from a more colorful **Photo** of the same **Night**, or of the nearest Night if there is none.
_Avoid_: House color, fallback color

**Sleep**:
The state an untouched page falls into, in which the **Photo** and its title **melt**. Any input **wakes** it.
_Avoid_: Idle, screensaver, attract mode

**Melt**:
The visual loss of shape shared by the **Photo** and its title during **Sleep** and between Photos.

**Drift**:
The slow move from **Photo** to Photo while the page is in **Sleep**.
_Avoid_: Slideshow, autoplay

**Still**:
The visitor's choice of no motion: a sharp **Photo** on a motionless wash of its own colors, and no **Sleep**.
_Avoid_: Reduced mode, static mode

**Night index**:
The page listing every **Night** by its **Cover**, grouped by year.
_Avoid_: Grid, archive, home
