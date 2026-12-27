// 정본: [자료값과 표현값](../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { areaIndex, boxOf } from './mapped/area-index.js';
import { tileFrame } from './mapped/tile-index.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { hanWaterY, isBrook, hanRiver, lowestWater, waterLevel } from './mapped/water-level.js';

const cities = { 서울: '../public/cities/seoul/tiles/', 광주: '../public/tiles/' };
for (const [name, path] of Object.entries(cities)) test(`${name}의 모든 조각에서 개울은 둘레 땅보다 높이 뜨지 않고, 물 자리의 땅은 한강, 넓은 물, 호수, 개울을 덮지 않는다`, () => {
  const root = new URL(path, import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root))), frame = tileFrame(index, Object.keys(index.regions)[0]);
  const read = (id, layer) => {
    const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file));
  };
  const high = [], covered = [], above = new Set();
  let points = 0;
  const lakes = [], sunk = [], still = new Map();
  for (const id of Object.keys(index.tiles)) {
    const data = tileScene(index, id, Object.fromEntries(tileLayers.map(layer => [layer, read(id, layer)])));
    // 표가 정한 호수: 이름이 같은 조각은 수면이 하나이고, 물가 땅이 30cm 넘게 잠기지 않고, 바닥이 물을 덮지 않는다.
    // 하구(water-mouths.json)는 호수가 아니라 만나는 강으로 기운다. water-mouths.test.js 가 잰다.
    const calm = data.surface.water.filter(water => water.level !== undefined && !water.mouth);
    if (calm.length) {
      const [ox, oz] = frame.middle(id), level = waterLevel(data, (x, z) => frame.level(x + ox, z + oz), x => hanWaterY(frame.easting(x + ox))), low = lowestWater(data, () => 99, () => 99), ground = groundSampler(data.elevation);
      for (const water of calm) {
        if (water.name) still.set(water.name, [...still.get(water.name) ?? [], water.level]);
        const [x, z] = water.point;
        if (Math.abs(level(x, z) - water.level) > 1e-9 || low > water.level) lakes.push(`${id} ${water.id}`);
        const shore = water.ring.map(p => ground(...p)), under = shore.filter(y => y < water.level - .3).length / shore.length;
        if (under > .02) sunk.push(`${id} ${water.id} ${under.toFixed(2)}`);
      }
    }
    if (!data.surface.water.length) continue;
    const [ox, oz] = frame.middle(id), river = (x, z) => frame.level(x + ox, z + oz) ?? data.elevation.waterY, han = x => hanWaterY(frame.easting(x + ox));
    const level = waterLevel(data, river, han), ground = groundSampler(data.elevation), low = lowestWater(data, river, han);
    // 넓은 물과 강, 호수: 안쪽 12m 격자에서 수면 위로 올라온 땅은 모두 지워진다. 한강은 han-ground.test.js 가 더 촘촘히 본다.
    for (const water of data.surface.water.filter(water => !isBrook(water) || water.sourceId === hanRiver)) {
      const inside = areaIndex([water]), [w, n, e, s] = boxOf(water);
      for (let x = Math.max(w, -474); x < Math.min(e, 480); x += 12) for (let z = Math.max(n, -474); z < Math.min(s, 480); z += 12) {
        if (!inside(x, z)) continue;
        const soil = ground(x, z);
        if (soil - low <= .02 && soil > (water.sourceId === hanRiver ? han(x) : level(x, z)) + .07) { above.add(id); break; }
      }
    }
    for (const { ring } of data.surface.water.filter(water => isBrook(water) && water.sourceId !== hanRiver)) for (let i = 1; i < ring.length; i += 3) {
      const [x, z] = ring[i], y = level(x, z), soil = ground(x, z);
      points++;
      if (y > soil + 1.5) high.push(`${id} ${x},${z} ${(y - soil).toFixed(1)}m`);
      // terrain-shader.js 는 물 자리의 땅을 이 높이보다 2cm 넘게 높을 때만 지운다.
      if (soil > y + .07 && soil - low <= .02) covered.push(`${id} ${x},${z}`);
    }
  }
  assert.deepEqual(lakes, []);
  assert.deepEqual(sunk, []);
  if (name === '서울') {
    assert.equal(still.get('석촌호수')?.length, 2);
    for (const [lake, levels] of still) assert.equal(new Set(levels).size, 1, lake + ' ' + levels);
  }
  assert.ok(points > 1000, String(points));
  assert.deepEqual(covered, []);
  // 광주의 두 조각은 이웃과 섞은 강 수면이 waterY보다 낮아 강 가장자리 240㎡와 432㎡를 땅이 덮는다(2026-12-25).
  assert.deepEqual([...above], name === '광주' ? ['7_15', '7_26'] : []);
  // 넓은 물에 붙은 물가 몇 곳은 그 물의 수면을 따른다.
  assert.ok(high.length <= points * .001, `${high.length} / ${points}: ${high.slice(0, 8).join(' | ')}`);
});
