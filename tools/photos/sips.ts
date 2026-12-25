import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

/** Converts a picture with macOS's own tool, keeping its color profile, date and which way up it is. */
export async function sips(picture: Buffer, format: 'png' | 'heic'): Promise<Buffer> {
  const folder = await mkdtemp(join(tmpdir(), 'sips-'))
  try {
    const [from, to] = [join(folder, 'from'), join(folder, `to.${format}`)]
    await writeFile(from, picture)
    await promisify(execFile)('sips', ['-s', 'format', format, from, '--out', to]).catch((error) => {
      throw new Error(error.code === 'ENOENT' ? 'HEIC can only be converted on a Mac' : 'macOS could not open it')
    })
    return await readFile(to)
  } finally {
    await rm(folder, { recursive: true })
  }
}
