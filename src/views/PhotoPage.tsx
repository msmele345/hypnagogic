import type { Night, Photo } from '../catalog/parse.ts'
import { titleOf } from '../catalog/photos.ts'
import { renditionUrl } from '../catalog/rendition-url.ts'
import './PhotoPage.css'

/** One Photo, sharp and complete, with its title, Venue and date. */
export function PhotoPage({ photo, night }: { photo: Photo; night: Night }) {
  const { avif, jpeg } = photo.renditions
  const width = fittedWidth(photo)

  return (
    <main className="photo-page">
      <article style={{ width }}>
        <picture>
          <source
            type="image/avif"
            srcSet={avif.map((rendition) => `${renditionUrl(rendition.file)} ${rendition.width}w`).join(', ')}
            sizes={width}
          />
          <img
            src={renditionUrl(jpeg.file)}
            alt={photo.description}
            width={photo.width}
            height={photo.height}
            // Renditions round to whole pixels, so without this the page moves a hair when one loads.
            style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
            fetchPriority="high"
          />
        </picture>
        <h1>{titleOf(photo, night)}</h1>
        <p>
          {night.venue}, {night.city}
        </p>
        <p>
          <time dateTime={night.date}>{longDate(night.date)}</time>
          {photo.takenAt && (
            <>
              , <time dateTime={photo.takenAt.slice(11, 16)}>{clockTime(photo.takenAt)}</time>
            </>
          )}
        </p>
      </article>
    </main>
  )
}

/**
 * The widest the whole Photo can be shown with its title in view, never past its own pixels. The
 * browser also uses this to choose a Rendition, so the page and the choice can't disagree.
 */
function fittedWidth({ width, height }: Photo): string {
  const tallest = 'max(100svh - 14rem, 55svh)'
  return `min(100vw - 2rem, ${tallest} * ${(width / height).toFixed(4)}, ${width}px)`
}

// Catalog dates are local to the Venue. Reading and writing them both as UTC keeps them unchanged.
const longDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date))

const clockTime = (takenAt: string) =>
  new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${takenAt}Z`))
