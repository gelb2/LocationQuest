// 정본: [서울의 대표 장소](../../../design/TERRAIN-DATA-CANON.md#서울의-대표-장소)
// The places a region lists by name (`featured` in its city's region list: { record: name }), looked up in the city's tiles and in its courses' records.
// Run by itself it writes only the places layer of regions already made, with their manifests, rings and build records:
// LQ_CITY=seoul node game-map/tools/geography/featured_places.mjs [region id]...   (every region with `featured` without an id)
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { epsg5186 } from '../../src/mapped/tile-index.js';
import { groundSampler } from '../../src/mapped/spatial.js';

const map = new URL('../../', import.meta.url).pathname;
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const read = file => JSON.parse(readFileSync(file));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

/** WGS84 of an EPSG:5186 point, by Newton's steps on the forward series. */
export function wgs84(east, north) {
  let [lon, lat] = [127 + (east - 200000) / 88500, 38 + (north - 600000) / 110940];
  for (let step = 0; step < 6; step++) {
    const [e, n] = epsg5186(lon, lat), [e1] = epsg5186(lon + 1e-5, lat), [, n1] = epsg5186(lon, lat + 1e-5);
    lon -= (e - east) / ((e1 - e) / 1e-5);
    lat -= (n - north) / ((n1 - n) / 1e-5);
  }
  return [round(lon, 7), round(lat, 7)];
}

const areaOf = (ring = []) => Math.abs(ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % ring.length]; return sum + x * nz - nx * z; }, 0)) / 2;

/** Finds the records in the city's tiles, and answers `(featured, origin) => landmarks` for a region whose frame starts at `origin` [east, north]. */
export function featuredPlaces(city, refs) {
  const tilesDir = map + 'public/' + city.path + 'tiles/', { west, north, size } = read(tilesDir + 'index.json').grid, half = size / 2;
  const tileNames = readdirSync(tilesDir).filter(name => /^-?\d+_-?\d+$/.test(name));
  const layer = (id, name) => { const file = tilesDir + id + '/' + readdirSync(tilesDir + id).find(file => file.startsWith(name + '-') && file.includes('.json')), bytes = readFileSync(file); return JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes).data; };
  const middle = id => { const [e, s] = id.split('_').map(Number); return [west + size * e + half, north - size * s - half]; };
  const wanted = new Set(refs), found = new Map();
  for (const id of tileNames) {
    const [e, n] = middle(id);
    for (const [name, type] of [['surface', 'green'], ['mobility', 'bridges'], ['structures', 'buildings']]) for (const { id: own, sourceId = own, source, point, ring } of layer(id, name)[type] ?? []) {
      if (!wanted.has(sourceId)) continue;
      // A park cut at the tiles' edges stands where its largest piece is.
      const area = areaOf(ring);
      if (!(found.get(sourceId)?.area >= area)) found.set(sourceId, { area, source, east: e + point[0], north: n - point[1] });
    }
  }
  // What the tiles do not keep (points, and grounds without a park) stands where the courses' record puts it.
  const courses = dirname(map + city.regions) + '/courses.json';
  for (const { stops } of existsSync(courses) ? read(courses) : []) for (const { evidence } of stops) for (const { dataset, record, at } of evidence) {
    const ref = 'osm/' + record;
    if (dataset !== 'osm' || !at || !wanted.has(ref) || found.has(ref)) continue;
    const [lat, lon] = at, [e, n] = epsg5186(lon, lat);
    found.set(ref, { source: 'osm', east: e, north: n });
  }
  const lost = refs.filter(ref => !found.has(ref));
  if (lost.length) throw new Error('no record in the tiles or the courses: ' + lost.join(', '));
  const grounds = new Map();
  const heightAt = (east, up) => {
    const id = [Math.floor((east - west) / size), Math.floor((north - up) / size)].join('_'), [e, n] = middle(id);
    if (!grounds.has(id)) grounds.set(id, groundSampler(layer(id, 'elevation')));
    return grounds.get(id)(east - e, n - up);
  };
  return (featured, [east0, north0]) => Object.entries(featured).map(([ref, title]) => {
    const { source, east, north: up } = found.get(ref);
    return { id: ref.replace(/\W/g, '-'), title, ref, kind: 'landmark', source, point: [round(east - east0), round(north0 - up)], wgs84: wgs84(east, up),
      baseY: round(heightAt(east, up)), use: 'map_landmark', fieldValidated: false };
  });
}

function rewrite(cityId, asked) {
  const city = read(map + 'geodata/cities.json').cities[cityId], out = map + 'public/' + city.path, records = dirname(map + city.regions) + '/';
  const regions = read(map + city.regions).filter(({ id, featured }) => featured && (!asked.length || asked.includes(id)));
  const places = featuredPlaces(city, [...new Set(regions.flatMap(({ featured }) => Object.keys(featured)))]);
  const { regions: origins } = read(out + 'tiles/index.json'), builds = read(records + 'builds.json');
  const command = `LQ_CITY=${cityId} node game-map/tools/geography/featured_places.mjs`;
  for (const { id, featured } of regions) {
    const dir = out + 'data/' + id + '/', manifest = read(dir + 'manifest.json'), landmarks = places(featured, origins[id]);
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, layer: 'places', data: { landmarks } })), digest = sha(bytes), file = 'places-' + digest.slice(0, 12) + '.json';
    if (manifest.layers.places.file !== file) rmSync(dir + manifest.layers.places.file);
    writeFileSync(dir + file, bytes);
    manifest.layers.places = { file, sha256: digest, bytes: bytes.length };
    manifest.counts.landmarks = landmarks.length;
    const layers = Object.fromEntries(Object.entries(manifest.layers).map(([name, layer]) => [name, layer.sha256]));
    manifest.revision = sha(JSON.stringify({ catalog: read(records + id + '.json'), layers }) + '\n');
    writeFileSync(dir + 'manifest.json', JSON.stringify(manifest));
    const ringFile = out + 'rings/' + id + '/manifest.json';
    writeFileSync(ringFile, JSON.stringify({ ...read(ringFile), scene: manifest.revision }));
    const entry = builds.regions[id];
    Object.assign(entry, { commands: [...entry.commands.filter(line => line !== command), command], manifest: sha(readFileSync(dir + 'manifest.json')), revision: manifest.revision, layers, ring: sha(readFileSync(ringFile)) });
    console.log(id, landmarks.map(({ title }) => title).join(' / '));
  }
  writeFileSync(records + 'builds.json', JSON.stringify(builds, null, 1) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) rewrite(process.env.LQ_CITY || 'seoul', process.argv.slice(2));
