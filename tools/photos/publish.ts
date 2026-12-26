import { azureStorage } from './azure-storage.ts'
import { readCatalog, writeCatalog } from './catalog-file.ts'
import { IMPORT_FOLDER } from './draft.ts'
import { publishBatch } from './publish-batch.ts'

try {
  const added = await publishBatch(
    { read: readCatalog, write: writeCatalog },
    azureStorage(),
    IMPORT_FOLDER,
    (done, of, originalName) => console.log(`${done}/${of} ${originalName}`),
  )
  if (added.length === 0) {
    console.log('Nothing to publish. No imported Photos are waiting.')
  } else {
    console.table(added.map(({ originalName, id }) => ({ original: originalName, link: id })))
    console.log(`Added ${added.length} to the Catalog. Commit src/catalog/catalog.json and push to put them on the site.`)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
