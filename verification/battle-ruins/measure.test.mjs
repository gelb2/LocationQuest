// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { serveSide } from './serve.mjs';

test('폴더 두 개와 game-map 하위 경로를 받아 각 판의 지도와 소리를 읽는다', async () => {
  const dir = resolve(import.meta.dirname, '../../.local-data');
  mkdirSync(dir, { recursive: true });
  const scratch = mkdtempSync(join(dir, 'ruins-test-'));
  try {
    const roots = ['a', 'b'].map(side => {
      const root = join(scratch, side);
      mkdirSync(join(root, 'game-map/assets'), { recursive: true });
      mkdirSync(join(root, 'game-mode/audio'), { recursive: true });
      writeFileSync(join(root, 'game-map/index.html'), side);
      writeFileSync(join(root, 'game-map/assets/battle.js'), side + ' 잔해');
      writeFileSync(join(root, 'game-map/battle-prefetch.json'), '["assets/battle.js"]');
      writeFileSync(join(root, 'game-mode/audio/sounds.json'), JSON.stringify({ side }));
      return root;
    });
    for (const [i, side] of ['a', 'b'].entries()) {
      const server = await serveSide(side, i ? join(roots[i], 'game-map') : roots[i]);
      try {
        const origin = 'http://127.0.0.1:' + server.port;
        assert.equal(await (await fetch(origin + '/game-map/index.html')).text(), side);
        const first = await fetch(origin + '/?debug&seed=2', { redirect: 'manual' });
        assert.deepEqual([first.status, first.headers.get('location')], [302, '/game-map/home.html?debug&seed=2'], '전투로 바로 보내지 않는다');
        assert.deepEqual(await (await fetch(origin + '/game-mode/audio/sounds.json')).json(), { side });
      } finally { await server.close(); }
    }
    const { identify, pairOf } = await import('./folders.mjs');
    const pair = pairOf(roots);
    assert.equal(pair.a.dir, roots[0]);
    assert.equal(identify(join(roots[1], 'game-map')).assets, pair.b.assets);
    assert.throws(() => pairOf([roots[0], roots[0]]));
    assert.throws(() => identify(join(scratch, 'absent')));
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});

test('묶음의 빈 재질과 그림자, 건물마다 반복해서 참조한 파편을 구분한다', async () => {
  const { inventory } = await import('./inventory.mjs');
  const mat = {}, unused = {}, ground = { isMesh: true, geometry: {}, material: {} };
  const page = { ...ground }, slot = { set: { mesh: ground, lent: [page, null] } };
  const wall = { isMesh: true, geometry: {}, material: [mat, unused] };
  const shadow = { isMesh: true, geometry: {}, material: unused };
  const building = () => ({ rubbleMesh: { userData: { scraps: [slot, slot, null, false], cuts: [{ material: mat }] } } });
  const world = { __fell: [building(), building()], __battle: { scene: { getObjectByName: key => key === 'Ruin walls' ? wall : shadow } } };
  globalThis.window = world;
  try {
    const b = inventory(2);
    assert.equal(b.pieces, 4);
    assert.deepEqual(b.wall, { meshes: 1, geometry: 1, materials: 1 });
    assert.deepEqual(b.ground, { meshes: 2, geometry: 1, materials: 1 });
    assert.deepEqual(b.all, { meshes: 3, geometry: 2, materials: 2 });
    assert.equal(b.shadow.geometry, 1);
    world.__battle.scene.getObjectByName = () => undefined;
    for (const b of world.__fell) b.rubbleMesh.userData.cuts = [{ isMesh: true, geometry: {}, material: mat }];
    const a = inventory(2);
    assert.deepEqual(a.wall, { meshes: 2, geometry: 2, materials: 1 });
    assert.deepEqual(a.all, { meshes: 4, geometry: 3, materials: 2 });
    assert.equal(inventory(0).all.materials, 0);
  } finally { delete globalThis.window; }
});

test('280초 차례에 들어가지 않을 판은 데이터 보존 후 다음에 잰다', async () => {
  const { nextFits, remaining } = await import('./folders.mjs');
  assert.equal(nextFits(80, 80), true);
  assert.equal(nextFits(123, 120), false);
  assert.equal(remaining(7360), 237640);
  assert.equal(remaining(245001), 1);
});

test('정지 여섯 시야와 15초 주행의 CPU·GPU 및 전송량을 따로 집계한다', async () => {
  process.env.RESULTS = resolve(import.meta.dirname, '../../.local-data/test-measure');
  const { scores } = await import('./compare.mjs');
  const n = 40;
  const initial = { w: 3, gpu: 7, d: 230, t: 330000, gap: 10 };
  const frames = Array.from({ length: 900 }, (_, i) => ({
    ...initial, w: 5, ms: i * 1000 / 60, x: i / 36, z: 5, yaw: i * Math.PI / 450, eye: i * Math.PI / 450,
    bytes: 640, matrixBytes: 64, wallBytes: 8, writes: 5, matrixWrites: 1, wallWrites: 1,
  }));
  const input = {
    n, groups: [{ n, missing: [], extra: [], errors: [] }],
    still: Array.from({ length: 6 }, (_, k) => ({ k, level: n, seen: { yaw: k * 60 }, rows: Array(160).fill(initial) })),
    result: { frames, duration: 15000, proof: 64, controls: 960, warm: 60, expected: n, fell: n, errors: [], extra: [], enemies: 0, lost: false, timed: true },
  };
  const r = scores(input);
  assert.equal(r.정지.w, 3);
  assert.equal(r.주행.w, 5);
  assert.equal(r.정지.frames, 960);
  assert.equal(r.주행.frames, 900);
  assert.equal(r.주행.matrixBytes, 57600);
  input.still[1].seen.yaw = 0;
  assert.throws(() => scores(input));
});
