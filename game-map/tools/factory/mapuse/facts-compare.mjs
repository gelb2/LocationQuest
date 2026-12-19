// 남산 교정이 낸 층수·높이·이름·용도가 facts 대조표의 채택값과 같은지 건물마다 대조한다.
// 사용: node tools/factory/mapuse/facts-compare.mjs [facts 폴더]
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { prepareNamsanBuildings } from '../../../src/world-real/buildings.js';
import { towerSite } from '../../../src/world-real/street-buildings/namsan-tower.js';

const folder = process.argv[2] ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/facts/');
const base = new URL('../../../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', base)));
const byUse = {};
const stat = { tiles: 0, checked: 0, same: 0, differs: 0, missingFile: [] }, why = {}, sample = {};
const note = (reason, line) => { why[reason] = (why[reason] ?? 0) + 1; (sample[reason] ??= []).length < 3 && sample[reason].push(line); };
for (const id of Object.keys(index.tiles)) {
  const file = folder.replace(/\/?$/, '/') + id + '.json.gz';
  let layers;
  try { layers = Object.fromEntries(tileLayers.map(n => [n, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + n + '-' + index.tiles[id].layers[n][0].slice(0, 12) + '.json.gz', base))))])); } catch { continue; }
  const data = tileScene(index, id, layers), [east, south] = data.manifest.anchor;
  const before = structuredClone(data.structures.buildings);
  data.manifest.namsanTower = [towerSite[0] - index.grid.west - east, index.grid.north - towerSite[1] - south];
  prepareNamsanBuildings(data);
  const changed = data.structures.buildings.map((item, i) => [item, before[i]]).filter(([a, b]) => ['floors', 'heightM', 'name', 'role', 'use', 'roof'].some(f => JSON.stringify(a[f]) !== JSON.stringify(b[f])));
  if (!changed.length) continue;
  if (!existsSync(file)) { stat.missingFile.push(id); continue; }
  stat.tiles++;
  const facts = JSON.parse(gunzipSync(readFileSync(file))).buildings;
  for (const [item, was] of changed) {
    const fact = facts[item.sourceId];
    stat.checked++;
    if (!fact) { note('대조표에 건물이 없다', id + ' ' + item.sourceId); stat.differs++; continue; }
    const bad = [];
    const f = fact.floors?.use, h = fact.height?.use;
    if (item.floors > 0 && f !== item.floors) bad.push(`층수 교정 ${item.floors} · facts ${f}(${fact.floors?.from})`);
    if (Math.abs((h ?? 0) - item.heightM) > .05) bad.push(`높이 교정 ${item.heightM} · facts ${h}(${fact.height?.from})`);
    if (item.name !== was.name && fact.name?.use !== item.name) bad.push(`이름 교정 ${item.name} · facts ${fact.name?.use}`);
    if (item.use !== was.use && fact.use?.use !== item.use) bad.push(`용도 교정 ${item.use} · facts ${fact.use?.use}`);
    if (fact.height?.from === 'F' && Math.abs((h ?? 0) - item.heightM) > .05) { const key = (fact.use?.use ?? '용도없음') + ' ' + (fact.approved?.use?.slice(0, 3) ?? '') + '0'; (byUse[key] ??= []).push(+(h / f).toFixed(2)); }
    if (bad.length) { stat.differs++; for (const b of bad) note(b.split(' ')[0] + ' ' + (fact.floors?.from ?? '') + (fact.height?.from ?? ''), id + ' ' + item.sourceId + ' ' + b); } else stat.same++;
  }
}
console.log(JSON.stringify(stat));
console.log(why);
console.log('높이가 층수 × 층높이표로 정해져 교정과 다른 건물의 용도·연대별 층높이(m)', Object.fromEntries(Object.entries(byUse).map(([k, v]) => [k, `${v.length}채 ${[...new Set(v)].join('/')}`])));
console.log(JSON.stringify(sample, null, 1));
