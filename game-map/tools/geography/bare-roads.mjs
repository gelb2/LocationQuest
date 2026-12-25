// 지면 도로 가운데 포장이 없는 곳을 찾을 자료를 조각마다 표준 출력으로 낸다. road_paving.py가 부른다.
// 정본: design/TERRAIN-DATA-CANON.md#포장이-빠진-도로
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { recordsOf } from '../../src/mapped/street-records-of.js';
import { tunnelBodies, withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { deckKey, withBridges } from '../../src/mapped/bridge-grade.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';
import { lanePavingOf, withLanePaving } from '../../src/mapped/lane-paving.js';
import { sections, withViaducts } from '../../src/mapped/viaducts.js';

const tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', tiles)));
const own = name => JSON.parse(readFileSync(new URL('../../src/world-real/' + name, import.meta.url)));
const paving = own('tunnel-paving.json'), tunnels = own('tunnel-records.json'), bridges = own('bridges.json'), cell = 2;
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
};
const shape = ({ ring, holes = [] }) => ({ ring, holes });
/** 땅이 서울시 상판보다 높아 상판을 덮은 칸. 상판의 길은 그 자리에서 땅 위로 이어진다. */
function buried(id, data, half) {
  const decks = data.mobility.bridges.filter(deck => deck.role === 'official_deck_outline' && !bridges[id]?.drop?.includes(deckKey(deck)));
  if (!decks.length) return [];
  withTunnels(data, paving[id], tunnels[id]); withLanePaving(data, lanePavingOf(id)); withBridges(data, bridges[id] ?? {});
  const { roadAt } = tileGrounds(data);
  return data.mobility.bridges.filter(deck => deck.role === 'official_deck_outline' && deck.strip === undefined).map(deck => {
    const xs = deck.ring.map(p => p[0]), zs = deck.ring.map(p => p[1]), rows = [];
    for (let z = Math.max(-half, Math.floor(Math.min(...zs))); z < Math.min(half, Math.max(...zs)); z += cell) for (let x = Math.max(-half, Math.floor(Math.min(...xs))), run; x < Math.min(half, Math.max(...xs)) + cell; x += cell) {
      const p = [x + cell / 2, z + cell / 2], under = x < half && containsPoint(deck, p) && roadAt(...p) > deck.deckY;
      if (under && !run) rows.push(run = [x, z, x + cell, z + cell]); else if (under) run[2] = x + cell; else run = undefined;
    }
    return { ring: deck.ring, holes: deck.holes ?? [], rows };
  }).filter(({ rows }) => rows.length);
}
for (const id of Object.keys(index.tiles)) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));
  const made = new URL(`../../src/world-real/viaducts/${id}.json`, import.meta.url);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  const { street, mobility } = data, bodies = tunnelBodies(data);
  const surfaces = street.roadSurfaces.flatMap(item => paving[id]?.[item.id] ?? [item]);
  const drives = mobility.roads.filter(road => !roadIsFootpath(road));
  const row = {
    id, half: index.grid.size / 2,
    motorways: recordsOf(data).filter(row => row.role === 'motorway' && row.ring).map(shape),
    paved: [...surfaces, ...mobility.roads.filter(road => !road.recorded && road.source === 'osm'), ...mobility.bikePaths].map(shape),
    // 건물, 물, 산속은 땅에 칠하지 않는다.
    off: [...data.structures.buildings, ...bodies].map(shape), water: data.surface.water.map(shape),
    decks: [...mobility.bridges.map(({ ring }) => ring), ...(data.viaducts?.strips ?? []).map(strip => { const rows = sections(strip); return [...rows.map(row => row.l), ...rows.map(row => row.r).reverse()]; })],
    lanes: drives.filter(road => road.recorded).flatMap(road => (road.centerlines ?? []).map(line => ({ name: road.name, role: road.role, width: road.widthM, tunnel: Boolean(road.tunnel), bridge: Boolean(road.bridge), line }))),
  };
  // 다리와 진입로를 땅에 얹은 뒤 잰다. 위의 자료를 다 적은 다음에 부른다.
  process.stdout.write(JSON.stringify({ ...row, buried: buried(id, data, row.half) }) + '\n');
}
