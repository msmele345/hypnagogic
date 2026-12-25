import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { parseCatalog, type Catalog } from '../../src/catalog/parse.ts'
import { addPhoto } from './add-photo.ts'
import { azureStorage } from './azure-storage.ts'

const USAGE = `Prepare one Original, publish its Renditions, and record it in the Catalog.

npm run photos:add -- <original name> --date YYYY-MM-DD --venue <name> --city <name>
                      --description <what the Photo shows> [--artist <name>] [--event <name>]

The date is the Night's. Run "az login" first.`

const CATALOG = new URL('../../src/catalog/catalog.json', import.meta.url)

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    date: { type: 'string' },
    venue: { type: 'string' },
    city: { type: 'string' },
    artist: { type: 'string' },
    event: { type: 'string' },
    description: { type: 'string' },
  },
})
const [originalName] = positionals
const { date, venue, city, description, artist, event } = values

if (!originalName || positionals.length > 1 || !date || !venue || !city || !description) {
  console.error(USAGE)
  process.exit(1)
}

const catalog: Catalog = existsSync(CATALOG)
  ? parseCatalog(JSON.parse(readFileSync(CATALOG, 'utf8')))
  : { nights: [], photos: [] }

const updated = await addPhoto(
  catalog,
  originalName,
  { date, venue, city, description, ...(artist && { artist }), ...(event && { event }) },
  azureStorage(),
)
writeFileSync(CATALOG, `${JSON.stringify(updated, null, 2)}\n`)

const photo = updated.photos.findLast((entry) => entry.originalName === originalName)!
console.log(`Added ${photo.id}`)
console.table(
  [...photo.renditions.avif, photo.renditions.jpeg, photo.renditions.preview].map(({ file, width, height }) => ({
    file,
    size: `${width} × ${height}`,
  })),
)
console.log('Light:', JSON.stringify(photo.light))
