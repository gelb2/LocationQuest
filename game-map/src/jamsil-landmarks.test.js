import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex } from './mapped/tile-index.js';
import { partsMaterial } from './world-real/parts.js';
import { assembleSeoulBuildings, civicLandmarks, seoulPlans, standsIn } from './world-real/seoul-landmarks.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const readTile = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json.gz`, root))))])));

test('the landmarks of Jamsil stand on their tiles, in place of the plain buildings recorded there', () => {
  const wanted = { '-2_5': ['롯데월드타워', '롯데월드몰', '롯데월드 실내 어드벤처', '매직아일랜드 매직캐슬', '자이로드롭'], '-4_4': ['올림픽 주경기장', '잠실체육관'], '-1_4': ['세계평화의문'], '0_5': ['한성백제박물관'], '-2_2': ['올림픽대교 주탑'] };
  for (const [id, names] of Object.entries(wanted)) {
    const data = readTile(id), ground = groundSampler(data.elevation), plans = seoulPlans(data, ground), replaced = standsIn(plans, data.structures.buildings);
    for (const name of names) {
      const plan = plans.find(item => item.name === name), group = new THREE.Group();
      assert.ok(plan, `${id}: ${name}`);
      if (!['자이로드롭', '올림픽대교 주탑'].includes(name)) assert.ok(plan.shells.length && plan.shells.every(shell => replaced.includes(shell.id)), name);
      assembleSeoulBuildings(group, civicLandmarks([plan]), data.manifest, ground, partsMaterial('Seoul civic buildings', undefined, [0, -1000, 0]));
      assert.ok(group.children.length, name);
    }
  }
});

test('the tile west of Jamsil gives its outline of the stadium away', () => {
  const data = readTile('-5_4'), stadium = data.structures.buildings.filter(item => item.sourceId === 'osm/relation/20348235').map(item => item.id);
  const replaced = standsIn(seoulPlans(data, groundSampler(data.elevation)), data.structures.buildings);
  assert.ok(stadium.every(id => replaced.includes(id)));
});
