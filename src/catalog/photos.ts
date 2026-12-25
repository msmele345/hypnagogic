import type { Catalog, Night, Photo } from './parse.ts'

/** What a Photo is called: its Artist, or the Event, or the Venue. */
export function titleOf(photo: Pick<Photo, 'artist'>, night: Pick<Night, 'artist' | 'event' | 'venue'>): string {
  return photo.artist ?? night.artist ?? night.event ?? night.venue
}

/** The newest Night's Cover, which the site opens on. */
export function openingPhoto(catalog: Catalog): { photo: Photo; night: Night } {
  const night = catalog.nights.reduce((newest, other) => (other.date > newest.date ? other : newest))
  const photo = catalog.photos.find(({ id }) => id === night.coverId)
  if (!photo) throw new Error(`The Catalog has no Cover for ${night.id}`)
  return { photo, night }
}

/** The date of the Night a Photo belongs to. Before 6 am it is still the night before. */
export function nightDateOf(takenAt: string): string {
  // The clock on the wall is all that matters, so UTC here only keeps daylight saving out of the sum.
  const wallClock = new Date(`${takenAt}Z`)
  wallClock.setUTCHours(wallClock.getUTCHours() - 6)
  return wallClock.toISOString().slice(0, 10)
}
