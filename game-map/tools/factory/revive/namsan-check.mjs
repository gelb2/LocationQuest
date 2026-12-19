// 남산 25조각에서 옛 seoul-landmarks.js와 새 것을 비교한다: 계획·촬영 대상·대체되는 건물·메시 해시.
// 옛 판은 실행 전에 `git show origin/develop:game-map/src/world-real/seoul-landmarks.js > game-map/src/world-real/rv-old-seoul-landmarks.js`로 만든다(끝나면 지운다).
// 실행: node game-map/tools/factory/revive/namsan-check.mjs > 결과.json
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import * as A from '../../../src/world-real/rv-old-seoul-landmarks.js';
import * as B from '../../../src/world-real/seoul-landmarks.js';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { groundSampler } from '../../../src/mapped/spatial.js';
import { towerSite } from '../../../src/world-real/street-buildings/namsan-tower.js';
const base = new URL('../../../../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', base)));
const read = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => { const [hash] = index.tiles[id].layers[name]; return [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json.gz`, base))))]; })));
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
const ids = Object.keys(index.tiles).filter(id => { const [c, r] = id.split('_').map(Number); return c >= -14 && c <= -10 && r >= -2 && r <= 2; });
const rows = [];
for (const id of ids) {
  const out = [];
  for (const M of [A, B]) {
    const data = read(id), [e, s] = data.manifest.anchor;
    data.manifest.namsanTower = [towerSite[0] - index.grid.west - e, index.grid.north - towerSite[1] - s];
    const ground = groundSampler(data.elevation);
    const plans = M.seoulPlans(data, ground), stands = M.standsIn(plans, data.structures.buildings);
    const group = new THREE.Group(); M.assembleSeoulBuildings(group, plans, data.manifest, ground, new THREE.MeshBasicMaterial());
    let verts = 0; const h = createHash('sha256'); group.traverse(x => { if (!x.geometry) return; for (const k of Object.keys(x.geometry.attributes).sort()) { const a = x.geometry.attributes[k]; verts += a.count; h.update(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength)); } });
    out.push({ plans: plans.length, planHash: hash(JSON.stringify(plans)), subjects: hash(JSON.stringify(M.seoulSubjects(plans))), stands: hash(JSON.stringify(stands)), kinds: hash(JSON.stringify(M.kinds)), verts, mesh: h.digest('hex').slice(0, 12) });
  }
  rows.push({ tile: id, 옛: out[0], 새: out[1], 같음: JSON.stringify(out[0]) === JSON.stringify(out[1]) });
}
console.log(JSON.stringify({ 조각: rows.length, 다른조각: rows.filter(r => !r.같음).map(r => r.tile), 계획합: rows.reduce((n, r) => n + r.새.plans, 0), 꼭짓점합: rows.reduce((n, r) => n + r.새.verts, 0), 표: rows }, null, 1));
