// 정본: [지상 광고판 자리](../../SKY-ADS-CANON.md#지상-광고판-자리)
// 건물에 거는 광고판 전부를 지도에 실제로 서는 건물 모양(부품 모형·명소 모형·간판·실외기까지)에 대어 본다.
// 벽 전광판은 앞이 드러나고 벽에 붙어 있고 가게 간판을 가리지 않으며, 옥상 판의 다리와 바닥 현수막은 지붕에 닿아 있다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { liftOf, roofFeet, boardPieces, canonical } from './ads/ground-parts.js';
import { readSites } from './ads/sites.js';
import { frontAt, insideOf, roofAt, sceneOf, settingsOf, tileShapes, wallView } from '../tools/ads/real-shapes.mjs';

const root = fileURLToPath(new URL('../public/cities/seoul', import.meta.url));
const index = JSON.parse(readFileSync(root + '/tiles/index.json', 'utf8')), settings = settingsOf(root);
const file = JSON.parse(readFileSync(new URL('../public/ads/seoul-ground-sites.json', import.meta.url), 'utf8')), { rule } = file;
const grid = (across, along) => Array.from({ length: across * along }, (_, i) => [((i % across) + .5) / across - .5, (Math.floor(i / across) + .5) / along - .5]);

test('건물에 거는 광고판 전부가 실제로 그려지는 벽과 지붕에 붙어 있다', () => {
  const sites = readSites(file).filter(site => site.building), wrong = [], seen = { plain: 0, parts: 0, landmark: 0 };
  for (const [tile, list] of Object.entries(Object.groupBy(sites, site => site.tile))) {
    const data = sceneOf(root, index, settings, tile), shapes = tileShapes(root, data), items = new Map(data.structures.buildings.map(item => [item.id, item]));
    for (const { id, kind, basis, at: [x, y, z], facing, size: [w, h], building } of list) {
      const shape = items.has(building) && shapes.shapeOf(items.get(building)), n = [Math.sin(facing), Math.cos(facing)];
      const say = (what, ...values) => wrong.push([id, basis, shape?.kind, what, ...values.map(value => value.toFixed(2))].join(' '));
      if (!shape) { say('지도에 서지 않는 건물'); continue; }
      seen[shape.kind]++;
      const on = (u, d) => [x + n[1] * u + n[0] * d, z - n[0] * u + n[1] * d];
      if (kind === 'wall-screen') {
        const body = wallView(shape.body, [x, z], n), rect = [-w / 2 + .05, w / 2 - .05, y - h / 2 + .05, y + h / 2 - .05];
        // 판 뒤 함체(0.31m)보다 앞에 있는 것이 없다.
        for (const [back, front] of insideOf(body, rect)) if (front > -.3 && back < 4) { say('판을 뚫거나 가림', front); break; }
        const behind = grid(7, 5).map(([u, v]) => frontAt(body, u * w, y + v * h, 0)).sort((a, b) => a - b);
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
