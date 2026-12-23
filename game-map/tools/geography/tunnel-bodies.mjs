// 산속에 묻힌 터널 구간의 외곽을 조각마다 표준 출력으로 낸다. tunnel_paving.py가 부른다. 정본: design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { tunnelBodies, withTunnelRecords } from '../../src/mapped/tunnel-mouths.js';
import { withViaducts } from '../../src/mapped/viaducts.js';

const tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', tiles))), out = {};
const added = JSON.parse(readFileSync(new URL('../../src/world-real/tunnel-records.json', import.meta.url)));
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path);
};
for (const id of Object.keys(index.tiles)) {
  const street = read(id, 'street');
  if (!street.includes('tunnel_area') && !added[id]) continue;
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(name === 'street' ? street : read(id, name))])));
  const made = new URL(`../../src/world-real/viaducts/${id}.json`, import.meta.url);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  const bodies = tunnelBodies(withTunnelRecords(data, added[id]));
  if (bodies.length) out[id] = { bodies, surfaces: data.street.roadSurfaces.map(({ id, ring, holes = [] }) => ({ id, ring, holes })) };
}
process.stdout.write(JSON.stringify(out));
