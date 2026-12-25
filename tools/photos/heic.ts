import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

/** How a file names itself as HEIC, whatever its name ends in. AVIF uses the same layout with other names. */
const HEIC_BRAND = /^(heic|heix|heim|heis|hevc|hevx)$/

/**
 * Sharp can't open HEIC, so macOS turns it into a PNG first, losing no color and keeping its color
 * profile and which way up it is. Anything else is returned as it is.
 */
export async function withoutHeic(original: Buffer): Promise<Buffer> {
  if (!isHeic(original)) return original
  const folder = await mkdtemp(join(tmpdir(), 'heic-'))
  try {
    const [from, to] = [join(folder, 'original.heic'), join(folder, 'original.png')]
    await writeFile(from, original)
    await promisify(execFile)('sips', ['-s', 'format', 'png', from, '--out', to]).catch((error) => {
      throw new Error(error.code === 'ENOENT' ? 'HEIC can only be converted on a Mac' : 'macOS could not open this HEIC file')
    })
    return await readFile(to)
  } finally {
    await rm(folder, { recursive: true })
  }
}

function isHeic(bytes: Buffer): boolean {
  if (bytes.toString('latin1', 4, 8) !== 'ftyp') return false
  const names = bytes.toString('latin1', 8, Math.min(bytes.readUInt32BE(0), 256))
  return names.match(/.{4}/gs)?.some((name) => HEIC_BRAND.test(name)) ?? false
}
