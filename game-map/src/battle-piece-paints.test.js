// 정본: [무너진 조각의 묶음](../../design/RENDERING-STRATEGY-CANON.md#무너진-조각의-묶음)
// 무너지는 건물이 받을 수 있는 재질은 모두 묶을 목록에 있어야 한다. 하나라도 빠지면 그 조각만 화면과 그림자에서 하나씩 그린다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, Mesh, MeshStandardMaterial } from 'three';
import { groups } from './battle/cut-batch.js';
import { piecePaints } from './battle/piece-paints.js';
import { tileOwnModelSteps } from './world-real/tile-own-models.js';

const paint = name => new MeshStandardMaterial({ name });
const mats = () => ({ facades: [paint('벽')], roofs: [paint('지붕')], roofTiles: [paint('기와')], foundation: paint('기초'), hallRoof: paint('한옥 기와'), hallTimber: paint('한옥 목재') });

test('한옥의 기와와 목재도 건물의 조각으로 묶는다', () => {
  const own = mats(), list = piecePaints({ mats: own, partsWall: paint('모형') }, paint('단면'), []);
  const names = material => list.filter(([materials, group]) => group === groups.ruin && [...materials].includes(material)).flatMap(([, , kinds]) => kinds);
  assert.deepEqual(names(own.hallRoof), ['plain']);
  assert.deepEqual(names(own.hallTimber), ['painted']);
});

test('지도 조각이 달라도 한옥의 목재는 같은 재질을 쓴다', () => {
  const own = mats(), shell = key => ({ key, arrays: { position: new Float32Array(9), normal: new Float32Array(9), color: new Float32Array(9) }, box: [0, 0, 0, 1, 1, 1] }), seen = [];
  const oldTown = { timberMaterial() { throw new Error('조각마다 새 재질을 만들었습니다'); }, townSteps: function* () {} };
  for (let i = 0; i < 2; i++) {
    const group = new Group(), tile = { light: [], data: {}, terrainAt: () => 0 };
    const steps = tileOwnModelSteps(group, tile, {}, { oldTown, shapes: () => ({ town: [shell('hallTimber')] }), mats: own, profile: () => ({}), planDrawn: function* () {}, rocksHere() {} });
    while (!group.children.length && !steps.next().done);
    group.traverse(each => { if (each instanceof Mesh) seen.push(each.material); });
  }
  assert.equal(seen.length, 2);
  assert.ok(seen.every(material => material === own.hallTimber));
});
