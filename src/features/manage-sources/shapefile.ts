// 정본: [받는 자료](../../../SOURCE-PIPELINE-CANON.md#받는-자료)
// Reads the ZIP of a shapefile as data.go.kr serves it: the attribute table (.dbf, EUC-KR) and the shapes (.shp) in Korea 2000
// central belt metres, turned into latitude and longitude. No network and no files.
import { inflateRawSync } from 'node:zlib'
import { toDegrees } from '@/entities/quest/walk'

export class ShapefileError extends Error {}

export type Ring = [number, number][]
export interface Feature {
  row: Record<string, string>
  /** Latitude and longitude of each part. A point has one part of one point. */
  parts: Ring[]
  /** Korea 2000 metres of the first point, for a record number that does not move with rounding. */
  plane: [number, number]
}

const maxUnpacked = 20_000_000

function unzip(bytes: Uint8Array) {
  const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (let at = zip.length - 22; at >= Math.max(0, zip.length - 65_557); at--) {
    if (zip.readUInt32LE(at) === 0x06054b50) { end = at; break }
  }
  if (end < 0) throw new ShapefileError('NOT_ZIP')
  const files: Record<string, Buffer> = {}
  let at = zip.readUInt32LE(end + 16), unpacked = 0
  for (let index = zip.readUInt16LE(end + 10); index > 0; index--) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) throw new ShapefileError('NOT_ZIP')
    const method = zip.readUInt16LE(at + 10), packed = zip.readUInt32LE(at + 20), size = zip.readUInt32LE(at + 24)
    const nameLength = zip.readUInt16LE(at + 28), local = zip.readUInt32LE(at + 42)
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString('latin1').toLowerCase()
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
    const extension = name.slice(name.lastIndexOf('.'))
    if (!['.shp', '.dbf', '.prj'].includes(extension)) continue
    unpacked += size
    if (unpacked > maxUnpacked || local + 30 > zip.length || (method !== 0 && method !== 8)) throw new ShapefileError('NOT_ZIP')
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    const raw = zip.subarray(start, start + packed)
    if (files[extension]) throw new ShapefileError('NOT_ONE_LAYER')
    try {
      files[extension] = method === 8 ? inflateRawSync(raw, { maxOutputLength: maxUnpacked }) : raw
    } catch {
      throw new ShapefileError('NOT_ZIP')
    }
  }
  if (!files['.shp'] || !files['.dbf'] || !files['.prj']) throw new ShapefileError('NOT_ONE_LAYER')
  return files
}

function table(dbf: Buffer) {
  const count = dbf.readUInt32LE(4), head = dbf.readUInt16LE(8), size = dbf.readUInt16LE(10)
  const fields: [string, number][] = []
  for (let at = 32; at < head - 1 && dbf[at] !== 0x0d; at += 32) {
    fields.push([dbf.subarray(at, at + 11).toString('latin1').replace(/\0[\s\S]*$/u, ''), dbf[at + 16]])
  }
  if (head + count * size > dbf.length) throw new ShapefileError('BROKEN_SHAPEFILE')
  const decoder = new TextDecoder('euc-kr')
  return Array.from({ length: count }, (_, index) => {
    let at = head + index * size + 1
    const row: Record<string, string> = {}
    for (const [name, length] of fields) {
      row[name] = decoder.decode(dbf.subarray(at, at + length)).replace(/\s+/gu, ' ').trim()
      at += length
    }
    return row
  })
}

function shapes(shp: Buffer) {
  const found: [number, number][][][] = []
  for (let at = 100; at + 12 <= shp.length;) {
    const size = shp.readInt32BE(at + 4) * 2, body = at + 8, kind = shp.readInt32LE(body)
    if (size < 4 || body + size > shp.length) throw new ShapefileError('BROKEN_SHAPEFILE')
    if (kind === 1 || kind === 11 || kind === 21) found.push([[[shp.readDoubleLE(body + 4), shp.readDoubleLE(body + 12)]]])
    else if ([3, 5, 13, 15, 23, 25].includes(kind)) {
      const count = shp.readInt32LE(body + 36), points = shp.readInt32LE(body + 40), base = body + 44 + 4 * count
      if (count < 1 || points < count || base + 16 * points > body + size) throw new ShapefileError('BROKEN_SHAPEFILE')
      const starts = [...Array.from({ length: count }, (_, part) => shp.readInt32LE(body + 44 + 4 * part)), points]
      found.push(starts.slice(0, -1).map((start, part) => Array.from({ length: starts[part + 1] - start },
        (_, index) => [shp.readDoubleLE(base + 16 * (start + index)), shp.readDoubleLE(base + 16 * (start + index) + 8)] as [number, number])))
    } else found.push([])
    at = body + size
  }
  return found
}

const round = (value: number) => Math.round(value * 1e6) / 1e6

/** The features of a shapefile ZIP in Korea 2000 central belt (EPSG:5186). Anything else is refused, not guessed. */
export function readShapefile(bytes: Uint8Array): Feature[] {
  const files = unzip(bytes)
  if (!files['.prj'].toString('latin1').includes('Korea_2000_Korea_Central_Belt_2010')) throw new ShapefileError('UNKNOWN_PROJECTION')
  let rows: Record<string, string>[], found: [number, number][][][]
  try {
    rows = table(files['.dbf'])
    found = shapes(files['.shp'])
  } catch (error) {
    if (error instanceof ShapefileError) throw error
    throw new ShapefileError('BROKEN_SHAPEFILE') // a read past the end of a cut file
  }
  if (rows.length !== found.length) throw new ShapefileError('BROKEN_SHAPEFILE')
  return rows.map((row, index) => ({
    row,
    parts: found[index].map(part => part.map(([east, north]) => toDegrees(east, north).map(round) as [number, number])),
    plane: found[index][0]?.[0] ?? [0, 0],
  }))
}
