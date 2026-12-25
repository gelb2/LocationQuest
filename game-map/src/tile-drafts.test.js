// 정본: [웹 구조](../../WEB-ARCHITECTURE-CANON.md)
// 편집기가 건물을 바꿔 그리는 동안 옛 겉면이 빠짐없이 남고, 새 조각이 서면 모두 걷히는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { tileDrafts } from './world-real/tile-drafts.js';

/** 겉면 네 가지와 가로등이 한 묶음에 나란히 든 조각. */
function tileOf(id) {
  const group = new THREE.Group(), inner = new THREE.Group(), disposed = [];
  for (const part of ['facade', 'roof', 'tile', 'foundation', 'lamp']) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry());
    mesh.userData.part = part;
    mesh.geometry.addEventListener('dispose', () => disposed.push(part));
    inner.add(mesh);
  }
  group.add(inner);
  return { id, group, inner, disposed, use: { list: () => [{ key: '집' }] } };
}
function open() {
  const world = new THREE.Group(), again = [], drawn = [];
  let tile = tileOf('6_6');
  world.add(tile.group);
  const drafts = tileDrafts({ renderer: { shadowMap: {} }, world, held: key => key === '집' ? tile : undefined, again(old) { again.push(old); world.remove(old.group); tile = tileOf(old.id); world.add(tile.group); } });
  drafts.onDrawn((key, seq) => drawn.push(seq));
  return { world, drafts, again, drawn, now: () => tile, ghosts: () => world.children.filter(each => each !== tile.group) };
}
const parts = group => group.children.map(({ userData }) => userData.part);

test('옛 벽·지붕·기와·기초가 모두 남고, 새 벽이 서면 모두 걷힌다', async () => {
  const { drafts, now, ghosts, drawn } = open(), old = now();
  assert.equal(drafts.redraw('집', { floors: 9 }, 1), true);
  assert.deepEqual(parts(ghosts()[0]), ['facade', 'roof', 'tile', 'foundation']);
  assert.deepEqual(parts(old.inner), ['lamp']);
  drafts.drawn(now());
  await Promise.resolve();
  assert.deepEqual([ghosts().length, old.disposed, drawn], [0, ['facade', 'roof', 'tile', 'foundation'], [1]]);
});

test('새 벽이 서기 전에 또 바꾸면 처음 남긴 옛 벽을 새 벽이 설 때까지 두고 그때 걷는다', async () => {
  const { drafts, now, ghosts, drawn } = open(), old = now();
  drafts.redraw('집', { floors: 9 }, 1);
  now().inner.clear();
  drafts.redraw('집', { floors: 3 }, 2);
  assert.deepEqual(ghosts().flatMap(parts), ['facade', 'roof', 'tile', 'foundation']);
  drafts.drawn(now());
  await Promise.resolve();
  assert.deepEqual([ghosts().length, old.disposed.length, drawn], [0, 4, [2]]);
});
