import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'
import { parseCatalog } from '../../src/catalog/parse.ts'

/** Fails the build if the Catalog has a missing or malformed field. */
export function checkedCatalog(path: URL): Plugin {
  return {
    name: 'checked-catalog',
    apply: 'build',
    buildStart() {
      parseCatalog(JSON.parse(readFileSync(path, 'utf8')))
    },
  }
}

/** Fails the build if the JavaScript a first visit downloads is over the limit, compressed. */
export function firstLoadBudget(limitKb: number): Plugin {
  return {
    name: 'first-load-budget',
    apply: 'build',
    generateBundle(_options, bundle) {
      const firstLoad = new Set<string>()
      const visit = (file: string) => {
        const chunk = bundle[file]
        if (chunk?.type !== 'chunk' || firstLoad.has(file)) return
        firstLoad.add(file)
        chunk.imports.forEach(visit)
      }
      for (const [file, output] of Object.entries(bundle)) {
        if (output.type === 'chunk' && output.isEntry) visit(file)
      }

      let bytes = 0
      for (const file of firstLoad) {
        const chunk = bundle[file]
        if (chunk?.type === 'chunk') bytes += gzipSync(chunk.code).length
      }
      const report = `First-load JavaScript is ${(bytes / 1000).toFixed(1)} KB compressed (limit ${limitKb} KB)`
      if (bytes > limitKb * 1000) this.error(report)
      this.info(report)
    },
  }
}
