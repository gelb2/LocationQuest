import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bankJoinSteps } from './world-real/bank-join.js';
import { railContactSteps } from './world-real/bridge-contacts.js';
import { bridgeSteps } from './world-real/bridges.js';
import { ownership } from './world-real/geometry.js';

const count = steps => { let turns = 0; while (!steps.next().done) turns++; return turns; };
const deck = { ring: [[-450, -10], [450, -10], [450, 10], [-450, 10], [-450, -10]], holes: [], deckY: 12 };

test('긴 다리의 난간 기둥 그림자는 기둥 스물네 개마다 쉬고, 기둥마다 상판 안쪽에 하나씩 그린다', () => {
  const posts = Array.from({ length: 200 }, (_, i) => [-440 + i * 4.4, -9.8]), group = new THREE.Group();
  assert.equal(count(railContactSteps(group, deck, [{ normal: [0, 1], posts }])), 8);
  const { position } = group.children[0].geometry.attributes, seen = new Set();
  for (let i = 0; i < position.count; i++) {
    seen.add(Math.round((position.getX(i) + 440) / 4.4));
    assert.ok(position.getZ(i) >= -10 && position.getZ(i) <= -9);
  }
  assert.equal(seen.size, 200);
});

test('쉬는 사이에 다른 조각을 지어도 긴 다리의 상판과 인도, 난간 그림자는 모두 그 다리의 것이다', () => {
  // 둘레를 여러 점으로 적은 상판은 큰 다리(`bigDeck`)라 옆 상판과 난간 줄을 셈하는 사이에도 쉰다.
  for (const ring of [deck.ring, [[-450, -10], [0, -10], [450, -10], [450, 10], [0, 10], [-450, 10], [-450, -10]]]) {
    const material = new THREE.MeshBasicMaterial(), group = new THREE.Group(), before = ownership.on, owned = {};
    ownership.on = true;
    try {
      const bridge = { ...deck, ring, id: '긴 다리', source: 'bridges', widthM: 20, crossesWater: true };
      for (const _ of bridgeSteps(group, [bridge], [], { deck: material, bridge: material, kerb: material, darkMetal: material })) ownership.id = undefined;
    } finally { ownership.on = before; ownership.id = undefined; }
    for (const { name, geometry: { userData: { owners }, attributes: { position } } } of group.children) if (owners) owned[name] = [new Set(owners.map(([id]) => id)), owners.reduce((sum, [, , count]) => sum + count, 0) - position.count];
    assert.deepEqual(owned, Object.fromEntries(['Rail contacts', 'Bridge decks', 'Bridge footways', 'Bridge sides'].map(name => [name, [new Set(['긴 다리']), 0]])));
  }
});

test('한 변이 긴 물가의 둑도 그 안에서 쉰다', () => {
  const ring = [[-400, -100], [400, -100], [400, 100], [-400, 100], [-400, -100]], group = new THREE.Group();
  const data = { manifest: { bounds: [-480, -480, 480, 480], originWgs84: [127, 37] }, elevation: { waterY: 0, origin: [-480, -480], pitch: 960, cols: 2, rows: 2, heights: [0, 0, 0, 0] }, street: { fences: [] }, surface: { riverZone: [], water: [{ id: 'river', role: 'water', ring, holes: [] }] }, mobility: { bridges: [] } };
  let looked = 0, most = 0;
  const steps = bankJoinSteps(group, data, () => { looked++; return 1; }, new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial());
  for (let done = false; !done;) { const before = looked; done = steps.next().done; most = Math.max(most, looked - before); }
  assert.ok(looked > 1500);
  assert.ok(most <= 200, `한 걸음에 땅 높이를 ${most}번 읽었다`);
  assert.equal(group.children[0].name, 'Wet banks');
  // 원 밖의 물가는 먼 땅이 맡는다. 그리지 않는 칸은 구간을 고를 때 빠진다(part-spans.js).
  assert.deepEqual([group.children[0].userData.ringed, group.children[0].receiveShadow, group.children[0].castShadow, Object.keys(group.children[0].geometry.attributes).sort()], [true, true, false, ['bankMoisture', 'color', 'normal', 'position', 'uv']]);
});
