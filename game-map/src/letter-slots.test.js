// 정본: [GPU에 올리는 것](../../design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, RGFormat } from 'three';
import { glyphCell, roadWordSheet, signPool, signSheet } from './world-real/letters.js';
import { tileResources } from './world-real/tile-resources.js';
import { drain } from './world-real/steps.js';
import { groundFloorSteps } from './world-real/ground-floor.js';
import { makeDetailRange } from './world-real/detail-range.js';

const context = { clearRect() {}, fillRect() {}, fillText() {}, getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) };
const page = t => {
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { delete globalThis.document; });
};

test('a sign material is used again: its picture is replaced and no new texture is made', t => {
  page(t);
  const made = [], pool = signPool(material => made.push(material));
  pool.fill(1);
  assert.equal(made.length, 1);
  const { material, release } = pool.take('Shop signs'), { map } = material;
  let freed = 0;
  map.addEventListener('dispose', () => freed++);
  const draw = rows => drain(signSheet({ width: 8, height: rows * 2, blocks: Array.from({ length: rows }, (_, row) => ({ left: 0, top: row * 2, width: 4, height: 2, cells: [{ kind: 'board', index: row, left: 0, top: 0, width: 4, height: 2 }] })) }, ({ index }) => '가' + index, () => {}, () => map));
  assert.equal(draw(2), map);
  assert.deepEqual([map.image.height, map.image.data.length], [4, 32]);
  map.onUpdate(map);
  material.emissiveIntensity = 1;
  freed = 0;
  release();
  assert.equal(freed, 1);
  const again = pool.take('Shop signs').material;
  assert.equal(again, material);
  assert.equal(again.emissiveIntensity, 0);
  draw(1);
  assert.deepEqual([map.image.height, map.image.data.length], [2, 16]);
  assert.equal(made.length, 1);
});

test('a tile borrows letters of the one road sheet and gives them back', () => {
  const copies = [];
  const renderer = { initTexture() {}, copyTextureToTexture: (source, map, box, at) => copies.push({ at: [at.x, at.y], mipmaps: map.generateMipmaps }) };
  const words = roadWordSheet(renderer), paint = () => new Uint8ClampedArray(glyphCell * glyphCell * 4);
  assert.equal(words.map.format, RGFormat);
  const first = words.take(['학', '교'], paint);
  assert.deepEqual(copies, [{ at: [0, 0], mipmaps: false }, { at: [glyphCell, 0], mipmaps: true }]);
  const second = words.take(['교', '앞'], paint);
  assert.equal(copies.length, 3);
  assert.deepEqual(second.uv.get('교'), first.uv.get('교'));
  first.release();
  first.release();
  // A freed cell keeps its letter until another one needs the room.
  words.take(['학'], paint);
  assert.equal(copies.length, 3);
});

test('when every cell is taken or free in turn, the oldest free one is painted over', () => {
  const renderer = { initTexture() {}, copyTextureToTexture() {} };
  const words = roadWordSheet(renderer), paint = () => new Uint8ClampedArray(glyphCell * glyphCell * 4);
  const all = words.take(Array.from({ length: 256 }, (_, i) => 'a' + i), paint);
  assert.equal(words.take(['b'], paint).uv.size, 0);
  all.release();
  assert.equal(words.take(['b'], paint).uv.size, 1);
});

test('새 글자 네 개마다 쉬고, 쉬는 동안 떠나면 빌린 칸을 돌려준다', () => {
  const sent = [], renderer = { initTexture() {}, copyTextureToTexture: () => sent.push(1) };
  const words = roadWordSheet(renderer), paint = () => new Uint8ClampedArray(glyphCell * glyphCell * 4), many = Array.from({ length: 256 }, (_, i) => 'a' + i);
  let turns = 0;
  for (const work = words.takeSteps(many.slice(0, 10), paint); !work.next().done;) assert.equal(sent.length, ++turns * 4);
  assert.deepEqual([turns, sent.length], [2, 10]);
  // 열 글자를 빌려 간 채 다른 조각이 두 번 쉬고 떠난다. 246칸이 모두 돌아와야 다음 조각이 다 빌린다.
  const left = words.takeSteps(many.slice(10), paint);
  left.next(); left.next();
  left.return();
  assert.equal(words.take(many.slice(10), paint).uv.size, 246);
  assert.equal(words.take(['b'], paint).uv.size, 0);
});

test('a leaving tile gives its borrowed places back once', () => {
  let released = 0;
  const { release } = tileResources({ useMaterials() {}, useTextures() {} }, { pictures: {}, twigs: {}, barks: [], leaves: [] });
  const group = new Group(), mesh = new Mesh();
  mesh.userData.release = () => released++;
  group.add(mesh);
  release(group);
  release(group);
  assert.equal(released, 1);
});

/** 길가 상가 넷. 1층 간판과 위층 돌출 간판이 모두 나온다. */
function shopStreet() {
  const buildings = Array.from({ length: 4 }, (_, i) => {
    const x = i * 14 - 28, ring = [[x, 0], [x + 12, 0], [x + 12, 10], [x, 10], [x, 0]];
    return { id: 'b' + i, ring, holes: [], point: [x + 6, 5], baseY: 0, heightM: 14, floors: 4, use: '근린생활시설', shops: [[1, '가게' + i], [2, '이층' + i], [3, '삼층' + i]] };
  });
  const road = { ring: [[-60, -8], [60, -8], [60, -.5], [-60, -.5], [-60, -8]], holes: [], point: [0, -4] };
  return { structures: { buildings }, street: { roadSurfaces: [road], parkingLots: [] }, mobility: { roads: [] } };
}

test('간판을 만들다 떠나기를 되풀이해도 빌린 간판이 모두 돌아오고 새 재질이 늘지 않는다', t => {
  page(t);
  const made = [], signs = signPool(material => made.push(material)), data = shopStreet();
  const { release } = tileResources({ useMaterials() {}, useTextures() {} }, { pictures: {}, twigs: {}, barks: [], leaves: [] });
  const build = most => {
    const group = new Group(), steps = groundFloorSteps(group, data, () => 0, new Set(), () => false, signs);
    let count = 0, done = false;
    while (count < most && !(done = steps.next().done)) count++;
    steps.return();
    return { group, count, done };
  };
  const whole = build(Infinity);
  assert.deepEqual(whole.group.children.map(mesh => mesh.name).filter(name => name.endsWith('signs')).sort(), ['Shop signs']);
  assert.equal(signs.lent, 1);
  release(whole.group);
  assert.equal(signs.lent, 0);
  for (let round = 0; round < 3; round++) for (let most = 0; most <= whole.count; most++) {
    const { group } = build(most);
    release(group);
    assert.equal(signs.lent, 0, most + '번째 걸음에서 떠난 조각이 간판을 돌려주지 않았다');
  }
  assert.equal(made.length, 1);
});

test('가까이에서만 보이는 간판을 칸으로 나눈 뒤에도 조각이 떠나면 간판이 모두 돌아온다', t => {
  page(t);
  const made = [], data = shopStreet();
  const { release } = tileResources({ useMaterials() {}, useTextures() {} }, { pictures: {}, twigs: {}, barks: [], leaves: [] });
  for (const packed of [true, false]) {
    const signs = signPool(material => made.push(material)), tile = new Group(), details = makeDetailRange(tile, { packed });
    let freed = 0;
    for (let round = 0; round < 3; round++) {
      const group = new Group();
      drain(groundFloorSteps(group, data, () => 0, new Set(), () => false, signs));
      tile.add(group);
      drain(details.addSteps(group));
      const maps = new Set(group.children.filter(({ name }) => name.endsWith('signs')).map(({ material }) => material.map));
      assert.equal(maps.size, 1);
      for (const map of maps) map.addEventListener('dispose', () => freed++);
      assert.equal(signs.lent, 1);
      release(group);
      assert.equal(signs.lent, 0, '돌아오지 않은 간판');
    }
    assert.ok(freed >= 3);
  }
  assert.equal(made.length, 2);
});

test('이미 돌려준 간판을 또 돌려줘도 다음에 빌려 간 조각의 그림을 지우지 않는다', t => {
  page(t);
  const signs = signPool();
  const first = signs.take('Shop signs');
  first.release();
  const second = signs.take('Shop signs');
  assert.equal(second.material, first.material);
  let freed = 0;
  second.material.map.addEventListener('dispose', () => freed++);
  first.release();
  assert.equal(freed, 0);
  assert.equal(signs.lent, 1);
  assert.notEqual(signs.take('Shop signs').material, second.material);
});

test('정원을 넘겨 빌린 여분 간판 재질은 own에 묶이지 않고 반납·회수 시 그림과 함께 해제된다', t => {
  page(t);
  const own = [], shared = new Set();
  const { own: register, release, retire } = tileResources({
    useMaterials(list) { own.push(...list); },
    useTextures() {},
  }, { pictures: {}, twigs: {}, leaves: [], barks: [] });
  const signs = signPool(material => { register(material); shared.add(material); });
  signs.fill(2);
  assert.equal(own.length, 2);

  const base1 = signs.take('Shop signs');
  const base2 = signs.take('Shop signs');
  const excess1 = signs.take('Shop signs');
  const excess2 = signs.take('Shop signs');
  assert.equal(signs.lent, 4);
  assert.equal(own.length, 2, '여분 재질은 tileResources.materials에 영구 등록되지 않는다');
  assert.equal(shared.has(excess1.material), false);

  let mapFreed1 = 0, matFreed1 = 0, mapFreed2 = 0, matFreed2 = 0, baseMatFreed = 0;
  base1.material.addEventListener('dispose', () => baseMatFreed++);
  excess1.material.map.addEventListener('dispose', () => mapFreed1++);
  excess1.material.addEventListener('dispose', () => matFreed1++);
  excess2.material.map.addEventListener('dispose', () => mapFreed2++);
  excess2.material.addEventListener('dispose', () => matFreed2++);

  // 직접 반납 시 여분 그림과 재질이 함께 해제되고 풀로 돌아가지 않는다.
  excess1.release();
  assert.deepEqual([mapFreed1, matFreed1, signs.lent], [1, 1, 3]);

  // 메시를 통한 지연 회수(retire)에서도 여분은 해제되고 기본 여유분은 재사용된다.
  const group = new Group(), mesh = new Mesh(undefined, excess2.material);
  mesh.userData.release = excess2.release;
  group.add(mesh);
  retire.start('excess', group);
  while (retire.busy) retire.advance();
  assert.ok(mapFreed2 >= 1 && matFreed2 >= 1);
  assert.equal(signs.lent, 2);

  base1.release();
  base2.release();
  assert.equal(baseMatFreed, 0, '기본 풀 재질은 살아 남아 재사용된다');
  const reused = signs.take('Shop signs');
  assert.ok(shared.has(reused.material));
  assert.notEqual(reused.material, excess1.material);
  reused.release();
  release(new Group());
  signs.dispose();
});

test('signPool fill warms every pooled 1x1 texture via initTexture', () => {
  const warmed = [];
  const pool = signPool(() => {}, tex => warmed.push(tex));
  pool.fill(4);
  assert.equal(warmed.length, 4);
  assert.ok(warmed.every(t => t.image.width === 1 && t.image.height === 1));
  pool.dispose();
});
