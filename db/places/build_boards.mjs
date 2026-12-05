// Pixel maps of the city, of every course and of every photo point, drawn from public data.
// Usage: node db/places/build_boards.mjs [folder [name]], the folder listed in sources.csv, by default game-map/.terrain-cache/public-data/world2, with
//   dem.tif     Copernicus GLO-30 tile N37 E127       https://registry.opendata.aws/copernicus-dem/
//   cover.tif   ESA WorldCover 2021 v200 tile N36E126 https://esa-worldcover.org/en
//   water.json  OpenStreetMap natural=water and waterway=river|stream of the city, Overpass "out geom"
//   wall.json, path.json  OpenStreetMap barrier=city_wall and highway=* of 남한산성, the same way
//   15120688.bin and 15120746.bin, road surfaces and crosswalks of 경기도 광주시 (data.go.kr)
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'

const folder = process.argv[2] || 'game-map/.terrain-cache/public-data/world2', outdir = process.env.OUT ?? 'public/maps', places = 'db/places/'
const [roads, crosswalks] = ['15120688', '15120746'].map(file => JSON.parse(execFileSync('python3', ['-B', '-c', `
import json, sys; from pathlib import Path; sys.path.insert(0, "${places}"); from build_walks import shapes, to_degrees
print(json.dumps([[[to_degrees(*point) for point in ring] for ring in rings] for bounds, rings in shapes(Path(sys.argv[1])) if bounds]))`, `${folder}/${file}.bin`],
{ maxBuffer: 2 ** 28, encoding: 'utf8' })))
const line = member => member.geometry.map(({ lat, lon }) => [lat, lon])
const water = JSON.parse(readFileSync(folder + '/water.json', 'utf8')).elements
const [walls, paths] = ['wall', 'path'].map(file => JSON.parse(readFileSync(`${folder}/${file}.json`, 'utf8')).elements.map(line))
const lakes = water.flatMap(item => item.tags.waterway ? [] : item.members ? rings(item.members.filter(member => member.geometry).map(line)) : [line(item)])
const streams = water.filter(item => item.tags.waterway).map(item => ({ river: item.tags.waterway === 'river', points: line(item) }))

/** Closed rings from the pieces of a multipolygon. */
function rings(parts) {
  const closed = [], same = (a, b) => a[0] === b[0] && a[1] === b[1]
  while (parts.length) {
    let ring = parts.shift()
    for (let next; !same(ring[0], ring.at(-1)) && (next = parts.findIndex(part => same(part[0], ring.at(-1)) || same(part.at(-1), ring.at(-1)))) >= 0;) {
      const [part] = parts.splice(next, 1)
      ring = ring.concat((same(part[0], ring.at(-1)) ? part : part.reverse()).slice(1))
    }
    closed.push(ring)
  }
  return closed
}

const hex = colour => [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16))
const paint = Object.fromEntries(Object.entries({
  tree: '#2c5834', leaf: '#34693a', light: '#4f8845', top: '#79a857', dark: '#234a30', built: '#c0b699', worn: '#a89e83', grass: '#8bb05c', tuft: '#a3c16d',
  crop: '#cdbb6c', furrow: '#dccd84', bare: '#bfb191', water: '#24718d', wave: '#4ea6ba', road: '#6c6f6e', verge: '#ddd5bb', lane: '#e3c25c', stripe: '#f1efe2',
  wall: '#f3ecd9', side: '#bdb39b', glass: '#4f7f9b', trail: '#fac84d', track: '#b8a577', stone: '#b9ae90', crest: '#f1e8cd', foot: '#6f6a58', ink: '#172c31',
}).map(([name, colour]) => [name, hex(colour)]))
const roofs = ['#6fa573', '#b2593d', '#d8cdb0', '#6d89a0', '#6fa573'].map(hex)
const cover = { '250,0,0': 'built', '255,255,76': 'grass', '0,100,0': 'tree', '180,180,180': 'bare', '240,150,255': 'crop', '0,100,200': 'grass', '0,150,160': 'grass' }
const crown = ['..hh..', '.hllm.', 'hllmmd', 'lmmmdd', '.mddd.', '..dd..'], crownPaint = { h: 'top', l: 'light', m: 'leaf', d: 'dark' }
const shade = (colour, by) => colour.map(value => Math.min(255, value * by))
const chance = (x, y, salt) => { const value = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453; return value - Math.floor(value) }

/** One map, `metres` wide. Returns where each point lies on it, in percent. `up` is how many metres high one metre of hill is drawn.
 * `trail` is true for a course, or the walk to each point as written by build_walks.py, which is drawn as it is. */
async function draw({ name, width, height, centre, metres, up, points = [], trail }) {
  const unit = metres / width, east = 111_320 * Math.cos(centre[0] * Math.PI / 180), tall = height + 60, city = unit > 20
  const latitude = y => centre[0] - (y - height / 2) * unit / 111_000, longitude = x => centre[1] + (x - width / 2) * unit / east
  const at = ([lat, lon]) => [width / 2 + (lon - centre[1]) * east / unit, height / 2 - (lat - centre[0]) * 111_000 / unit]
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < tall

  async function raster(file, perDegree, north, west, depth) {
    const pad = 300 / unit + 8, left = Math.floor((longitude(-pad) - west) * perDegree), top = Math.floor((north - latitude(-pad)) * perDegree)
    const size = { width: Math.ceil((longitude(width + pad) - west) * perDegree) - left, height: Math.ceil((north - latitude(tall + pad)) * perDegree) - top }
    const { data, info } = await sharp(`${folder}/${file}.tif`, { limitInputPixels: false }).extract({ left, top, ...size }).raw({ depth }).toBuffer({ resolveWithObject: true })
    const values = depth === 'float' ? new Float32Array(data.buffer, data.byteOffset, data.length / 4) : data
    const within = (value, most) => Math.min(most - 1, Math.max(0, value))
    return { ...size, values, cell: (column, row) => (within(row, size.height) * size.width + within(column, size.width)) * info.channels,
      column: x => (longitude(x) - west) * perDegree - left, row: y => (north - latitude(y)) * perDegree - top }
  }
  const surface = await raster('dem', 3600, 38, 127, 'float'), kinds = await raster('cover', 12000, 39, 126, 'uchar')

  // The ground is the lowest surface nearby. What stands above it is a building.
  const raw = (column, row) => surface.values[surface.cell(column, row)]
  const around = (from, pick) => {
    const values = new Float32Array(surface.width * surface.height)
    for (let row = 0; row < surface.height; row++) for (let column = 0; column < surface.width; column++) {
      values[row * surface.width + column] = pick([-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => from(column + x, row + y))))
    }
    return (column, row) => values[surface.cell(column, row) / (surface.cell(1, 0) || 1)]
  }
  const ground = around(around(raw, near => Math.min(...near)), near => near.reduce((a, b) => a + b) / 9)
  const smooth = (from, x, y) => {
    const column = surface.column(x) - 0.5, row = surface.row(y) - 0.5, c = Math.floor(column), r = Math.floor(row), a = column - c, b = row - r
    return (from(c, r) * (1 - a) + from(c + 1, r) * a) * (1 - b) + (from(c, r + 1) * (1 - a) + from(c + 1, r + 1) * a) * b
  }
  const heights = Float32Array.from({ length: width * tall }, (_, at) => smooth(ground, at % width, Math.floor(at / width))), lowest = heights.reduce((a, b) => Math.min(a, b))
  const high = (x, y) => heights[Math.min(tall - 1, Math.max(0, Math.round(y))) * width + Math.min(width - 1, Math.max(0, Math.round(x)))]
  const lifted = (x, y) => Math.round(y - (high(x, y) - lowest) / unit * up)
  const light = (x, y) => Math.max(0.64, Math.min(1.2, 1 - (high(x - 1, y - 1) - high(x + 1, y + 1)) / unit * (city ? 0.9 : 0.5)))

  // Vector shapes as masks
  const path = (points, end = 'Z') => 'M' + points.map(point => at(point).map(value => value.toFixed(1)).join(' ')).join('L') + end
  const seen = ring => ring.some(([lat, lon]) => lat < latitude(-9) && lat > latitude(tall + 9) && lon > longitude(-9) && lon < longitude(width + 9))
  const mask = async body => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${tall}"><rect width="100%" height="100%"/>${body}</svg>`), { unlimited: true }).greyscale().raw().toBuffer()
  const wet = grow => mask(`<g fill="#fff" fill-rule="evenodd" stroke="#fff" stroke-width="${grow}"><path d="${lakes.map(ring => path(ring)).join('')}"/></g><g fill="none" stroke="#fff" stroke-linecap="round">`
    + streams.map(({ river, points }) => `<path stroke-width="${grow + Math.max(river ? 2 : city ? 0 : 1, (river ? 14 : 5) / unit)}" d="${path(points, '')}"/>`).join('') + '</g>')
  const filled = (shapes, grow) => mask(`<path fill="#fff" stroke="#fff" stroke-width="${grow}" d="${city ? '' : shapes.filter(([ring]) => seen(ring)).flat().map(ring => path(ring)).join('')}"/>`)
  const [river, bank, trodden, asphalt, pavement, crossing] = await Promise.all([wet(0), wet(220 / unit), mask(city ? '' : `<path fill="none" stroke="#fff" stroke-width="1.5" d="${paths.filter(seen).map(way => path(way, '')).join('')}"/>`), filled(roads, Math.max(0, 0.9 - 3 / unit)), filled(roads, 2.4), filled(crosswalks, 0)])
  const road = (x, y) => inside(x, y) && asphalt[y * width + x] > 120, verge = (x, y) => inside(x, y) && pavement[y * width + x] > 140
  const track = (x, y) => inside(x, y) && trodden[y * width + x] > 110
  const land = Array.from({ length: width * tall }, (_, index) => {
    const x = index % width, y = Math.floor(index / width), cell = kinds.cell(Math.floor(kinds.column(x)), Math.floor(kinds.row(y)))
    const kind = cover[kinds.values.subarray(cell, cell + 3).join()] ?? 'grass'
    return river[index] > 115 ? 'water' : kind === 'crop' && bank[index] > 100 ? 'grass' : kind
  })
  const kind = (x, y) => inside(x, y) ? land[y * width + x] : 'grass'

  // Houses fill the built land between the roads. Their number, size and colours stand for a town, not for real buildings.
  const taken = new Uint8Array(width * tall), ramparts = new Set(), houses = Array.from({ length: tall }, () => [])
  for (const wall of walls) wall.slice(1).forEach((end, index) => {
    const [[x1, y1], [x2, y2]] = [at(wall[index]), at(end)], steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2) + 1
    for (let step = 0; step <= steps; step++) {
      const x = Math.round(x1 + (x2 - x1) * step / steps), y = Math.round(y1 + (y2 - y1) * step / steps)
      if (!inside(x, y)) continue
      ramparts.add(y * width + x)
      for (let j = 0; j < 4; j++) for (let i = -2; i < 3; i++) if (inside(x + i, y + j)) taken[(y + j) * width + x + i] = 1  // no trees in front
    }
  })
  const lot = (x, y) => inside(x, y) && !taken[y * width + x] && !verge(x, y) && (kind(x, y) === 'built' || kind(x, y) === 'bare')
  const area = (x, y, wide, deep, margin) => Array.from({ length: (wide + 2 * margin) * (deep + 2 * margin) }, (_, n) => [x - margin + n % (wide + 2 * margin), y + margin - Math.floor(n / (wide + 2 * margin))])
  for (let y = 4; y < tall; y++) for (let x = 0; x < width; x++) {
    if (!lot(x, y)) continue
    const rise = city ? 0 : smooth(raw, x, y) - high(x, y), sizes = rise > 11 ? [[9, 4], [7, 4]] : chance(x, y, 5) > 0.7 ? [[10, 5], [7, 4], [5, 3]] : [[7, 4], [5, 3]]
    const size = sizes.find(([wide, deep]) => area(x, y, wide, deep, 0).every(([a, b]) => lot(a, b)))
    if (!size) continue
    for (const [a, b] of area(x, y, ...size, 1)) if (inside(a, b)) taken[b * width + a] = 1
    houses[y].push({ x, wide: size[0], deep: size[1], floors: rise > 11 ? Math.min(9, Math.round(rise / 3.2)) : chance(x, y, 6) > 0.5 ? 2 : 1, roof: roofs[Math.floor(chance(x, y, 2) * 5)] })
  }

  const pixels = Buffer.alloc(width * height * 3)
  const put = (x, y, colour) => { if (inside(x, y) && y < height) colour.forEach((value, channel) => { pixels[(y * width + x) * 3 + channel] = value }) }
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < width; x++) {
      const here = kind(x, y), dice = chance(x, y, 1)
      let colour = paint[here]
      if (here === 'water') colour = kind(x, y - 1) !== 'water' || chance(x >> 1, y, 1) > 0.9 ? paint.wave : paint.water
      else if (here === 'crop' && (x + 2 * y) % 6 < 2) colour = paint.furrow
      else if (here === 'grass' && dice > 0.75) colour = paint.tuft
      else if (here === 'built' && dice > 0.9) colour = paint.worn
      if (road(x, y)) {
        const reach = (dx, dy) => { let steps = 0; while (steps < 40 && road(x + dx * steps, y + dy * steps)) steps++; return steps }
        const [[one, other]] = [[reach(-1, 0), reach(1, 0)], [reach(0, -1), reach(0, 1)]].sort((a, b) => a[0] + a[1] - b[0] - b[1]), middle = one - other === 0 || one - other === 1
        colour = crossing[y * width + x] > 110 ? (x + y) % 2 ? paint.stripe : paint.road : middle && one + other > 7 ? paint.lane : paint.road
      } else if (track(x, y)) colour = paint.track
      else if (verge(x, y) && here !== 'tree' && here !== 'water') colour = paint.verge
      if (here !== 'water' || road(x, y)) colour = shade(colour, light(x, y))
      for (let drawn = lifted(x, y), last = Math.max(drawn, lifted(x, y + 1) + 1); drawn <= last; drawn++) put(x, drawn, colour)
    }
    for (let x = 0; x < width; x++) if (ramparts.has(y * width + x)) {
      const foot = lifted(x, y)
      for (const [up, colour] of [[0, paint.foot], [1, paint.stone], [2, paint.stone], [3, x % 2 ? paint.stone : paint.crest]].slice(city ? 2 : 0)) put(x, foot - up, colour)
    }
    for (const { x, wide, deep, floors, roof } of houses[y]) {
      const foot = lifted(x + wide / 2, y), wall = floors * 2 + 1, side = Math.max(1, Math.round(wide / 5))
      for (let i = 0; i < wide + 2; i++) {
        if (i >= wide) { for (let j = 0; j < 3; j++) put(x + i, foot - j, paint.worn); continue }
        for (let j = 0; j < deep; j++) put(x + i, foot - wall - j, shade(roof, j === deep - 1 || i === 0 ? 1.18 : i >= wide - side ? 0.86 : 1))
        for (let j = 0; j < wall; j++) put(x + i, foot - j, i >= wide - side ? paint.side : j % 2 && i % 2 ? paint.glass : paint.wall)
      }
    }
    for (let x = 0; x < width; x++) {
      const here = kind(x, y), row = y % 2 ? 3 : 0
      if (verge(x, y) || track(x, y) || track(x, y + 1) || track(x, y - 2) || taken[y * width + x] || here === 'water') continue
      const wood = here === 'tree' && y % 3 === 0 && (x + row) % 6 === Math.floor(chance(Math.floor((x + row) / 6), y, 9) * 5) && chance(x, y, 4) > 0.1
      if (wood || here !== 'tree' && here !== 'crop' && !city && chance(x, y, 7) > 0.988) {
        crown.forEach((dots, j) => [...dots].forEach((dot, i) => dot !== '.' && put(x + i - 2, lifted(x, y) - 5 + j, shade(paint[crownPaint[dot]], wood ? light(x, y) : 1))))
      }
    }
  }

  // The walk between the points: the one in the course file, otherwise along the recorded road surface. A walk along the border needs a wider map.
  let outside = false
  const drawn = leg => {
    const walk = []
    for (const [[ax, ay], [bx, by]] of trail[leg].map(at).map((point, i, line) => [line[i - 1] ?? point, point]).slice(1)) {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)))
      for (let step = 0; step < steps; step++) walk.push(Math.round(ay + (by - ay) * step / steps) * width + Math.round(ax + (bx - ax) * step / steps))
    }
    return walk
  }
  if (trail) {
    const price = index => road(index % width, Math.floor(index / width)) || track(index % width, Math.floor(index / width)) ? 1 : kind(index % width, Math.floor(index / width)) === 'water' ? 40 : 5
    const cells = points.map(point => { const [x, y] = at(point); return Math.round(y) * width + Math.round(x) })
    for (let leg = 1; leg < cells.length; leg++) {
      const cost = new Map([[cells[leg - 1], 0]]), from = new Map(), queue = Array.isArray(trail) && trail[leg] ? [] : [[0, cells[leg - 1]]]
      while (queue.length) {
        queue.sort((a, b) => b[0] - a[0])
        const [far, cell] = queue.pop()
        if (cell === cells[leg]) break
        if (far > cost.get(cell)) continue
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const x = cell % width + dx, y = Math.floor(cell / width) + dy, next = y * width + x, total = far + Math.hypot(dx, dy) * price(next)
          if (inside(x, y) && total < (cost.get(next) ?? Infinity)) { cost.set(next, total); from.set(next, cell); queue.push([total, next]) }
        }
      }
      const walk = Array.isArray(trail) && trail[leg] ? drawn(leg) : []
      if (!walk.length) for (let cell = cells[leg]; cell !== undefined; cell = from.get(cell)) walk.push(cell)
      outside ||= walk.some(cell => Math.min(cell % width, width - cell % width, Math.floor(cell / width), height - Math.floor(cell / width)) < 12)
      for (const [colour, size] of [[paint.ink, 2], [paint.trail, 1]]) walk.forEach((cell, step) => {
        if (step % 7) return
        const x = cell % width, y = lifted(x, Math.floor(cell / width))
        for (let j = -size; j <= size; j++) for (let i = -size; i <= size; i++) if (Math.abs(i) + Math.abs(j) < size + 2) put(x + i, y + j, colour)
      })
    }
  }
  if (outside && metres < 5000) return draw({ ...arguments[0], metres: metres * 1.12 })
  const flat = await sharp(pixels, { raw: { width, height, channels: 3 } }).png({ palette: true, colours: 48, dither: 0 }).toBuffer()
  const { size } = await sharp(flat).webp({ lossless: true, effort: 6 }).toFile(`${outdir}/${name}.webp`)
  // Marks closer than their own size are moved apart.
  const spots = points.map(point => { const [x, y] = at(point); return [x / width * 100, lifted(x, y) / height * 100] }), apart = 8
  for (let round = 0; round < 60; round++) for (const a of spots) for (const b of spots) {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]], gap = Math.hypot(dx, dy)
    if (a !== b && gap < apart) for (const axis of [0, 1]) { const push = ([dx, dy][axis] || 0.1) / (gap || 1) * (apart - gap) / 2; a[axis] -= push; b[axis] += push }
  }
  return { size, spots: spots.map(spot => spot.map(value => Math.round(value * 10) / 10)) }
}

const only = process.argv[3], wanted = name => !only || name.startsWith(only), boards = []
// The frame of build_city.py
if (wanted('city')) console.log('city', (await draw({ name: 'city', width: 380, height: 400, centre: [37.4005, 127.2895], metres: 29_600, up: 0.6 })).size)
for (const file of readdirSync(places).filter(file => file.endsWith('.json'))) {
  const area = JSON.parse(readFileSync(places + file, 'utf8')), name = file.slice(0, -5), points = area.places.map(place => [place.latitude, place.longitude])
  const [low, high] = [Math.min, Math.max].map(pick => [0, 1].map(axis => pick(...points.map(point => point[axis]))))
  const width = 264, height = 250, metres = Math.max(1200, (high[1] - low[1]) * 88_400 * 1.25, (high[0] - low[0]) * 111_000 * width / height * 1.5)
  const centre = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2]
  if (wanted(name)) {
    const { size, spots } = await draw({ name, width, height, centre, metres, up: 0.6, points, trail: area.places.some(place => place.path) ? area.places.map(place => place.path) : true })
    boards.push(`  '${area.program.name}': { ${spots.map((spot, index) => `'${area.places[index].name}': [${spot}]`).join(', ')} },\n`)
    console.log(name, size)
    await draw({ name: name + '-small', width: 96, height: 96, centre: points[0], metres: 560, up: 0.5 })
  }
  for (const place of area.places) {
    const id = (place.osm ?? place.record).replace('/', '-')
    if (wanted(id)) await draw({ name: id, width: 240, height: 160, centre: [place.latitude, place.longitude], metres: 720, up: 0 })  // mission-map.tsx uses the same width
  }
}
if (!only) writeFileSync('src/entities/quest/course-boards.ts', `// Written by db/places/build_boards.mjs
/** Photo points of each course on its map, in percent from the left and the top. */
export const courseBoards: Record<string, Record<string, [number, number]>> = {\n${boards.join('')}}\n`)
