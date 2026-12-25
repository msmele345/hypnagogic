import type { ImportReport } from './import-batch.ts'

type Line = { originalName: string; note: string }

/** What the owner reads after an import. */
export function reportText({ nights, added, skipped, damaged, missing }: ImportReport): string {
  const undated = nights.filter(({ date }) => !date).flatMap(({ photos }) => photos)
  const sections: { heading: string; lines: Line[] }[] = [
    ...nights.flatMap(({ date, joins, photos }) =>
      date
        ? [{
            heading: joins ? `${date}, joins ${joins} in the Catalog` : date,
            lines: photos.map(({ originalName, takenAt, grey }) => ({
              originalName,
              note: [timeOn(date, takenAt), grey && 'Grey photo'].filter(Boolean).join(', '),
            })),
          }]
        : [],
    ),
    {
      heading: 'Needs a date',
      lines: undated.map(({ originalName, grey }) => ({ originalName, note: grey ? 'Grey photo' : '' })),
    },
    { heading: 'Skipped', lines: explained(skipped) },
    { heading: 'Damaged. Not imported, and tried again next time', lines: explained(damaged) },
    {
      heading: 'In the Draft, but no longer among the Originals',
      lines: missing.map((originalName) => ({ originalName, note: '' })),
    },
  ].filter(({ lines }) => lines.length > 0)

  const width = Math.max(0, ...sections.flatMap(({ lines }) => lines.map(({ originalName }) => originalName.length)))
  return [
    summary(nights, added.length, undated.length),
    ...sections.map(({ heading, lines }) =>
      [heading, ...lines.map((line) => `  ${line.originalName.padEnd(width)}  ${line.note}`.trimEnd())].join('\n'),
    ),
  ].join('\n\n')
}

function summary(nights: ImportReport['nights'], added: number, undated: number): string {
  if (nights.length === 0) return 'No unpublished Photos.'
  const photos = nights.reduce((sum, night) => sum + night.photos.length, 0)
  const proposed = `${count(nights.length, 'Night')} proposed for ${count(photos, 'Photo')}, ${added || 'none'} of them new.`
  return undated ? `${proposed} ${count(undated, 'Photo')} ${undated === 1 ? 'needs' : 'need'} a date.` : proposed
}

const count = (number: number, word: string) => `${number} ${word}${number === 1 ? '' : 's'}`

const explained = (list: ImportReport['skipped']): Line[] =>
  list.map(({ originalName, reason }) => ({ originalName, note: reason.replace(/\s+/g, ' ') }))

/** The clock time, saying so when it was already the next day. */
function timeOn(date: string, takenAt = ''): string {
  const time = takenAt.slice(11, 16)
  return takenAt.startsWith(date) ? time : `${time} the next morning`
}
