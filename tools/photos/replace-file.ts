import { renameSync, writeFileSync } from 'node:fs'

/** Replaces the whole file in one step, so stopping halfway leaves the old one and not half a new one. */
export function replaceFile(path: string, contents: unknown): void {
  const unfinished = `${path}.unfinished`
  writeFileSync(unfinished, `${JSON.stringify(contents, null, 2)}\n`)
  renameSync(unfinished, path)
}
