import { expect, test } from 'vitest'
import type { ImportReport } from './import-batch.ts'
import { reportText } from './import-report.ts'

const NOTHING: ImportReport = { nights: [], added: [], skipped: [], damaged: [], missing: [] }

test('lists every Night, then every Photo that needs a date or was left out, and why', () => {
  const report: ImportReport = {
    nights: [
      {
        date: '2024-08-29',
        joins: 'Thalia Hall',
        photos: [{ originalName: 'IMG_1.jpg', takenAt: '2024-08-29T22:10:00', grey: false }],
      },
      {
        date: '2024-12-29',
        photos: [
          { originalName: 'IMG_9.jpg', takenAt: '2024-12-29T21:05:44', grey: true },
          { originalName: 'IMG_10.HEIC', takenAt: '2024-12-30T01:58:29', grey: false },
        ],
      },
      { photos: [{ originalName: 'scan.png', grey: false }] },
    ],
    added: ['IMG_9.jpg', 'IMG_10.HEIC'],
    skipped: [{ originalName: 'clip.mp4', reason: 'a video' }],
    missing: ['gone.jpg'],
    damaged: [{ originalName: 'IMG_11.jpg', reason: 'cut short\nat byte 9' }],
  }
  expect(reportText(report)).toBe(`3 Nights proposed for 4 Photos, 2 of them new. 1 Photo needs a date.

2024-08-29, joins Thalia Hall in the Catalog
  IMG_1.jpg    22:10

2024-12-29
  IMG_9.jpg    21:05, Grey photo
  IMG_10.HEIC  01:58 the next morning

Needs a date
  scan.png

Skipped
  clip.mp4     a video

Damaged. Not imported, and tried again next time
  IMG_11.jpg   cut short at byte 9

In the Draft, but no longer among the Originals
  gone.jpg`)
})

test('says so when there is nothing to import', () => {
  expect(reportText(NOTHING)).toBe('No unpublished Photos.')
})
