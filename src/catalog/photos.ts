import type { Catalog, Night, Photo } from './parse.ts'

/** What a Photo is called: its Artist, or the Event, or the Venue. */
export function titleOf(photo: Pick<Photo, 'artist'>, night: Pick<Night, 'artist' | 'event' | 'venue'>): string {
  return photo.artist ?? night.artist ?? night.event ?? night.venue
}

export type PhotoWithNight = { photo: Photo; night: Night }

/** Each Night starts at its Cover. Unknown times follow known times, with ties in Catalog order. */
export function photoOrder(catalog: Catalog) {
  const entries = catalog.nights
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .flatMap((night) => catalog.photos
      .filter((photo) => photo.nightId === night.id)
      .sort((a, b) => {
        if (a.id === night.coverId) return -1
        if (b.id === night.coverId) return 1
        if (!a.takenAt) return b.takenAt ? 1 : 0
        return b.takenAt ? a.takenAt.localeCompare(b.takenAt) : -1
      })
      .map((photo) => ({ photo, night })))

  return {
    opening: entries[0]!,
    find: (id: string) => entries.find(({ photo }) => photo.id === id),
    move(current: PhotoWithNight, step: 1 | -1) {
      const index = entries.findIndex(({ photo }) => photo.id === current.photo.id)
      return entries[(index + step + entries.length) % entries.length]!
    },
  }
}

/** The date of the Night a Photo belongs to. Before 6 am it is still the night before. */
export function nightDateOf(takenAt: string): string {
  // The clock on the wall is all that matters, so UTC here only keeps daylight saving out of the sum.
  const wallClock = new Date(`${takenAt}Z`)
  wallClock.setUTCHours(wallClock.getUTCHours() - 6)
  return wallClock.toISOString().slice(0, 10)
}
