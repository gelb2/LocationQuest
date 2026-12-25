// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { dropVertices } from './webgl-resources.js';
import { tileResources } from './world-real/tile-resources.js';
import { standingTiles, warmTurns } from './world-real/warm-turns.js';

/** three처럼 처음 그릴 때 배열을 올린다. 올린 배열은 비우고, 버린 도형은 다시 올린다. */
function screen() {
  const sent = new Set(), drawn = [];
  function draw(mesh) {
    const { geometry } = mesh;
    if (!sent.has(geometry)) {
      for (const attribute of Object.values(geometry.attributes)) { attribute.array.byteLength; attribute.onUploadCallback(); }
      sent.add(geometry);
      geometry.addEventListener('dispose', () => sent.delete(geometry));
    }
    drawn.push(mesh.name);
  }
  return { draw, drawn };
}

function city(names) {
  const world = new THREE.Group(), tiles = standingTiles(world), { release } = tileResources({ useMaterials() {}, useTextures() {} }, { pictures: {}, twigs: {}, barks: [], leaves: [] });
  const groups = Object.fromEntries(names.map(name => {
    const group = new THREE.Group(), floor = new THREE.Group();
    for (const part of ['road', 'house']) {
      const mesh = new THREE.Mesh(dropVertices(new THREE.BoxGeometry()), new THREE.MeshBasicMaterial());
      mesh.name = `${name} ${part}`;
      floor.add(mesh);
    }
    group.add(floor);
    world.add(group);
    return [name, group];
  }));
  const pick = part => names.map(name => groups[name].children[0].children[part === 'road' ? 0 : 1]);
  return {
    tiles, pick,
    close(name) {
      const group = groups[name], [road] = group.children[0].children;
      tiles.close(group);
      group.removeFromParent();
      // 지면은 조각보다 먼저 떼어 버린다.
      road.removeFromParent();
      road.geometry.dispose();
      release([group]);
    },
  };
}

/** `at`번째 일을 하기 직전에 `then`을 부르며 물체를 준비한다. */
async function warm({ tiles }, kinds, at, then) {
  const { draw, drawn } = screen(), compiled = [];
  let turn = 0, batches = 0;
  // 전투가 도는 동안 이미 한 번씩 그려 배열을 비웠다.
  for (const mesh of kinds.flat()) draw(mesh);
  drawn.length = 0;
  await warmTurns(kinds, {
    compile: mesh => { compiled.push(mesh.name); }, ready: () => async () => {}, draw, gone: tiles.watch(kinds.flat()), stopped: () => false,
    schedule: async work => { if (turn++ === at) then(); return work(); }, onBatch: () => { batches++; },
  });
  return { drawn, compiled, batches };
}

test('준비하는 동안 닫힌 조각의 물체는 그리지 않고 같은 셰이더의 서 있는 물체로 바꿔 그린다', async () => {
  // 0·1은 엮는 차례, 2·3은 그리는 차례다.
  for (const at of [0, 1, 2]) {
    const place = city(['지난 곳', '지금 곳']);
    const { drawn, compiled, batches } = await warm(place, [place.pick('road'), place.pick('house')], at, () => place.close('지난 곳'));
    assert.deepEqual(drawn.sort(), ['지금 곳 house', '지금 곳 road'], `${at}번째`);
    for (const name of drawn) assert.ok(compiled.includes(name), name + '는 엮은 뒤에 그린다');
    assert.equal(batches, 1);
  }
});

test('같은 셰이더를 쓰는 물체가 모두 닫혔으면 그 셰이더만 빼고 나머지를 준비한다', async () => {
  const place = city(['지난 곳', '지금 곳']), [old] = place.pick('house');
  const { drawn } = await warm(place, [[old], place.pick('road')], 1, () => place.close('지난 곳'));
  assert.deepEqual(drawn, ['지금 곳 road']);
});

test('투입 준비처럼 물체를 하나씩 모두 그릴 때도 닫힌 조각의 물체만 빠진다', async () => {
  for (const at of [0, 3, 4, 5]) {
    const place = city(['지난 곳', '지금 곳']), each = [...place.pick('road'), ...place.pick('house')].map(mesh => [mesh]);
    const { drawn } = await warm(place, each, at, () => place.close('지난 곳'));
    assert.deepEqual(drawn.filter(name => name.startsWith('지금')), ['지금 곳 road', '지금 곳 house'], `${at}번째`);
  }
});

test('목록의 조각이 모두 닫혀도 준비는 끝나고 묶음마다 끝났다고 알린다', async () => {
  const names = Array.from({ length: 10 }, (_, i) => 't' + i), place = city(names);
  const { drawn, batches } = await warm(place, place.pick('road').map(mesh => [mesh]), 0, () => names.forEach(place.close));
  assert.deepEqual(drawn, []);
  assert.equal(batches, 2);
});

test('닫힌 조각이 없으면 묶음의 첫 물체만 여덟씩 차례로 그린다', async () => {
  const names = Array.from({ length: 10 }, (_, i) => 't' + i), place = city(names);
  const { drawn, batches } = await warm(place, place.pick('house').map(mesh => [mesh, ...place.pick('road')]), -1);
  assert.deepEqual(drawn, names.map(name => name + ' house'));
  assert.equal(batches, 2);
});
