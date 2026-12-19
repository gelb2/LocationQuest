// 남산 교정(namsan-heights, namsan-outlines, namsan-vworld)이 만들던 건물 값을 1.6 형식의 설정 파일로 쓴다.
// 설정 파일이 발행되기 전에도 남산 화면이 같게 나오도록 지도 자료와 함께 싣는 파일이다. 발행 주소가 있으면 그쪽이 이긴다.
// 사용: node tools/factory/mapuse/namsan-settings.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { prepareNamsanBuildings, tiledRoof } from '../../../src/world-real/buildings.js';
import { gable } from '../../../src/world-real/residential-roofs.js';
import { towerSite } from '../../../src/world-real/street-buildings/namsan-tower.js';

const base = new URL('../../../public/cities/seoul/tiles/', import.meta.url), out = new URL('../../../public/cities/seoul/buildings/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', base)));
const sha = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const PRESET = { apartments: 'apt-corridor', school: 'school-cream' };

function settingsOf(item, was) {
  const facts = {};
  if ((item.floors !== was.floors || item.registeredStoreys) && item.floors > 0) facts.floors = item.floors;
  if (item.heightM !== was.heightM) facts.heightM = item.heightM;
  if (item.vworldTop) {
    const ridge = (!item.vworldTop || item.roof === 'pitched') && gable(item), tiled = !ridge && tiledRoof(item);
    facts.roofRiseM = +Math.min(ridge?.rise ?? tiled?.[0]?.rise ?? 0, item.heightM * .14).toFixed(2);
  }
  if (JSON.stringify(item.ring) !== JSON.stringify(was.ring)) {
    const [x, z] = item.point;
    facts.outline = item.ring.map(([px, pz]) => [Math.round((px - x) * 100), Math.round((pz - z) * 100)]);
  }
  const settings = { v: 1 };
  if (Object.keys(facts).length) settings.facts = facts;
  if (item.role !== was.role && PRESET[item.role]) settings.facade = { preset: PRESET[item.role] };
  if (item.roof !== was.roof && item.roof === 'flat') settings.roof = { shape: 'flat' };
  return Object.keys(settings).length > 1 ? settings : null;
}

mkdirSync(new URL('tiles/', out), { recursive: true });
const tiles = {};
let total = 0;
for (const id of Object.keys(index.tiles)) {
  let layers;
  try {
    layers = Object.fromEntries(tileLayers.map(name => [name, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + name + '-' + index.tiles[id].layers[name][0].slice(0, 12) + '.json.gz', base))))]));
  } catch { continue; }
  const data = tileScene(index, id, layers), [east, south] = data.manifest.anchor;
  const items = [...data.structures.buildings, ...(data.edge?.buildings ?? [])], before = structuredClone(items);
  data.manifest.namsanTower = [towerSite[0] - index.grid.west - east, index.grid.north - towerSite[1] - south];
  prepareNamsanBuildings(data);
  const buildings = {};
  items.forEach((item, i) => { const found = settingsOf(item, before[i]); if (found) buildings[item.sourceId] = found; });
  if (!Object.keys(buildings).length) continue;
  const body = JSON.stringify({ v: 1, tile: id, inputs: { source: 'namsan-heights+namsan-outlines+namsan-vworld' }, buildings });
  const hash = sha(body);
  writeFileSync(new URL(`tiles/${id}-${hash}.json.gz`, out), gzipSync(body, { level: 9 }));
  tiles[id] = hash;
  total += Object.keys(buildings).length;
}
writeFileSync(new URL('current.json', out), JSON.stringify({ v: 1, city: 'seoul', revision: 0, tiles }));
console.log('조각', Object.keys(tiles).length, '설정이 있는 건물(이웃 복사본 포함)', total);
