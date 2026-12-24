import type { Catalog } from './parse.ts'

/** A small valid Catalog for tests. Every call returns a fresh copy. */
export function sampleCatalog(): Catalog {
  return {
    nights: [
      {
        id: '2024-04-21-sphere',
        date: '2024-04-21',
        venue: 'Sphere',
        city: 'Las Vegas',
        artist: 'Phish',
        coverId: 'phish-2024-04-21',
      },
    ],
    photos: [
      {
        id: 'phish-2024-04-21',
        nightId: '2024-04-21-sphere',
        originalName: 'IMG_0001.jpg',
        originalHash: 'a'.repeat(64),
        takenAt: '2024-04-21T20:43:11',
        description: 'A band on stage under a dome of blue light.',
        width: 1743,
        height: 1307,
        renditions: {
          avif: [
            { file: 'phish-2024-04-21-768.0123456789abcdef.avif', width: 768, height: 576 },
            { file: 'phish-2024-04-21-1743.0123456789abcdef.avif', width: 1743, height: 1307 },
          ],
          jpeg: { file: 'phish-2024-04-21-1600.0123456789abcdef.jpg', width: 1600, height: 1200 },
          preview: { file: 'phish-2024-04-21-preview.0123456789abcdef.jpg', width: 1200, height: 630 },
        },
        light: {
          colors: [
            [0.1, 0.2, 0.9],
            [0.9, 0.1, 0.2],
            [0.1, 0.8, 0.3],
          ],
          lamp: { x: 0.5, y: 0.25 },
          grey: false,
        },
      },
    ],
  }
}
