// 정본: 남산의 두 공원 안내도와 놀이시설
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { loadTileIndex, loadTile, tileScene } from '../src/mapped/load-tiles.js';
import { readJson } from '../src/mapped/load-scene.js';
import { epsg5186 } from '../src/mapped/tile-index.js';
import { containsPoint } from '../src/mapped/polygon-coverage.js';

// Leave two pixels beyond the print so clipping does not add a stroke to the edge.
function clip(points) {
  for (const [axis, edge, sign] of [[0, -2, 1], [0, 422, -1], [1, -2, 1], [1, 240, -1]]) {
    const next = [];
    let a = points.at(-1);
    for (const b of points) {
      const first = (a[axis] - edge) * sign >= 0, last = (b[axis] - edge) * sign >= 0;
      if (first !== last) {
        const t = (edge - a[axis]) / (b[axis] - a[axis]);
        next.push(a.map((v, i) => v + t * (b[i] - v)));
      }
      if (last) next.push(b);
      a = b;
    }
    points = next;
  }
  const pixels = points.map(p => p.map(Math.round).join(',')).filter((p, i, all) => p !== all.at(i - 1));
  return pixels.length >= 2 ? 'M' + pixels.join(' ') + 'Z' : '';
}

export async function parkMaps() {
  const base = new URL('../public/cities/seoul/', import.meta.url).href;
  const opts = { fetcher: async url => new Response(await readFile(new URL(url))) };
  const index = await loadTileIndex(base, opts);
  const { west, north } = index.grid;
  const { places } = JSON.parse(await readFile(new URL('../../db/places/seoul/namsan.json', import.meta.url)));
  const tiles = await Promise.all(['-12_0', '-12_1'].map(async id => {
    const { bytes } = await loadTile(base, index, id, opts);
    return tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, readJson(v)])));
  }));
  const maps = {};
  for (const [record, way, width] of [['OA-394/18', '244397333', 600], ['std-15012890/11170-00010', '878546385', 110]]) {
    const { longitude, latitude, name } = places.find(p => p.record === record);
    const [x, y] = epsg5186(longitude, latitude);
    const layers = { green: [], wood: [], water: [], buildings: [], roads: [], paths: [] };
    let inside = false;
    for (const { manifest, structures, surface, mobility } of tiles) {
      const [a, b] = manifest.anchor, cx = x - west - a, cz = north - y - b;
      inside ||= surface.green.some(s => s.sourceId === 'osm/way/' + way && containsPoint(s, [cx, cz]));
      const point = ([u, v]) => [Math.round(210 + (u - cx) * 420 / width), Math.round(119 + (v - cz) * 420 / width)];
      function add(layer, { ring, holes }) {
        const outer = clip(ring.map(point));
        if (outer) layers[layer].push(outer + holes.map(h => clip(h.map(point))).join(''));
      }
      for (const s of surface.green) add(s.role === 'wood' ? 'wood' : 'green', s);
      for (const s of surface.water) add('water', s);
      for (const s of structures.buildings) add('buildings', s);
      for (const s of mobility.roads) add(['steps', 'path', 'footway'].includes(s.role) ? 'paths' : 'roads', s);
    }
    if (!inside) throw Error(name + ' 등록 좌표와 공원 경계 불일치');
    maps[name] = { width, layers };
  }
  return maps;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await writeFile(new URL('../src/world-real/namsan-park-maps.json', import.meta.url), JSON.stringify(await parkMaps()) + '\n');
}
