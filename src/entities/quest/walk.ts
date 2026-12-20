// 정본: [코스 초안](../../../SOURCE-PIPELINE-CANON.md#코스-초안)
// Walking metres between draft places on the 5 m city grid that build_walk_grid.py writes, the way db/places/build_walks.py
// measures the registered courses. No network.
import { gunzipSync } from 'node:zlib'
import { bindings } from '../../shared/server/host.mjs'

type Point = { latitude: number; longitude: number }

const offRoad = 5
const margin = 400 // metres of grid around the two places, as around a registered course
const farthest = 10_000 // straight metres beyond which a walk is the straight line × 1.5, to keep a draft within a few seconds
// Cost of a metre in each cell class, as build_walks.grid with footways: off road, road or footway, a major road's carriageway with
// nothing to walk on beside it, a major road's carriageway or middle away from a crossing.
const costs = [offRoad, 1, 30, 60]
const across = 60

type Grid = { west: number; north: number; columns: number; rows: number; cell: number; offsets: Uint32Array; runs: Uint8Array }
let grid: Grid | undefined

/** A worker has the grid beside it, unpacked, where no request from outside reaches it (cloudflare/build.mjs): a worker's program stays small. */
async function gridFile() {
  if (process.env.LQ_HOST === 'cloudflare') {
    const answer = await bindings().ASSETS.fetch('http://assets.local/cdn-cgi/_lq/walk-grid.bin')
    if (!answer.ok) throw new Error('The walk grid is missing from the worker')
    const bytes = Buffer.from(await answer.arrayBuffer())
    const [west, north, columns, rows, cell] = Array.from({ length: 5 }, (_, at) => bytes.readUInt32LE(at * 4))
    return { west, north, columns, rows, cell, bytes: bytes.subarray(20) }
  }
  const { walkGrid: { data, ...box } } = await import('./walk-grid')
  return { ...box, bytes: gunzipSync(Buffer.from(data, 'base64')) }
}

/** Reads the grid once for this server. Await it before `walk` or `missionSeconds`. */
export async function walkGridReady() {
  if (grid) return
  const { bytes, ...box } = await gridFile(), count = box.rows + 1
  const offsets = new Uint32Array(count)
  for (let row = 0; row < count; row++) offsets[row] = bytes.readUInt32LE(row * 4)
  grid = { ...box, offsets, runs: bytes.subarray(count * 4) }
}

function load() {
  if (!grid) throw new Error('walkGridReady() comes before a walk')
  return grid
}

/** Korea 2000 central belt to latitude and longitude, as build_walks.to_degrees. */
export function toDegrees(east: number, north: number): [number, number] {
  const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f)
  const ep = e2 / (1 - e2), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2))
  const m0 = 1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256
  const arc = (p: number) => a * (m0 * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - 35 * e2 ** 3 / 3072 * Math.sin(6 * p))
  const mu = (arc(38 * Math.PI / 180) + north - 600_000) / (a * m0)
  const p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
    + 151 * e1 ** 3 / 96 * Math.sin(6 * mu)
  const c = ep * Math.cos(p) ** 2, t = Math.tan(p) ** 2
  const n = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), r = a * (1 - e2) / (1 - e2 * Math.sin(p) ** 2) ** 1.5
  const d = (east - 200_000) / n
  const latitude = p - n * Math.tan(p) / r * (d ** 2 / 2 - (5 + 3 * t + 10 * c - 4 * c ** 2 - 9 * ep) * d ** 4 / 24)
  const longitude = (d - (1 + 2 * t + c) * d ** 3 / 6 + (5 - 2 * c + 28 * t - 3 * c ** 2 + 8 * ep + 24 * t ** 2) * d ** 5 / 120) / Math.cos(p)
  return [latitude * 180 / Math.PI, 127 + longitude * 180 / Math.PI]
}

export function toPlane(point: Point): [number, number] {
  let east = 225_000, north = 530_000
  for (let step = 0; step < 4; step++) {
    const [latitude, longitude] = toDegrees(east, north)
    east += (point.longitude - longitude) * 88_400
    north += (point.latitude - latitude) * 111_000
  }
  return [east, north]
}

/** The cell classes of a window of the grid, row by row. */
function window(column0: number, row0: number, columns: number, rows: number) {
  const { offsets, runs } = load()
  const cells = new Uint8Array(columns * rows)
  for (let row = 0; row < rows; row++) {
    let at = offsets[row0 + row], column = 0
    while (column < column0 + columns) {
      let value = 0, shift = 0, byte
      do {
        byte = runs[at++]
        value |= (byte & 127) << shift
        shift += 7
      } while (byte & 128)
      const end = column + (value >>> 3)
      for (let x = Math.max(column, column0); x < Math.min(end, column0 + columns); x++) cells[row * columns + x - column0] = value & 7
      column = end
    }
  }
  return cells
}

const straight = (a: Point, b: Point) =>
  Math.hypot((a.latitude - b.latitude) * 111_000, (a.longitude - b.longitude) * 111_320 * Math.cos(a.latitude * Math.PI / 180))

/** The cheapest way from `a` to `b`: its cost, and its metres with a metre off any road or path counted as 1.5. */
export function walk(a: Point, b: Point) {
  const { west, north, columns: width, rows: height, cell: size } = load()
  if (straight(a, b) > farthest) return { cost: straight(a, b) * 1.5, meters: straight(a, b) * 1.5 }
  const [ax, ay] = toPlane(a), [bx, by] = toPlane(b)
  const column0 = Math.max(0, Math.floor((Math.min(ax, bx) - margin - west) / size))
  const row0 = Math.max(0, Math.floor((north - Math.max(ay, by) - margin) / size))
  const columns = Math.min(width, Math.ceil((Math.max(ax, bx) + margin - west) / size)) - column0
  const rows = Math.min(height, Math.ceil((north - Math.min(ay, by) + margin) / size)) - row0
  const start = Math.floor((north - ay) / size) - row0, end = Math.floor((north - by) / size) - row0
  const startColumn = Math.floor((ax - west) / size) - column0, endColumn = Math.floor((bx - west) / size) - column0
  if (columns <= 0 || rows <= 0 || start < 0 || end < 0 || start >= rows || end >= rows || startColumn < 0 || endColumn < 0 ||
    startColumn >= columns || endColumn >= columns) return { cost: straight(a, b) * 1.5, meters: straight(a, b) * 1.5 }
  const kinds = window(column0, row0, columns, rows)
  const from = start * columns + startColumn, target = end * columns + endColumn
  const reached = new Float64Array(kinds.length).fill(Infinity), came = new Int32Array(kinds.length).fill(-1)
  const diagonal = size * Math.SQRT2
  // A* with the straight distance, which never overstates the cost because every metre costs at least 1.
  const guess = (cell: number) => size * Math.hypot(cell % columns - endColumn, Math.floor(cell / columns) - end)
  const heap = new Heap()
  heap.push(guess(from), from)
  reached[from] = 0
  while (heap.size) {
    const priority = heap.priority(), at = heap.pop()
    if (at === target) break
    if (priority - guess(at) > reached[at] + 1e-6) continue
    const x = at % columns
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || x + dx >= columns) continue
      const to = at + dx + dy * columns
      if (to < 0 || to >= kinds.length) continue
      // A diagonal step may not slip between two cells of a major road's middle.
      if (dx && dy && Math.min(costs[kinds[at + dx]], costs[kinds[at + dy * columns]] ?? across) >= across) continue
      const cost = reached[at] + (dx && dy ? diagonal : size) * costs[kinds[to]]
      if (cost < reached[to]) {
        reached[to] = cost
        came[to] = at
        heap.push(cost + guess(to), to)
      }
    }
  }
  let walked = 0
  for (let at = target; at !== from; at = came[at]) {
    const before = came[at]
    walked += size * Math.hypot(at % columns - before % columns, Math.floor(at / columns) - Math.floor(before / columns)) *
      (costs[kinds[at]] === offRoad ? 1.5 : 1)
  }
  return { cost: reached[target], meters: walked }
}

/** A binary heap of cells by priority. */
class Heap {
  keys = new Float64Array(1024)
  cells = new Int32Array(1024)
  size = 0

  push(key: number, cell: number) {
    if (this.size === this.keys.length) {
      const keys = new Float64Array(this.size * 2), cells = new Int32Array(this.size * 2)
      keys.set(this.keys)
      cells.set(this.cells)
      this.keys = keys
      this.cells = cells
    }
    let at = this.size++
    while (at > 0) {
      const parent = (at - 1) >> 1
      if (this.keys[parent] <= key) break
      this.keys[at] = this.keys[parent]
      this.cells[at] = this.cells[parent]
      at = parent
    }
    this.keys[at] = key
    this.cells[at] = cell
  }

  priority() {
    return this.keys[0]
  }

  pop() {
    const top = this.cells[0], key = this.keys[--this.size], cell = this.cells[this.size]
    let at = 0
    while (2 * at + 1 < this.size) {
      let child = 2 * at + 1
      if (child + 1 < this.size && this.keys[child + 1] < this.keys[child]) child++
      if (this.keys[child] >= key) break
      this.keys[at] = this.keys[child]
      this.cells[at] = this.cells[child]
      at = child
    }
    this.keys[at] = key
    this.cells[at] = cell
    return top
  }
}

/** Seconds for each mission: the walk from the previous place at 63 m a minute plus 5 minutes, whole minutes, at least 10.
 * The first place counts a 500 m walk. As build_walks.in_order for the registered courses. */
export function missionSeconds(points: Point[]) {
  return points.map((point, index) => {
    const meters = index ? Math.round(walk(points[index - 1], point).meters / 10) * 10 : 0
    return Math.max(600, 60 * Math.ceil(((meters || 500) / 1.05 + 300) / 60))
  })
}
