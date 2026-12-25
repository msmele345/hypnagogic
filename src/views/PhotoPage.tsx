import { useState, type CSSProperties } from 'react'
import type { Light, Night, Photo } from '../catalog/parse.ts'
import { titleOf } from '../catalog/photos.ts'
import { renditionUrl } from '../catalog/rendition-url.ts'
import { LightStage } from '../light/LightStage.tsx'
import './PhotoPage.css'

/** One Photo, sharp and complete, lighting the page around it, with its title, Venue and date. */
export function PhotoPage({ photo, night }: { photo: Photo; night: Night }) {
  const { avif, jpeg } = photo.renditions
  const width = fittedWidth(photo)
  const [showing, setShowing] = useState(false)
  const [lit, setLit] = useState(false)

  return (
    <main className="photo-page" style={washOf(photo.light)}>
      <article style={{ width }}>
        <div className="photo">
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
              onLoad={() => setShowing(true)}
            />
          </picture>
          {/* The Photo comes first. Until the light has drawn, and if it never can, the wash shows. */}
          {showing && (
            <div className="light" style={{ opacity: lit ? 1 : 0 }}>
              <LightStage
                photo={photo}
                view="liquid"
                asleep={false}
                quality="full"
                onFirstFrame={() => setLit(true)}
                onLostGpu={() => setLit(false)}
              />
            </div>
          )}
        </div>
        <div className="caption">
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
        </div>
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

/** The Photo's three main colors, for the style sheet to paint the wash with. */
function washOf({ colors }: Light): CSSProperties {
  const channels = colors.map((color) => color.map((channel) => `${channel * 100}%`).join(' '))
  return Object.fromEntries(channels.map((value, index) => [`--color-${index + 1}`, value]))
}

// Catalog dates are local to the Venue. Reading and writing them both as UTC keeps them unchanged.
const longDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date))

const clockTime = (takenAt: string) =>
  new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${takenAt}Z`))
