// 정본: [지형 데이터와 렌더러 인계](../../design/TERRAIN-DATA-CANON.md)
// 공개한 조각에서 근정전·중화전 월대의 옛 담, 월대 밑 포장, 덕수궁 함녕전 서쪽의 겹친 윤곽을 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { within } from '../tools/factory/run/corrections.mjs';

const site = new URL('../public/cities/seoul/', import.meta.url), read = path => JSON.parse(readFileSync(new URL(path, site))), zipped = path => JSON.parse(gunzipSync(readFileSync(new URL(path, site))));
const index = read('tiles/index.json'), current = read('buildings/current.json'), { grid } = index;
const layer = (tile, name) => zipped(`tiles/${tile}/${name}-${index.tiles[tile].layers[name][0].slice(0, 12)}.json.gz`).data;
const yards = JSON.parse(readFileSync(new URL('../tools/factory/run/replaced-yards.json', import.meta.url)));
const centre = tile => { const [x, z] = tile.split('_').map(Number); return [grid.west + (x + .5) * grid.size, grid.north - (z + .5) * grid.size]; };
/** 다른 조각의 점을 home 조각의 좌표로. */
const moved = (from, home) => { const a = centre(from), b = centre(home); return ([x, z]) => [x + a[0] - b[0], z + b[1] - a[1]]; };
/** 모형을 놓은 자리에서 잰 좌표. */
const local = (json, [x, z]) => { const { at, turn } = JSON.parse(readFileSync(new URL(`../tools/factory/models/json/${json}.json`, import.meta.url))).ops[0], dx = x - at[0], dz = z - at[2]; return [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)]; };
const inside = ([x, z], [x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

for (const [json, home, rect] of [['gb-geunjeongjeon', '-13_-3', [-26.6, 26.6, -23.8, 32.4]], ['ds-junghwajeon', '-13_-1', [-22, 22, -22.3, 27.3]]]) {
  test(`${json}: 월대에서 6m 안에 옛 담이 없다`, () => {
    const [x, z] = home.split('_').map(Number), near = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => `${x + i}_${z + j}`)).filter(id => index.tiles[id]?.layers.street);
    const wide = [rect[0] - 6, rect[1] + 6, rect[2] - 6, rect[3] + 6];
    for (const tile of near) for (const wall of layer(tile, 'street').fences ?? []) {
      if (wall.role !== 'retaining_wall') continue;
      for (const p of wall.path) assert.ok(!inside(local(json, moved(tile, home)(p)), wide), `${tile} ${wall.id}`);
    }
  });
}

test('뺀 담과 포장은 조각에 없고 번호는 겹치지 않는다', () => {
  for (const [tile, { drop, add = [] }] of Object.entries(yards.tiles)) {
    const street = layer(tile, 'street'), ids = [...street.fences, ...street.roadSurfaces].map(item => item.id);
    for (const id of drop) assert.ok(!ids.includes(id), id);
    for (const { id } of add) assert.equal(ids.filter(one => one === id).length, 1, id);
  }
});

test('근정전 월대 둘레와 계단 밑은 포장이나 모형이 덮는다', () => {
  const rings = layer('-13_-3', 'street').roadSurfaces.map(item => item.ring), { at, turn } = JSON.parse(readFileSync(new URL('../tools/factory/models/json/gb-geunjeongjeon.json', import.meta.url))).ops[0];
  const place = (x, z) => [at[0] + x * Math.cos(turn) + z * Math.sin(turn), at[2] - x * Math.sin(turn) + z * Math.cos(turn)];
  const bare = [];
  for (let x = -28; x <= 28; x += .5) for (let z = -25; z <= 40; z += .5) {
    if (inside([x, z], [-26.6, 26.6, -23.8, 32.4]) || inside([x, z], [-3.6, 3.6, 32.4, 35.7])) continue;
    const p = place(x, z);
    if (!rings.some(ring => within(ring, p))) bare.push([x, z]);
  }
  assert.deepEqual(bare.slice(0, 5), [], `빈 자리 ${bare.length}곳`);
});

test('덕수궁 함녕전 서쪽 복도 자리에는 행각 하나만 선다', () => {
  const tile = '-13_-1', settings = zipped(`buildings/tiles/${tile}-${current.tiles[tile]}.json.gz`).buildings, { buildings } = layer(tile, 'structures');
  for (const key of ['osm/way/381755269', 'osm/way/181574566', 'osm/way/181574573']) assert.equal(settings[key].part, 'osm/way/181574570', key);
  assert.ok(!buildings.some(item => item.sourceId === 'gis_buildings/11140000202110'));
  // 합친 윤곽(facts.outline)은 틈을 메운 면이 더해지므로, 행각이 대신하는 네 채의 원래 윤곽과 견준다.
  const ours = new Set(['osm/way/181574570', 'osm/way/381755269', 'osm/way/181574566', 'osm/way/181574573']), rings = buildings.filter(item => ours.has(item.sourceId)).map(item => item.ring);
  assert.equal(rings.length, 4);
  // 행각에 들지 않은 채 그려지는 건물의 윤곽을 0.2m 점으로 세어 겹친 넓이를 잰다.
  for (const other of buildings) {
    if (ours.has(other.sourceId) || settings[other.sourceId]?.part) continue;
    const xs = other.ring.map(p => p[0]), zs = other.ring.map(p => p[1]);
    let area = 0;
    for (let x = Math.min(...xs) + .1; x < Math.max(...xs); x += .2) for (let z = Math.min(...zs) + .1; z < Math.max(...zs); z += .2) if (within(other.ring, [x, z]) && rings.some(ring => within(ring, [x, z]))) area += .04;
    assert.ok(area < .1, `${other.sourceId} ${area.toFixed(2)}㎡`);
  }
});
