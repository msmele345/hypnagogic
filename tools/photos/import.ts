import { azureStorage } from './azure-storage.ts'
import { readCatalog } from './catalog-file.ts'
import { IMPORT_FOLDER } from './draft.ts'
import { importBatch } from './import-batch.ts'
import { reportText } from './import-report.ts'

const report = await importBatch(readCatalog(), azureStorage(), IMPORT_FOLDER, {
  onProgress: (done, of, originalName) => console.log(`${done}/${of} ${originalName}`),
})
console.log(`\n${reportText(report)}`)
