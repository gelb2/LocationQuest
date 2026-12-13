// 정본: [종로·광화문 랜드마크](../../design/JONGNO-LANDMARKS-CANON.md)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex } from './mapped/tile-index.js';
import { buildings } from './world-real/jongno/buildings.js';
import { jongnoFigure, jongnoFixtureKind, jongnoKinds } from './world-real/jongno/landmarks.js';
import { Parts, partsMaterial } from './world-real/parts.js';
import { assembleSeoulBuildings, civicLandmarks, seoulPlans, seoulSubjects, standsIn } from './world-real/seoul-landmarks.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const readTile = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
  const [hash] = index.tiles[id].layers[name];
  return [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json.gz`, root))))];
})));

const tiles = ['-13_-2', '-13_-1', '-14_-2', '-12_-2', '-12_-1', '-14_-1', '-11_-3'];
const plans = tiles.flatMap(id => {
  const data = readTile(id), ground = groundSampler(data.elevation);
  return seoulPlans(data, ground).filter(({ kind }) => jongnoKinds.includes(kind)).map(plan => ({ plan, data, ground }));
});

test('every named building of 종로·광화문 stands once, in place of the records on its outline', () => {
  const named = plans.filter(({ plan }) => plan.kind !== jongnoFixtureKind);
  assert.deepEqual(named.map(({ plan }) => plan.name).toSorted(), Object.keys(buildings).toSorted());
  for (const { plan, data } of named) {
    const replaced = new Set(standsIn([plan], data.structures.buildings));
    for (const id of plan.removed) assert.ok(replaced.has(id), `${plan.name} ${id}`);
    const group = new THREE.Group();
    assembleSeoulBuildings(group, civicLandmarks([plan]), data.manifest, () => plan.floor, partsMaterial('test', undefined, [0, -1000, 0]));
    const box = new THREE.Box3().setFromBufferAttribute(group.children[0].geometry.getAttribute('position'));
    assert.ok(box.max.y - plan.floor > buildings[plan.name].height - 1 && box.max.y - plan.floor < buildings[plan.name].height + 8, `${plan.name} ${box.max.y - plan.floor}`);
    for (const value of group.children[0].geometry.getAttribute('position').array) assert.ok(Number.isFinite(value), plan.name);
  }
});

test('광화문광장 has its terrace, both 해치, the white palace wall, the fountain floor, the instruments and the turtle ship', () => {
  const things = plans.filter(({ plan }) => plan.kind === jongnoFixtureKind).map(({ plan }) => plan.thing).toSorted();
  assert.deepEqual(things, ['거북선', '과학기구', '광장', '광장', '궁장', '분수', '월대', '해치', '해치']);
  for (const subject of seoulSubjects(plans.map(({ plan }) => plan))) assert.ok(subject.away.length === 3 && subject.toRoad.every(Number.isFinite), subject.name);
});

test('the statues and the spring are built of shaped parts with no broken vertex', () => {
  for (const name of ['세종대왕상', '이순신장군상', '스프링']) {
    const parts = new Parts();
    jongnoFigure(name)(parts);
    const geometry = parts.build(), box = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position'));
    assert.ok(geometry.getAttribute('position').array.every(Number.isFinite), name);
    assert.ok(box.max.y > { 세종대왕상: 10, 이순신장군상: 16.5, 스프링: 19 }[name], `${name} ${box.max.y}`);
  }
});
