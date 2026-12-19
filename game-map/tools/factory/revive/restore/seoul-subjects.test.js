import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { allPlaces, shotRows } from '../tools/shots.mjs';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { tileFrame } from './mapped/tile-index.js';
import { modelPoint, regionLandmarks } from './mapped/shots.js';
import { subjectName } from './mapped/subject-name.js';
import { groundSampler } from './mapped/spatial.js';
import { arrivalSubjects } from './world-real/director.js';
import { seoulPlans, seoulSubjects } from './world-real/seoul-landmarks.js';
import { buildings } from './world-real/gangnam-landmarks.js';
import { hanokPlans, hanokSubjects } from './world-real/hanok.js';
import { namsanTowerPlan, namsanTowerSubject } from './world-real/street-buildings/namsan-tower.js';
import { heritageGate } from './world-real/civic.js';
import landmarks from '../geodata/cities/seoul/landmarks.json' with { type: 'json' };

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', root)));
const frame = tileFrame(index, 'namsan');
// The Jongno model table: where each dedicated Jongno model stands, as rows of [latitude, longitude, kind, name].
const buildingLocations = JSON.parse(readFileSync(new URL('./mapped/jongno-centres.json', import.meta.url)));

function load(id) {
  return tileScene(index, id, Object.fromEntries(tileLayers.map(layer => {
    const hash = index.tiles[id].layers[layer][0].slice(0, 12);
    return [layer, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + layer + '-' + hash + '.json.gz', root))))];
  })));
}

test('every Seoul place named after a dedicated model opens its own tile and faces that model', () => {
  const names = new Map([...landmarks, ...regionLandmarks, ...buildingLocations]
    .filter(row => row[2] !== '공원').map(row => [subjectName(row[3]), row[2]]));
  const places = allPlaces().filter(p => p.city === 'seoul' && p.kind !== '버스정류장');
  for (const name of Object.keys(buildings)) {
    if (places.some(p => subjectName(p.name) === name)) assert.ok(names.has(name), name);
  }
  const rows = shotRows(), missing = [];
  for (const { name, latitude, longitude, kind } of places) {
    const expected = names.get(subjectName(name));
    if (!expected) continue;
    assert.ok(!rows.some(([lat, lon, type, title]) => lat === latitude && lon === longitude && type === kind && title === name), name);
    const focus = { title: name, kind, point: frame.point(longitude, latitude) };
    const point = modelPoint(frame, focus);
    assert.ok(point, name);
    const id = frame.at(...point), data = load(id), ground = groundSampler(data.elevation);
    const local = point.map((v, i) => v - frame.middle(id)[i]);
    const models = seoulPlans(data, ground), tower = namsanTowerPlan(data, index.grid);
    assert.ok(models.filter(item => item.name === subjectName(name)).length <= 1, name);
    const subjects = [...seoulSubjects(models), ...hanokSubjects(hanokPlans(data, ground))];
    if (tower) subjects.push(namsanTowerSubject(tower, ground));
    const [own] = arrivalSubjects(subjects, local, [], focus);
    if (own?.kind !== expected || subjectName(own.name) !== subjectName(name)) missing.push([name, id, expected, own?.kind]);
    const plan = models.find(item => item.name === own?.name);
    if (plan && ['서울공공건물', '종로건물'].includes(expected)) assert.deepEqual(own.toRoad, plan.axis, name);
  }
  assert.deepEqual(missing, []);
});

test('historic residences and palace gates use separate entrances', () => {
  for (const name of ['백인제가옥', '서울 명륜동 장면 가옥 ', '최순우 옛집', '안국동 윤보선가', '창덕궁 낙선재'])
    assert.equal(heritageGate(name), 'timber');
  assert.equal(heritageGate('이화장'), 'western');
  assert.equal(heritageGate('창경궁'), 'palace');
  assert.equal(heritageGate('별채', { tags: { historic: 'yes', building: 'house' } }), 'timber');
});

test('Jongno gates, park stones and plates have distinct clear approaches', async () => {
  const { nearShot } = await import('./world-real/director.js');
  const { stopSubjects } = await import('./world-real/bus-stops.js');
  const { civicPlans, civicSubjects, assembleCivicFronts, civicPrints } = await import('./world-real/civic.js');
  const { PrintSheet } = await import('./world-real/print-sheet.js');
  const { Group, MeshStandardMaterial } = await import('three');
  const { groundsPlans, groundsSubjects } = await import('./world-real/grounds.js');
  const { stopSites } = await import('./mapped/stop-sites.js');
  const { areaIndex } = await import('./mapped/area-index.js');
  const { hanokOutline } = await import('./mapped/frame.js');
  const gates = ['안국동 윤보선가', '창덕궁 낙선재', '백인제가옥', '서울 명륜동 장면 가옥', '이화장', '최순우 옛집', '창경궁'];
  const parks = ['무악공원', '무악어린이공원'];
  const museums = ['국립고궁박물관', '국립민속박물관'];
  const names = [...gates, ...parks, ...museums, '미마지아트센터 물빛극장', '혜화동로터리(미정차)'];
  const numbers = ['01733', '13591', '01566'];
  const places = allPlaces().filter(p => p.list === 'seoul/jongno.json' && (names.includes(subjectName(p.name)) && (p.kind !== '버스정류장' || p.name.includes('미정차')) || numbers.some(n => p.entrance.startsWith(n))));
  assert.equal(places.length, names.length + numbers.length);
  const stones = [];
  for (const [id, group] of Map.groupBy(places, p => frame.at(...frame.point(p.longitude, p.latitude)))) {
    const data = load(id), ground = groundSampler(data.elevation);
    const models = seoulPlans(data, ground), fronts = civicPlans(data, ground, true, models, hanokPlans(data, ground));
    const stops = stopSites(data, true, fronts), grounds = groundsPlans(data, ground, true, fronts);
    const built = areaIndex([...data.structures.buildings, ...data.edge.buildings].map(hanokOutline));
    const stage = { ground, posts: stops.map(s => s.point), leafAt: () => -Infinity,
      topAt(x, z) { const wall = built(x, z); return wall ? wall.baseY + wall.heightM : -Infinity; } };
    const subjects = [...civicSubjects(fronts), ...stopSubjects(stops, true, ground), ...groundsSubjects(grounds)];
    for (const place of group) {
      const { name: title, kind } = place, name = subjectName(title);
      const pin = frame.point(place.longitude, place.latitude).map((v, i) => v - frame.middle(id)[i]);
      const [subject] = arrivalSubjects(subjects, pin, [], { title, kind });
      assert.equal(subject?.kind, kind, title);
      const plan = fronts.find(f => f.name === title);
      if (gates.includes(name)) assert.equal(plan.look.style, 'gate', title);
      if (museums.includes(name)) assert.equal(plan.look.style, 'gallery', title);
      if (parks.includes(name)) stones.push(subject);
      const { eye, target } = nearShot(stage, subject);
      for (let i = 0; i < 100; i++) {
        const [x, y, z] = eye.map((v, axis) => v + (target[axis] - v) * i / 100);
        assert.ok(stage.topAt(x, z) < y, title);
      }
    }
    const sheet = new PrintSheet(), signs = civicPrints(sheet, fronts), scene = new Group(), material = new MeshStandardMaterial();
    sheet.place();
    assembleCivicFronts(scene, fronts, ground, { sheet, signs, time: 'night', solid: material, prints: material, clear: material, cut: material, unlit: material });
    for (const mesh of scene.children) {
      const geometry = mesh.userData.make();
      if (geometry) assert.ok(geometry.attributes.position.array.every(Number.isFinite), id);
    }
  }
  assert.ok(Math.hypot(...stones[0].point.map((v, i) => v - stones[1].point[i])) > 8);
  assert.deepEqual(stones[0].toRoad, stones[1].toRoad);
});
