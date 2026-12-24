import { expect, test } from 'vitest'
import { phoneOriginal, plain } from './originals.fixture.ts'
import { privateDataIn } from './private-data.ts'
import { prepareRenditions } from './renditions.ts'

const jpeg = () => plain(90, 60).withIccProfile('p3').jpeg().toBuffer()

/** Puts one more segment straight after the start of a JPEG. */
function withSegment(picture: Buffer, marker: number, content: string): Buffer {
  const body = Buffer.from(content, 'latin1')
  const head = Buffer.from([0xff, marker, 0, 0])
  head.writeUInt16BE(body.length + 2, 2)
  return Buffer.concat([picture.subarray(0, 2), head, body, picture.subarray(2)])
}

test('finds nothing in any real Rendition', async () => {
  const { avif, jpeg: older, preview } = await prepareRenditions(await phoneOriginal(1700, 1300))
  for (const { bytes } of [...avif, older, preview]) expect(await privateDataIn(bytes)).toEqual([])
})

test('finds a comment and maker data in a JPEG', async () => {
  expect(await privateDataIn(withSegment(await jpeg(), 0xfe, 'taken on my phone'))).not.toEqual([])
  expect(await privateDataIn(withSegment(await jpeg(), 0xeb, 'maker data'))).not.toEqual([])
})

test('finds a second picture hidden after the first, as phones store depth and HDR', async () => {
  const hidden = Buffer.concat([await jpeg(), await phoneOriginal(90, 60)])
  expect(await privateDataIn(hidden)).not.toEqual([])
})

test('finds an extra box in an AVIF', async () => {
  const box = Buffer.from('\0\0\0\x18uuid0123456789abcdef', 'latin1')
  const picture = await plain(90, 60).avif().toBuffer()
  expect(await privateDataIn(picture)).toEqual([])
  expect(await privateDataIn(Buffer.concat([picture, box]))).not.toEqual([])
})
