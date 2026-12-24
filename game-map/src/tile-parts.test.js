// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { signPool } from './world-real/letters.js';
import { beginPart, dropPart, failPart, joinPart, leaveParts, settleTile } from './world-real/tile-parts.js';
import { tileResources } from './world-real/tile-resources.js';
import { farTasks, revealSurface, stageSurface } from './world-real/tile-stream.js';

const { release, retire } = tileResources({ useMaterials() {}, useTextures() {} }, { pictures: {}, twigs: {}, barks: [], leaves: [] });
const makeTile = () => {
  const tile = { state: 'building', group: new Group(), tasks: [], resumed: [], loose: new Map(), controller: new AbortController(), slot: {}, planned: true, planUploaded: true };
  tile.slot.tile = tile;
  return tile;
};
/** 간판 하나를 빌려 메시에 붙이는 단계. 빌리기 전, 빌린 뒤, 메시에 붙인 뒤에 쉰다. */
function* signPart(group, signs, shapes) {
  yield;
  const loan = signs.take('Shop signs');
  let mesh;
  try {
    yield;
    mesh = new Mesh(new BoxGeometry(), loan.material);
    const { geometry } = mesh;
    shapes.add(geometry);
    geometry.addEventListener('dispose', () => shapes.delete(geometry));
    mesh.userData.release = loan.release;
    group.add(mesh);
  } finally { if (!mesh) loan.release(); }
  yield;
}

test('어느 걸음에서 떠나도 붙지 못한 묶음의 간판과 도형을 한 번씩 돌려준다', () => {
  const made = [], shapes = new Set(), signs = signPool(material => made.push(material));
  for (let round = 0; round < 50; round++) {
    // 넷째 걸음은 다 만들고 붙을 차례를 기다리는 묶음, 다섯째는 붙은 묶음이다.
    for (let most = 0; most <= 5; most++) {
      const tile = makeTile(), group = new Group(), steps = beginPart(tile, group, signPart(group, signs, shapes));
      for (let i = 0; i < Math.min(most, 4); i++) steps.next();
      if (most === 5) { tile.group.add(group); joinPart(tile, group); }
      tile.state = 'gone';
      const groups = [tile.group, ...leaveParts(tile)];
      if (round % 2) { retire.start(round + ' ' + most, groups); while (retire.busy) retire.advance(); } else release(groups);
      assert.equal(signs.lent, 0, most + '번째 걸음');
      assert.equal(shapes.size, 0, most + '번째 걸음');
      assert.equal(tile.loose.size, 0);
      // 기다리던 일이 뒤늦게 끝나 다시 버려도 한 번만 돌려준다.
      dropPart({ tile, group, steps }, release);
      assert.equal(signs.lent, 0);
    }
  }
  assert.equal(made.length, 1);
});

test('단계가 오류를 내면 만들던 것을 돌려주고, 남은 기본 단계가 없으면 조각을 마친다', () => {
  const shapes = new Set(), signs = signPool(), tile = makeTile(), group = new Group();
  const steps = beginPart(tile, group, (function* () { yield* signPart(group, signs, shapes); throw new Error('다리'); })());
  for (let i = 0; i < 3; i++) steps.next();
  assert.deepEqual([signs.lent, shapes.size], [1, 1]);
  assert.throws(() => steps.next(), /다리/);
  tile.tasks.push({ klass: 1 }, { klass: 2 });
  failPart({ tile, group, steps, klass: 1, label: 'far 6' }, release);
  assert.deepEqual([signs.lent, shapes.size, group.children.length, tile.loose.size], [0, 0, 0, 0]);
  assert.equal(settleTile(tile), false);
  assert.equal(tile.state, 'building');
  tile.tasks.shift();
  tile.parked = 1;
  assert.equal(settleTile(tile), false);
  tile.parked = 0;
  assert.equal(settleTile(tile), true);
  assert.equal(tile.state, 'built');
  assert.equal(tile.tasks.length, 1);
  assert.equal(tile.broken, undefined);
});

test('다리 단계가 오류를 내도 나머지 길과 건물이 보인다', () => {
  const tile = makeTile(), labels = farTasks(Array(10).fill(() => {}), true).map(({ label }) => label);
  tile.streamSurface = true;
  stageSurface(tile, new Group(), 'prepare');
  for (const label of labels) {
    const group = new Group(), steps = beginPart(tile, group, (function* () {})());
    group.add(new Mesh(undefined, new MeshStandardMaterial()));
    if (label === 'far 6') failPart({ tile, group, steps, klass: 1, label }, release);
    else tile.group.add(group);
    stageSurface(tile, group, label);
  }
  assert.equal(revealSurface(tile), true);
  assert.equal(tile.group.visible, true);
});

test('조각의 자료를 읽지 못하면 남은 단계를 빼고 마친다', () => {
  const tile = makeTile(), group = new Group(), steps = beginPart(tile, group, (function* () { throw new Error('자료'); })());
  assert.throws(() => steps.next(), /자료/);
  tile.tasks.push({ klass: 1 });
  tile.pieces = [{}];
  failPart({ tile, group, steps, klass: 0, label: 'prepare' }, release);
  assert.equal(settleTile(tile), true);
  assert.deepEqual([tile.broken, tile.pieces, tile.state], [true, undefined, 'built']);
});

test('지도는 만드는 묶음을 모두 적어 두고, 떠날 때와 오류가 났을 때 돌려준다', async () => {
  const source = await readFile(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  const between = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
  assert.match(between('  function nextTask()', '\n  }\n'), /beginPart\(tile, group,/);
  assert.match(between('  function close(tile', '\n  }\n'), /leaveParts\(tile\)/);
  assert.match(between('  function join(tile', '\n  }\n'), /joinPart\(tile, group\)/);
  const grow = between('  function grow(', '\n  }\n');
  assert.match(grow, /catch \(error\) \{[^]*failPart\(current, release\);[^]*settleTile\(current\.tile\)[^]*continue;/);
  assert.match(grow, /state === 'gone'\) \{ building = undefined; dropPart\(current, release\); continue; \}/);
});
