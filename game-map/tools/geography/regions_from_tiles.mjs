// 정본: [구역을 더할 때 정한 것](../../../design/TERRAIN-DATA-CANON.md#구역을-더할-때-정한-것)
// Makes a map region for each recorded course outside the regions, from the city's tiles instead of the raw files.
// node game-map/tools/geography/regions_from_tiles.mjs <course id>...   (course ids as in db/places/walk-<id>.json)
// LQ_CITY=seoul node game-map/tools/geography/regions_from_tiles.mjs <region id>...   (a region of the city's own list, with its box
//   and the OpenStreetMap features to name in `featured`): the city's tiles, region list and records, as geodata/cities.json names them.
// The region's box holds the course's places and 200 m around them, its frame is the box's middle in EPSG:5186 as every region's,
// and its layers hold the tiles' features that lie wholly within the box and 800 m around it (less where a layer would pass 1.9 MB),
// moved into that frame (lamps and signals within 330 m).
// Its places are named parks, bridges and buildings of the tiles inside the box. It is added to geodata/regions.json and to the tiles' list,
// and geodata/builds.json records the command and the hashes of what it made (the build record test reads them).
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { epsg5186 } from '../../src/mapped/tile-index.js';
import { groundSampler } from '../../src/mapped/spatial.js';

const root = new URL('../../../', import.meta.url).pathname, map = root + 'game-map/';
const cities = JSON.parse(readFileSync(map + 'geodata/cities.json')), cityId = process.env.LQ_CITY || cities.default, city = cities.cities[cityId];
const own = cityId === cities.default, publicDir = map + 'public/' + city.path, tilesDir = publicDir + 'tiles/';
const regionsFile = map + city.regions, catalogs = dirname(regionsFile) + '/';
const margin = 200, pitch = 12, near330 = 330, layerLimit = 1_900_000;
const index = JSON.parse(readFileSync(tilesDir + 'index.json')), { west: gridWest, north: gridNorth, size } = index.grid, half = size / 2;
const regions = JSON.parse(readFileSync(regionsFile));
const build = JSON.parse(readFileSync(map + city.record)).build;
// Gwangju's regions take their sources' descriptions from 도척면's; another city's from its own list of sources.
const template = JSON.parse(readFileSync(map + (own ? 'geodata/docheok.json' : city.catalog)));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

/** WGS84 of an EPSG:5186 point, by Newton's steps on the forward series. */
function wgs84(east, north) {
  let [lon, lat] = [127 + (east - 200000) / 88500, 38 + (north - 600000) / 110940];
  for (let step = 0; step < 6; step++) {
    const [e, n] = epsg5186(lon, lat), [e1] = epsg5186(lon + 1e-5, lat), [, n1] = epsg5186(lon, lat + 1e-5);
    lon -= (e - east) / ((e1 - e) / 1e-5);
    lat -= (n - north) / ((n1 - n) / 1e-5);
  }
  return [round(lon, 7), round(lat, 7)];
}

const tileCenter = id => { const [e, s] = id.split('_').map(Number); return [gridWest + size * e + half, gridNorth - size * s - half]; };
// A layer is plain, or packed where its city keeps its layers packed (pack_tiles.py).
const layer = (id, name) => { const file = tilesDir + id + '/' + readdirSync(tilesDir + id).find(file => file.startsWith(name + '-') && file.includes('.json')), bytes = readFileSync(file); return JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes).data; };

// Coordinates are moved wherever a feature keeps points; directions (axis, toRoad) and a building's shops (floor and name) stay.
const pointKeys = new Set(['point', 'center', 'endpoints']), lineKeys = new Set(['ring', 'path', 'divider']), nestKeys = new Set(['holes', 'centerlines', 'flows', 'weirs']);
function moved(feature, [dx, dz]) {
  const point = ([x, z]) => [round(x + dx), round(z + dz)];
  const out = {};
  for (const [key, value] of Object.entries(feature)) {
    if (pointKeys.has(key) && Array.isArray(value) && typeof value[0] === 'number') out[key] = point(value);
    else if (key === 'endpoints' || lineKeys.has(key)) out[key] = value.map(point);
    else if (nestKeys.has(key)) out[key] = value.map(line => line.map(point));
    else if (key === 'middles') out[key] = value.map(middle => ({ ...middle, path: middle.path.map(point) }));
    else if (key === 'markings') out[key] = value.map(marking => ({ ...marking, points: marking.points.map(point) }));
    else out[key] = value;
  }
  return out;
}
const pointsOf = feature => [feature.point, ...(feature.ring ?? []), ...(feature.holes ?? []).flat(), ...(feature.path ?? [])].filter(Boolean);

/** A course of Gwangju: its places and its box (the places and 200 m around them). A region of another city: its listed box and its middle. */
function regionSpec(course) {
  if (!own) {
    const listed = regions.find(item => item.id === course);
    if (!listed) throw new Error(course + ' is not in ' + city.regions);
    const [w, s, e, n] = listed.bbox;
    return { title: listed.title, bbox: listed.bbox, places: [{ longitude: (w + e) / 2, latitude: (s + n) / 2 }], featured: listed.featured ?? {} };
  }
  const file = root + 'db/places/walk-' + course + '.json', walk = JSON.parse(readFileSync(file)), places = walk.places;
  const lats = places.map(p => p.latitude), lons = places.map(p => p.longitude), middleLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const dLon = margin / (111320 * Math.cos(middleLat * Math.PI / 180)), dLat = margin / 110940;
  return { title: walk.program.name.replace(/ 걷기$/, ''), places, featured: {},
    bbox: [round(Math.min(...lons) - dLon, 4), round(Math.min(...lats) - dLat, 4), round(Math.max(...lons) + dLon, 4), round(Math.max(...lats) + dLat, 4)] };
}

function makeRegion(course, reach) {
  const { title, bbox, places, featured } = regionSpec(course);
  const origin = [round((bbox[0] + bbox[2]) / 2, 4), round((bbox[1] + bbox[3]) / 2, 4)], [east0, north0] = epsg5186(...origin);
  const local = (lon, lat) => { const [e, n] = epsg5186(lon, lat); return [e - east0, north0 - n]; };
  const corners = [[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[0], bbox[3]], [bbox[2], bbox[3]]].map(([lon, lat]) => local(lon, lat));
  const focus = [Math.min(...corners.map(c => c[0])), Math.min(...corners.map(c => c[1])), Math.max(...corners.map(c => c[0])), Math.max(...corners.map(c => c[1]))].map(v => round(v));
  const bounds = [focus[0] - reach, focus[1] - reach, focus[2] + reach, focus[3] + reach].map(v => round(v));
  const inside = ([x, z], box = bounds) => x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3];
  // The tiles under the bounds, each with where its middle lies in the region's frame.
  const tiles = Object.keys(index.tiles).map(id => { const [e, n] = tileCenter(id); return { id, shift: [e - east0, north0 - n] }; })
    .filter(({ shift: [x, z] }) => x + half > bounds[0] && x - half < bounds[2] && z + half > bounds[1] && z - half < bounds[3]);
  const names = { surface: ['water', 'green', 'riverZone'], mobility: ['roads', 'bikePaths', 'bridges'], structures: ['buildings'], vegetation: ['trees'],
    street: ['roadSurfaces', 'crosswalks', 'humps', 'parkingLots', 'lamps', 'stops', 'signals', 'fences'] };
  const layers = Object.fromEntries(Object.entries(names).map(([name, types]) => [name, Object.fromEntries(types.map(type => [type, []]))]));
  const seen = new Set();
  for (const { id, shift } of tiles) for (const [name, types] of Object.entries(names)) {
    const data = layer(id, name);
    for (const type of types) for (const feature of data[type] ?? []) {
      const item = moved(feature, shift);
      if (!pointsOf(item).every(point => inside(point))) continue;
      // As collect_region.py: lamps, signs and signals show only within 320 m of a camera over the region, so they are kept within 330 m of the box.
      if ((type === 'lamps' || type === 'signals') && !inside(item.point, [focus[0] - near330, focus[1] - near330, focus[2] + near330, focus[3] + near330])) continue;
      // A feature cut at a tile's edge comes from each tile under the same id.
      if (seen.has(item.id)) item.id = item.id + '@' + id;
      seen.add(item.id);
      layers[name][type].push(item);
    }
  }
  // Heights: every point of the grid reads the tile that holds it.
  const grounds = new Map(tiles.map(({ id, shift }) => [id, { ground: groundSampler(layer(id, 'elevation')), shift, elevation: layer(id, 'elevation') }]));
  const holder = (x, z) => tiles.find(({ shift: [sx, sz] }) => x >= sx - half && x < sx + half && z >= sz - half && z < sz + half) ?? tiles[0];
  const gridOrigin = [Math.floor((bounds[0] - pitch) / pitch) * pitch, Math.floor((bounds[1] - pitch) / pitch) * pitch];
  const cols = Math.ceil((bounds[2] + pitch - gridOrigin[0]) / pitch) + 1, rows = Math.ceil((bounds[3] + pitch - gridOrigin[1]) / pitch) + 1, heights = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const x = gridOrigin[0] + col * pitch, z = gridOrigin[1] + row * pitch, { id, shift: [sx, sz] } = holder(x, z);
    heights.push(round(grounds.get(id).ground(x - sx, z - sz)));
  }
  // Land cover in 10 m cells, as build_cover lays it out around the frame's middle.
  const coverReach = Math.ceil(Math.max(...bounds.map(Math.abs)) / 10 + 2) * 10, coverCount = coverReach * 2 / 10 + 1;
  let cells = '';
  for (let row = 0; row < coverCount; row++) for (let col = 0; col < coverCount; col++) {
    const x = -coverReach + col * 10, z = -coverReach + row * 10, { id, shift: [sx, sz] } = holder(x, z), cover = grounds.get(id).elevation.cover;
    const c = Math.min(cover.cols - 1, Math.max(0, Math.round((x - sx - cover.origin[0]) / cover.pitch))), r = Math.min(cover.rows - 1, Math.max(0, Math.round((z - sz - cover.origin[1]) / cover.pitch)));
    cells += cover.cells[r * cover.cols + c];
  }
  const underFocus = tiles.filter(({ shift: [x, z] }) => x + half > focus[0] && x - half < focus[2] && z + half > focus[1] && z - half < focus[3]);
  const elevation = { source: 'contours', kind: 'dtm', verticalReference: 'EGM2008 water level · city contours', datumM: 0, origin: gridOrigin, pitch, cols, rows,
    waterY: Math.min(...underFocus.map(({ id }) => grounds.get(id).elevation.waterY)), rawRangeM: [Math.min(...heights), Math.max(...heights)], heights,
    cover: { origin: [-coverReach, -coverReach], pitch: 10, cols: coverCount, rows: coverCount, cells } };
  // Named parks, bridges and buildings of OpenStreetMap and the city's bridge record inside the box, nearest the places first.
  const shrunk = [focus[0] + 20, focus[1] + 20, focus[2] - 20, focus[3] - 20], spots = places.map(p => local(p.longitude, p.latitude));
  const near = point => Math.min(...spots.map(([x, z]) => Math.hypot(x - point[0], z - point[1])));
  // The features the region's list names come first, in its order.
  const named = Object.keys(featured), rank = item => named.includes(item.sourceId) ? named.indexOf(item.sourceId) - 1e9 : near(item.point);
  const spotted = [...layers.surface.green.filter(item => item.source === 'osm' && item.name), ...layers.mobility.bridges.filter(item => item.source === 'bridges' && item.name),
    ...layers.structures.buildings.filter(item => item.source === 'osm' && (item.name || named.includes(item.sourceId)))].filter(item => item.sourceId).sort((a, b) => rank(a) - rank(b));
  // Where the box holds none of them, the nearest around it; where OpenStreetMap names nothing there, the buildings the register names.
  const candidates = [spotted.filter(item => inside(item.point, shrunk)), spotted, layers.structures.buildings.filter(item => item.name && item.sourceId).sort((a, b) => rank(a) - rank(b))].find(list => list.length) ?? [];
  const titles = new Set(), landmarks = [];
  for (const item of candidates) {
    // The bridge record calls a bridge without a name 무명교.
    const name = featured[item.sourceId] ?? item.name;
    if (titles.has(name) || name === '무명교' || landmarks.length >= 4) continue;
    titles.add(name);
    const { id, shift: [sx, sz] } = holder(...item.point), [e, n] = [east0 + item.point[0], north0 - item.point[1]];
    landmarks.push({ id: item.sourceId.replace(/\W/g, '-'), title: name, ref: item.sourceId, kind: 'landmark', source: item.source, point: item.point, wgs84: wgs84(e, n),
      baseY: round(grounds.get(id).ground(item.point[0] - sx, item.point[1] - sz)), use: 'map_landmark', fieldValidated: false });
  }
  if (!landmarks.length) throw new Error(course + ': no named park, bridge or building inside the box');
  layers.places = { landmarks };
  const order = ['elevation', 'surface', 'mobility', 'structures', 'vegetation', 'places', 'street'];
  const files = { elevation, ...layers };
  // The region's sources: the shared records as every region has them; the rest came through the tiles' build.
  const raw = name => build.raw[name] ?? build.raw[name.replace('.json', '.ndjson')];
  const throughTiles = { osm: build.revision, gis_buildings: raw('buildings.json.gz'), building_register: raw('shops.json'), street_objects: build.raw['15120688.bin'] ?? build.raw['street.ndjson.gz'],
    contours: build.raw['15120692.bin'] ?? build.raw['contours.ndjson.gz'], streams: build.raw['15120865.bin'], land_cover: build.revision };
  const sources = Object.fromEntries(Object.entries(template.sources).map(([key, source]) => {
    // Another city's records that reach the region only through its tiles (Seoul's street trees and bridges) carry the tiles' revision.
    if (!throughTiles[key]) return [key, source.sha256 || own ? source : { ...source, sha256: build.revision }];
    const { archive, file, download, ...rest } = source;
    return [key, { ...rest, sha256: throughTiles[key], edition: `${rest.edition ?? ''} · ${city.title} 땅 조각(${build.collected} 빌드, 판본 ${build.revision.slice(0, 12)})에서 잘라 모음`.replace(/^ · /, '') }];
  }));
  const catalog = { id: course, bbox, origin, projection: 'EPSG:5186', reachM: reach, elevationPitch: pitch, elevationMargin: pitch, roadWidths: template.roadWidths, featured: [], sources };
  const out = publicDir + 'data/' + course + '/';
  if (existsSync(out)) rmSync(out, { recursive: true });
  mkdirSync(out, { recursive: true });
  const entries = {}, checks = {}, counts = {};
  for (const name of order) {
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, layer: name, data: files[name] }));
    const digest = sha(bytes), fileName = name + '-' + digest.slice(0, 12) + '.json';
    writeFileSync(out + fileName, bytes);
    entries[name] = { file: fileName, sha256: digest, bytes: bytes.length };
    checks[name] = digest;
    if (name !== 'elevation') for (const [type, list] of Object.entries(files[name])) counts[type] = list.length;
  }
  const manifest = { schemaVersion: 1, id: course, revision: sha(JSON.stringify({ catalog, layers: checks }) + '\n'), projection: 'EPSG:5186', originWgs84: origin, bboxWgs84: bbox,
    bounds, focus, axes: { x: 'east', y: 'up', z: 'south' }, units: 'm', layers: entries, sources, counts };
  writeFileSync(out + 'manifest.json', JSON.stringify(manifest));
  // The region holds its surroundings itself: its ring has no layers, so the 2D map asks for nothing more.
  const ring = publicDir + 'rings/' + course + '/';
  if (existsSync(ring)) rmSync(ring, { recursive: true });
  mkdirSync(ring, { recursive: true });
  writeFileSync(ring + 'manifest.json', JSON.stringify({ schemaVersion: 1, id: course, scene: manifest.revision, layers: {} }));
  writeFileSync(catalogs + course + '.json', JSON.stringify(catalog, null, 2) + '\n');
  return { region: { id: course, title, bbox, ...(Object.keys(featured).length ? { featured } : {}) }, origin: [round(east0, 3), round(north0, 3)], counts, landmarks: landmarks.map(item => item.title), reach,
    bytes: Object.values(entries).reduce((sum, e) => sum + e.bytes, 0), largest: Math.max(...Object.values(entries).map(e => e.bytes)) };
}

// A layer may hold 2,000,000 bytes (contract.js). A region of the city's middle draws less around it: 800 m, else 600 m, else 400 m,
// and in a denser city (Seoul) 200 m or nothing.
const reaches = own ? [800, 600, 400] : [800, 600, 400, 200, 0];
const made = process.argv.slice(2).map(course => {
  for (const reach of reaches) {
    const region = makeRegion(course, reach);
    if (region.largest <= layerLimit || reach === reaches.at(-1)) return region;
  }
});
for (const { region, origin } of made) {
  const at = regions.findIndex(item => item.id === region.id);
  if (at >= 0) regions[at] = region; else regions.push(region);
  index.regions[region.id] = origin;
}
// The list keeps the layout Python's json.dumps gives it.
const python = value => Array.isArray(value) ? '[' + value.map(python).join(', ') + ']'
  : value && typeof value === 'object' ? '{' + Object.entries(value).map(([key, item]) => JSON.stringify(key) + ': ' + python(item)).join(', ') + '}' : JSON.stringify(value);
writeFileSync(regionsFile, '[\n' + regions.map(item => '  ' + python(item)).join(',\n') + '\n]\n');
writeFileSync(tilesDir + 'index.json', JSON.stringify(index));
// The record lists the regions in the order of regions.json; a region cut from the tiles has no raw files of its own.
// Another city keeps the record beside its region list.
const buildsFile = own ? map + 'geodata/builds.json' : catalogs + 'builds.json';
const builds = existsSync(buildsFile) ? JSON.parse(readFileSync(buildsFile)) : { regions: {} }, day = new Date().toLocaleDateString('sv', { timeZone: 'Asia/Seoul' });
const recorded = { ...builds.regions };
for (const { region } of made) {
  const manifestBytes = readFileSync(publicDir + 'data/' + region.id + '/manifest.json'), manifest = JSON.parse(manifestBytes);
  recorded[region.id] = { collected: day, cut: 'tiles', raw: {}, commands: [(own ? '' : 'LQ_CITY=' + cityId + ' ') + 'node game-map/tools/geography/regions_from_tiles.mjs ' + region.id], bbox: region.bbox,
    catalog: sha(readFileSync(catalogs + region.id + '.json')), manifest: sha(manifestBytes), revision: manifest.revision,
    layers: Object.fromEntries(Object.entries(manifest.layers).map(([name, layer]) => [name, layer.sha256])), ring: sha(readFileSync(publicDir + 'rings/' + region.id + '/manifest.json')) };
}
builds.regions = Object.fromEntries(regions.map(({ id }) => [id, recorded[id]]).filter(([, entry]) => entry));
writeFileSync(buildsFile, JSON.stringify(builds, null, 1) + '\n');
for (const { region, counts, landmarks, bytes, largest, reach } of made) console.log(region.id, region.title, JSON.stringify(region.bbox), 'reach', reach, 'roads', counts.roads, 'buildings', counts.buildings, 'places', landmarks.join('/'), Math.round(bytes / 1024) + 'KB', 'largest', Math.round(largest / 1024) + 'KB');

// The names over the tiles (areas.json): a cell whose middle lies in one of these regions' boxes takes the region's title,
// unless a region listed before it holds the cell, as tools/geography/tile_areas.py lays them out. Names are `width` base-36 characters each.
{
  const areasFile = tilesDir + 'areas.json', areas = JSON.parse(readFileSync(areasFile)), digits = '0123456789abcdefghijklmnopqrstuvwxyz', cells = areas.cells, step = size / cells;
  const width = areas.digits ?? 1, code = number => number.toString(36).padStart(width, '0');
  const quad = bbox => [[bbox[0], bbox[1]], [bbox[2], bbox[1]], [bbox[2], bbox[3]], [bbox[0], bbox[3]]].map(([lon, lat]) => epsg5186(lon, lat));
  const holds = (ring, x, y) => { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; } return inside; };
  const ids = new Set(made.map(({ region }) => region.id)), earlier = regions.filter(region => !ids.has(region.id)).map(region => quad(region.bbox));
  const added = regions.filter(region => ids.has(region.id)).map(region => {
    if (!areas.names.includes(region.title)) areas.names.push(region.title);
    return { ring: quad(region.bbox), digit: code(areas.names.indexOf(region.title)) };
  });
  if (areas.names.length > digits.length ** width) throw new Error(areas.names.length + ' names do not fit ' + width + ' characters each');
  for (const [id, row] of Object.entries(areas.tiles)) {
    const [east, south] = id.split('_').map(Number), next = row.match(new RegExp('.{' + width + '}', 'g'));
    for (let k = 0; k < cells * cells; k++) {
      const x = gridWest + size * east + (k % cells + .5) * step, y = gridNorth - size * south - (Math.floor(k / cells) + .5) * step;
      if (earlier.some(ring => holds(ring, x, y))) continue;
      const first = added.find(({ ring }) => holds(ring, x, y));
      if (first) next[k] = first.digit;
    }
    areas.tiles[id] = next.join('');
  }
  writeFileSync(areasFile, JSON.stringify(areas));
}
