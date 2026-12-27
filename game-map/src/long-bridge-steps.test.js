import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { bankJoinSteps } from './world-real/bank-join.js';
import { railContactSteps } from './world-real/bridge-contacts.js';
import { bridgeSteps } from './world-real/bridges.js';
import { ownership } from './world-real/geometry.js';

const count = steps => { let turns = 0; while (!steps.next().done) turns++; return turns; };
const deck = { ring: [[-450, -10], [450, -10], [450, 10], [-450, 10], [-450, -10]], holes: [], deckY: 12 };

test('긴 다리의 난간 기둥 그림자는 기둥 예순네 개마다 쉬고, 기둥마다 상판 안쪽에 하나씩 그린다', () => {
  const posts = Array.from({ length: 200 }, (_, i) => [-440 + i * 4.4, -9.8]), group = new THREE.Group();
  assert.equal(count(railContactSteps(group, deck, [{ normal: [0, 1], posts }])), 3);
  const { position } = group.children[0].geometry.attributes, seen = new Set();
  for (let i = 0; i < position.count; i++) {
    seen.add(Math.round((position.getX(i) + 440) / 4.4));
    assert.ok(position.getZ(i) >= -10 && position.getZ(i) <= -9);
  }
  assert.equal(seen.size, 200);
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
});

test('쉬는 사이 다른 조각을 지어도 긴 다리의 모든 꼭짓점은 그 다리의 것으로 남는다', () => {
  const plain = new THREE.MeshBasicMaterial(), mats = { deck: plain, bridge: plain, footway: plain, darkMetal: plain }, group = new THREE.Group();
  const ring = [[-450, -10], [450, -10], [450, 10], [-450, 10], [-450, -10]];
  const item = { id: 'long', ring, holes: [], deckY: 12, widthM: 20, crossesWater: true, source: 'bridges' };
  const water = [{ id: 'river', ring: [[-440, -200], [440, -200], [440, 200], [-440, 200], [-440, -200]], holes: [] }];
  const { on } = ownership;
  ownership.on = true;
  let turns = 0;
  try {
    // 조각을 짓는 쪽은 걸음마다 주인을 비우고 시작한다(tile-world.js 의 grow).
    for (const steps = bridgeSteps(group, [item], water, mats); ownership.id = undefined, !steps.next().done;) turns++;
  } finally { ownership.on = on; ownership.id = undefined; }
  assert.ok(turns > 3, `쉰 횟수 ${turns}`);
  const owned = group.children.filter(({ geometry }) => geometry.userData.owners);
  assert.ok(['Rail contacts', 'Bridge sides', 'Bridge footways'].every(name => owned.some(mesh => mesh.name === name)));
  for (const { name, geometry } of owned) assert.deepEqual(geometry.userData.owners, [['long', 0, geometry.attributes.position.count]], name);
});
