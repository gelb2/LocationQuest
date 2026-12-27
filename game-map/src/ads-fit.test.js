// 정본: [지상 광고판 자리](../../SKY-ADS-CANON.md#지상-광고판-자리)
// 건물에 거는 광고판 전부를 지도에 실제로 서는 건물 모양(부품 모형·명소 모형·간판·실외기까지)에 대어 본다.
// 벽 전광판은 앞이 드러나고 벽에 붙어 있고 가게 간판을 가리지 않으며, 옥상 판의 다리와 바닥 현수막은 지붕에 닿아 있다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { backGap, bladeOut, liftOf, roofFeet, boardPieces, canonical } from './ads/ground-parts.js';
import { poseOf, readSites, tether } from './ads/sites.js';
import { areaIndex } from './mapped/area-index.js';
import { stopSites } from './mapped/stop-sites.js';
import { seat } from './world-real/scenery.js';
import { tileGrounds } from './world-real/tile-grounds.js';
import { blankSpan } from '../tools/ads/big-cloths.mjs';
import { goodsAround, goodsHit } from '../tools/ads/roof-goods.mjs';
import { boxed, buried, carriageways, drawnBuildings, footOf, hits, standsAlone } from '../tools/ads/stand-clear.mjs';
import { designated, frontAt, insideOf, roofAt, sceneOf, settingsOf, tileShapes, wallView } from '../tools/ads/real-shapes.mjs';

const root = fileURLToPath(new URL('../public/cities/seoul', import.meta.url));
const index = JSON.parse(readFileSync(root + '/tiles/index.json', 'utf8')), settings = settingsOf(root);
const file = JSON.parse(readFileSync(new URL('../public/ads/seoul-ground-sites.json', import.meta.url), 'utf8')), { rule } = file;
/** 땅에 까는 천: 셰이더가 휘는 면과 그려지는 땅 사이(m). */
test('광장의 바닥 현수막 전부가 땅 위 2~8cm에 놓이고, 차도·물·건물·나무에 걸치지 않는다', () => {
  const sites = readSites(file).filter(site => site.kind === 'plaza-cloth'), wrong = [];
  for (const [tile, list] of Object.entries(Object.groupBy(sites, site => site.tile))) {
    const data = sceneOf(root, index, settings, tile), { terrainAt } = tileGrounds(data), built = areaIndex([...data.structures.buildings, ...(data.edge?.buildings ?? []), ...data.surface.water, ...data.street.roadSurfaces.filter(shape => shape.role !== 'sidewalk'), ...data.street.crosswalks]);
    for (const site of list) {
      const { size: [w, h], bed, id } = site, m = poseOf(site), trees = [...data.vegetation?.trees ?? [], ...data.edge?.trees ?? []].filter(({ point }) => Math.hypot(point[0] - site.at[0], point[1] - site.at[2]) < 20);
      for (const [u, v] of grid(13, 9)) {
        const p = (u + .5) * 2, q = (v + .5) * 2, i = Math.min(1, Math.floor(p)), j = Math.min(1, Math.floor(q)), at = (a, b) => bed[b * 3 + a], a = u * w, b = v * h;
        const out = (at(i, j) * (1 - p + i) + at(i + 1, j) * (p - i)) * (1 - q + j) + (at(i, j + 1) * (1 - p + i) + at(i + 1, j + 1) * (p - i)) * (q - j);
        const [x, y, z] = [0, 1, 2].map(k => m[k] * a + m[4 + k] * b + m[8 + k] * out + m[12 + k]), gap = y - terrainAt(x, z);
        if (gap < .015 || gap > .085) { wrong.push(`${id} 땅과 ${gap.toFixed(3)}m`); break; }
        if (built(x, z)) { wrong.push(id + ' 차도·물·건물'); break; }
        if (trees.some(({ point }) => Math.hypot(point[0] - x, point[1] - z) < .6)) { wrong.push(id + ' 나무'); break; }
      }
    }
  }
  assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length}/${sites.length}곳`);
});

test('정류장 광고 면은 지도가 세우는 쉘터의 광고 상자에 붙어 있다', () => {
  // 도심 조각과 여덟 조각마다 하나. 화면이 정류장을 세우는 규칙(서울 지도는 dense)으로 쉘터를 구한다.
  const middle = ['-9_6', '-9_7', '-10_8', '-6_7', '-8_8', '-13_-2', '-13_-1', '-17_0', '-14_0', '-18_0', '-12_-1'];
  const tiles = new Set([...middle, ...Object.keys(index.tiles).filter((_, i) => i % 8 === 0)]), sites = readSites(file).filter(site => site.kind === 'shelter' && tiles.has(site.tile)), afloat = [];
  assert.ok(sites.length > 1500, String(sites.length));
  for (const [tile, list] of Object.entries(Object.groupBy(sites, site => site.tile))) {
    const data = sceneOf(root, index, settings, tile), { roadAt } = tileGrounds(data);
    // 상자의 두 면은 쉘터 가운데에서 가로로 1.884m와 2.056m, 차도 반대쪽으로 1.58m, 바닥에서 1.18m에 있다.
    const faces = stopSites(data, true).filter(stop => stop.roofed).flatMap(stop => { const m = seat(stop, roadAt, { across: 1.2 }).elements; return [2.056, 1.884].map(x => [0, 1, 2].map(k => m[k] * x + m[4 + k] * 1.18 - m[8 + k] * 1.58 + m[12 + k])); });
    for (const { id, at } of list) if (!faces.some(face => Math.hypot(...face.map((v, k) => v - at[k])) < .05)) afloat.push(id);
  }
  assert.deepEqual(afloat.slice(0, 12), [], `${afloat.length}/${sites.length}면이 쉘터 없이 떠 있다`);
});

test('여러 벽을 감싼 전광판은 꺾인 모서리에서 조각의 끝이 맞닿는다', () => {
  const pieces = readSites(file).filter(site => site.share), end = ({ at, facing, size }, side) => [at[0] + Math.cos(facing) * size[0] / 2 * side, at[2] - Math.sin(facing) * size[0] / 2 * side], open = [];
  for (const [i, next] of pieces.entries()) {
    const last = pieces[i - 1];
    if (!next.share[0]) continue;
    const [a, b] = [end(last, 1), end(next, -1)], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (gap > .05) open.push(`${next.id} ${gap.toFixed(2)}m`);
  }
  assert.ok(pieces.length > 40);
  assert.deepEqual(open, []);
});

test('종교 건물, 국가유산, 사진대로 지은 명소·호텔 모형에는 광고가 없고 문화재지정구역 바닥에도 현수막이 없다', () => {
  const { west, north, size } = index.grid, wrong = [];
  for (const [tile, list] of Object.entries(Object.groupBy(readSites(file).filter(site => site.building || site.kind === 'plaza-cloth'), site => site.tile))) {
    const data = sceneOf(root, index, settings, tile), shapes = tileShapes(root, data), items = new Map(data.structures.buildings.map(item => [item.id, item])), [east, south] = tile.split('_').map(Number);
    for (const { id, building, at: [x, , z] } of list) if (building ? items.has(building) && shapes.barred(items.get(building)) : designated([west + size * (east + .5) + x, north - size * (south + .5) - z])) wrong.push(`${id} ${building ?? '지정구역'}`);
  }
  assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length}면`);
});

/** 옥상 위에 서거나 깔리거나 매인 광고. */
const onRoof = new Set(['roof-board', 'roof-screen', 'roof-floor', 'balloon']);

const grid = (across, along) => Array.from({ length: across * along }, (_, i) => [((i % across) + .5) / across - .5, (Math.floor(i / across) + .5) / along - .5]);

test('홀로 서는 광고와 바닥 현수막은 폭 전체가 지도가 그리는 건물과 차도에 걸치지 않는다', () => {
  const scene = tile => index.tiles[tile] && sceneOf(root, index, settings, tile);
  /** 건물이나 차도에 걸친 자리를 적는다. */
  const caught = list => Object.entries(Object.groupBy(list, site => site.tile)).flatMap(([tile, sites]) => {
    const data = scene(tile), solid = boxed(drawnBuildings(data, scene, tile)), ways = boxed(carriageways(data));
    return sites.flatMap(site => {
      const foot = footOf(site), built = hits(solid, foot), roads = hits(ways, foot);
      return [built.length && `${site.id} 건물 ${built[0].id} 폭의 ${Math.round(buried(solid, foot) * 100)}%`, roads.length && `${site.id} 차도 ${roads[0].id} 폭의 ${Math.round(buried(ways, foot) * 100)}%`].filter(Boolean);
    });
  });
  const sites = readSites(file).filter(site => standsAlone(site.kind) || site.kind === 'plaza-cloth');
  assert.ok(sites.filter(site => standsAlone(site.kind)).length > 60);
  assert.deepEqual(caught(sites), []);
  // 고치기 전 자리 넷을 이 검사가 잡아낸다: 매점 지붕, 건물 두 채 사이, 동작대로, 동일로.
  const before = [
    { tile: '-17_3', kind: 'pole-board', at: [-309.5, 26.8, 211.4], facing: -1.907, size: [18, 8] },
    { tile: '-11_-1', kind: 'pole-board', at: [444.7, 31, -64.1], facing: 1.295, size: [8, 4] },
    { tile: '-13_8', kind: 'pole-screen', at: [175.6, 19.5, -21.9], facing: 0.315, size: [5, 3] },
    { tile: '-6_-13', kind: 'plaza-cloth', at: [107.4, 28.3, 122.8], facing: -1.366, size: [20, 10] },
  ];
  const found = caught(before.map((site, i) => ({ ...site, id: String(i) })));
  for (const [i, what] of ['건물', '건물', '차도', '차도'].entries()) assert.ok(found.some(line => line.startsWith(`${i} ${what}`)), `${i} ${what}`);
});

test('건물에 거는 광고판 전부가 실제로 그려지는 벽과 지붕에 붙어 있다', () => {
  const sites = readSites(file).filter(site => site.building), wrong = [], seen = { plain: 0, parts: 0, landmark: 0 };
  for (const [tile, list] of Object.entries(Object.groupBy(sites, site => site.tile))) {
    const data = sceneOf(root, index, settings, tile), shapes = tileShapes(root, data), items = new Map(data.structures.buildings.map(item => [item.id, item])), built = areaIndex([...data.structures.buildings, ...(data.edge?.buildings ?? [])]);
    for (const site of list) {
      const { id, kind, basis, at: [x, y, z], facing, size: [w, h], building } = site;
      const shape = items.has(building) && shapes.shapeOf(items.get(building)), n = [Math.sin(facing), Math.cos(facing)];
      const say = (what, ...values) => wrong.push([id, basis, shape?.kind, what, ...values.map(value => value.toFixed(2))].join(' '));
      if (!shape) { say('지도에 서지 않는 건물'); continue; }
      seen[shape.kind]++;
      if (onRoof.has(kind)) { const box = goodsHit(site, goodsAround(items.get(building), data.structures.buildings, shapes)); if (box) say(`옥상 물건을 뚫음 ${box.kind}`); }
      const on = (u, d) => [x + n[1] * u + n[0] * d, z - n[0] * u + n[1] * d];
      if (kind === 'wall-cloth') {
        // 천이 벽에서 떨어져 있고(0.05~1.2m), 창과 간판을 가리지 않으며, 벽 모서리 안쪽이다.
        const body = wallView(shape.body, [x, z], n), rect = [-w / 2 + .05, w / 2 - .05, y - h / 2 + .05, y + h / 2 - .05];
        for (const [back, front] of insideOf(body, rect)) if (front > -.05 && back < 4) { say('현수막을 뚫음', front); break; }
        const behind = grid(5, 7).map(([u, v]) => frontAt(body, u * w, y + v * h, 0)).sort((a, b) => a - b);
        if (behind[3] < -1.2) say('현수막이 벽에서 떨어짐', behind[3]);
        for (const [back, front] of insideOf(wallView(shape.signs, [x, z], n), rect)) if (front > -1 && back < 4) { say('현수막이 간판을 가림', front); break; }
        const item = items.get(building), ring = item.ring;
        if (built(x, z)) say('현수막이 건물 안에 있음');
        for (let k = 1; k < ring.length; k++) {
          const [ax, az] = ring[k - 1], [bx, bz] = ring[k], length = Math.hypot(bx - ax, bz - az), ex = (bx - ax) / length, ez = (bz - az) / length;
          if (Math.abs(ex * n[0] + ez * n[1]) > .02 || Math.abs((x - ax) * n[0] + (z - az) * n[1]) > 1.3) continue;
          const s = (x - ax) * ex + (z - az) * ez;
          if (s < 0 || s > length) continue;
          const span = blankSpan(item, length);
          if (!span || s - w / 2 < span[0] - .02 || s + w / 2 > span[1] + .02) say('현수막이 창을 가림', s, length);
        }
      } else if (kind === 'blade-screen' || kind === 'blade-screen-face') {
        // 판의 벽 쪽 변에서 벽까지가 브래킷 길이다. 벽은 앞면에서 보아 왼쪽, 뒷면에서 보아 오른쪽이다. 브래킷과 같은 비율로 늘어난다.
        const side = kind === 'blade-screen' ? 1 : -1, out = [n[1] * side, -n[0] * side], scale = w / canonical[kind][0], back = backGap['blade-screen'] / 2;
        const body = wallView(shape.body, [x - n[0] * back, z - n[1] * back], out), gap = -frontAt(body, 0, y, 0) - w / 2;
        if (!(Math.abs(gap - (bladeOut + .08) * scale) < .12)) say('돌출 전광판과 벽 사이', gap);
      } else if (kind === 'balloon') {
        const gap = y - h / 2 - tether - roofAt(shape, x, z);
        if (Math.abs(gap) > .05) say('애드벌룬 줄이 옥상에 닿지 않음', gap);
      } else if (kind === 'wall-screen') {
        const body = wallView(shape.body, [x, z], n), rect = [-w / 2 + .05, w / 2 - .05, y - h / 2 + .05, y + h / 2 - .05];
        // 판 뒤 함체(0.31m)보다 앞에 있는 것이 없다.
        for (const [back, front] of insideOf(body, rect)) if (front > -.3 && back < 4) { say('판을 뚫거나 가림', front); break; }
        // 여러 벽을 감싼 조각은 꺾인 쪽 끝이 벽에서 나온 거리만큼 건물 모서리 밖으로 나가 이웃 조각과 맞닿는다. 그 몫을 뺀 폭의 뒤에 벽이 있는지 본다.
        const out = -grid(7, 5).map(([u, v]) => frontAt(body, u * w, y + v * h, 0)).sort((a, b) => a - b)[17], past = (other, turn) => other ? Math.max(0, out * Math.tan(Math.atan2(Math.sin(other.facing - facing), Math.cos(other.facing - facing)) / 2 * turn)) : 0;
        const beside = site.share ? list.filter(other => other.share && other.building === building && other !== site) : [], from = -w / 2 + past(beside.find(other => other.share[1] === site.share[0]), -1), to = w / 2 - past(beside.find(other => other.share[0] === site.share[1]), 1);
        const behind = grid(7, 5).map(([u, v]) => frontAt(body, from + (u + .5) * (to - from), y + v * h, 0)).sort((a, b) => a - b);
        if (behind[3] < -1.5) say('벽에서 떨어짐', behind[3]);
        for (const [back, front] of insideOf(wallView(shape.signs, [x, z], n), rect)) if (front > -1.5 && back < 4) { say('건물 간판을 가림', front); break; }
      } else if (kind === 'roof-floor') {
        const roof = grid(7, 5).map(([u, v]) => y - roofAt(shape, ...on(u * w, v * h)));
        if (Math.min(...roof) < .1 || Math.max(...roof) > .3) say('현수막과 지붕 사이', Math.min(...roof), Math.max(...roof));
      } else {
        const foot = y - h / 2 - liftOf(kind, h), feet = roofFeet(w).map(([u, d]) => foot - roofAt(shape, ...on(u, d)));
        if (Math.max(...feet) > .05) say('다리가 지붕에서 뜸', Math.max(...feet));
        if (-Math.min(...feet) > (basis === 'permit' ? rule.roofSlope : rule.roofLevel) + .05) say('다리가 지붕 속에 묻힘', -Math.min(...feet));
      }
    }
  }
  assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length}곳`);
  assert.ok(seen.plain > 3000 && seen.parts > 200 && seen.landmark > 10, JSON.stringify(seen));
});

test('다리 끝을 재는 자리가 그리는 다리의 자리와 같다', () => {
  const [w, h] = canonical['roof-board'], base = -h / 2 - liftOf('roof-board', h), low = new Set();
  for (const { piece, geometry } of boardPieces('roof-board', [w, h])) if (piece === 'truss') {
    const p = geometry.attributes.position;
    const feet = []; for (let i = 0; i < p.count; i++) if (p.getY(i) < base + .1) feet.push([p.getX(i), p.getZ(i)]);
    if (feet.length) low.add([0, 1].map(k => (feet.reduce((sum, point) => sum + point[k], 0) / feet.length).toFixed(1)).join());
  }
  assert.deepEqual([...low].sort(), roofFeet(w).map(point => point.map(value => value.toFixed(1)).join()).sort());
});
