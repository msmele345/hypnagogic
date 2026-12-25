import { AzureCliCredential } from '@azure/identity'
import { BlobServiceClient, RestError } from '@azure/storage-blob'
import { RENDITION_CONTAINER } from '../../src/catalog/rendition-url.ts'
import type { Storage } from './add-photo.ts'
import type { Originals } from './import-batch.ts'

const ONE_YEAR = 'public, max-age=31536000, immutable'
const CONTENT_TYPES: Record<string, string> = { avif: 'image/avif', jpg: 'image/jpeg' }

/** The real containers, reached with the owner's own `az login`. Originals are only ever read. */
export function azureStorage(): Storage & Originals {
  const { origin, pathname } = new URL(RENDITION_CONTAINER)
  const service = new BlobServiceClient(origin, new AzureCliCredential())
  const originals = service.getContainerClient('originals')
  const photos = service.getContainerClient(pathname.replaceAll('/', ''))

  return {
    async listOriginals() {
      const names: string[] = []
      for await (const { name } of originals.listBlobsFlat()) names.push(name)
      return names
    },
    readOriginal: (name) => originals.getBlobClient(name).downloadToBuffer(),
    async publishRendition(file, bytes) {
      try {
        await photos.getBlockBlobClient(file).uploadData(bytes, {
          blobHTTPHeaders: {
            blobContentType: CONTENT_TYPES[file.split('.').at(-1)!]!,
            blobCacheControl: ONE_YEAR,
          },
          conditions: { ifNoneMatch: '*' },
        })
      } catch (error) {
        // The name holds a hash of the content, so a file already there is this same file.
        if (!(error instanceof RestError && error.code === 'BlobAlreadyExists')) throw error
      }
    },
  }
}
