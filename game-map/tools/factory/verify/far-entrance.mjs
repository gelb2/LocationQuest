#!/usr/bin/env node
// 출입구 자료의 점이 지도 윤곽에서 3m보다 먼 건물(문이 어느 벽에 서도 V5를 통과할 수 없다)을 건물키로 모은다.
//   node far-entrance.mjs --zone cheongnyangni [--out <파일>]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, zoneTiles } from './paths.mjs';
import { nearestEdge } from './geom.mjs';
import { loadScene, loadTileInputs } from './source.mjs';

const args = process.argv.slice(2), take = n => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const zone = take('--zone'), rows = [];
for (const tile of zoneTiles(zone)) {
  const loaded = loadScene(tile);
  if (loaded.error) continue;
  const { facts } = loadTileInputs(tile), by = new Map();
  for (const b of loaded.scene.structures.buildings) (by.get(b.sourceId) ?? by.set(b.sourceId, []).get(b.sourceId)).push(b);
  for (const [key, entry] of Object.entries(facts.buildings)) {
    const e = entry.entrance;
    if (!e?.use?.point || !['e', 'o'].includes(e.from)) continue;
    const items = by.get(key);
    if (!items) continue;
    const far = Math.min(...items.map(i => nearestEdge(e.use.point, i.ring).d));
    if (far > 3) rows.push({ tile, key, from: e.from, point: e.use.point, distanceM: +far.toFixed(1), parts: items.length, name: entry.name?.use ?? null });
  }
}
const file = take('--out') ?? join(OUT, `far-entrance-${zone}.json`);
writeFileSync(file, JSON.stringify(rows, null, 1));
console.log(JSON.stringify({ total: rows.length, byFrom: rows.reduce((m, r) => (m[r.from] = (m[r.from] ?? 0) + 1, m), {}), file }));
