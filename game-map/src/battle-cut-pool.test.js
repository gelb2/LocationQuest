// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { bindPiece, clipEach, cutCounts, cutEvictions, eachPiece, giveBack, piece, releaseCuts, reclaimable, spare, stockPieces, watchCuts, workOn } from './battle/cut.js';
import { soupWork } from './battle/work.js';

function part(count, extra) {
  const data = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
  if (extra) data[extra] = new Float32Array(count * 3);
  return data;
}

test('준비한 924개를 전부 빌려도 재준비로 늘어나지 않는다', () => {
  stockPieces();
  const initial = spare();
  const expected = [
    ['wall', 300, 84], ['wall', 900, 8], ['wall', 4200, 12], ['painted', 300, 96], ['painted', 1200, 64], ['painted', 4200, 36],
    ['plain', 150, 320], ['plain', 600, 80], ['plain', 4200, 24], ['detail', 300, 108], ['detail', 1200, 52], ['detail', 4200, 40],
  ];
  assert.equal(expected.reduce((n, bin) => n + bin[2], 0), 924);
  assert.equal(new Set(initial).size, 924);
  for (const [kind, room, count] of expected)
    assert.equal(initial.filter(g => g.userData.kind === kind && g.userData.room === room).length, count);
  const ids = initial.map(g => g.id);
  stockPieces();
  assert.deepEqual(spare().map(g => g.id), ids);

  const inputs = { wall: part(3, 'rim'), painted: part(3, 'color'), plain: part(3), detail: part(3, 'finish') };
  const root = new Group();
  const borrowed = initial.map(({ userData }) => piece(inputs[userData.kind], null));
  for (const mesh of borrowed) bindPiece(mesh, root);
  assert.deepEqual(borrowed.map(mesh => mesh.geometry.id), ids);
  assert.equal(spare().length, 0);
  stockPieces();
  assert.equal(spare().length, 0);
  giveBack(root);
  giveBack(root);
  assert.deepEqual(spare().map(g => g.id), ids);
});

test('3603개 정점·전용 속성은 준비한 칸을 재사용하고 4203개 정점은 경계에서 나눈다', () => {
  stockPieces();
  const initial = spare(), large = part(3603), mesh = piece(large, null);
  assert.equal(mesh.geometry.userData.room, 4200);
  assert.ok(initial.includes(mesh.geometry));
  giveBack(mesh);
  stockPieces();
  const reused = piece(large, null);
  assert.ok(reused === mesh);
  giveBack(reused);

  const unique = piece(part(3, 'finish'), null);
  let disposed = 0;
  unique.geometry.addEventListener('dispose', () => disposed++);
  giveBack(unique);
  assert.equal(disposed, 0);
  assert.ok(spare().includes(unique.geometry));

  const long = part(4203), root = new Group();
  long.position.set([31, 32, 33], 4200 * 3);
  long.uv.set([.25, .75], 4200 * 2);
  eachPiece(long, null, [1, 2, 3], chunk => bindPiece(chunk, root));
  const { cuts } = root.userData;
  assert.deepEqual(cuts.map(chunk => chunk.geometry.drawRange.count), [4200, 3]);
  const { attributes: { position, uv }, drawRange: { start } } = cuts[1].geometry;
  assert.deepEqual(Array.from(position.array.slice(start * 3, start * 3 + 3)), [30, 30, 30]);
  assert.deepEqual(Array.from(uv.array.slice(start * 2, start * 2 + 2)), [.25, .75]);
  assert.ok(cutCounts().every(bin => !bin.overflow));
  giveBack(root);
  assert.deepEqual(spare().map(g => g.id), initial.map(g => g.id));
});

test('맞는 칸이 모두 차면 작은 빈 칸에 이어 담아 삼각형을 잃지 않는다', () => {
  stockPieces();
  const root = new Group(), large = () => part(4200, 'color'), held = [];
  const painted = () => cutCounts().filter(bin => bin.kind === 'painted');
  const before = cutEvictions();
  for (let i = 0; i < 36; i++) eachPiece(large(), null, undefined, mesh => { bindPiece(mesh, root); held.push(mesh); });
  assert.ok(held.every(mesh => mesh.geometry.userData.room === 4200));
  const split = [];
  eachPiece(large(), null, undefined, mesh => { bindPiece(mesh, root); split.push(mesh); });
  assert.deepEqual(split.map(mesh => mesh.geometry.drawRange.count), [1200, 1200, 1200, 600]);
  assert.equal(cutEvictions().spilled, before.spilled + 3);
  assert.equal(painted().reduce((n, bin) => n + bin.overflow, 0), 0);
  giveBack(root);
});

/** 전용 속성 칸의 수. */
const detailRoom = () => cutCounts().reduce((sum, bin) => bin.kind === 'detail' ? sum + bin.size : sum, 0);
// 메쉬를 assert.equal 에 그대로 넘기지 않는다. 틀렸을 때 Node 가 두 메쉬를 글로 풀어 적느라 224GB 를 썼다(2026-12-23).
test('칸이 모자라면 숨긴 것, 화면 밖, 땅에 멈춘 것, 무너지는 것, 서 있는 것 차례로 내주고 횟수를 남긴다', () => {
  stockPieces();
  const hidden = new Group(), away = new Group(), falling = new Group(), standing = new Group(), rubble = {}, house = { state: 'intact' };
  hidden.visible = false;
  away.position.set(1000, 0, 0);
  standing.userData.house = house;
  const borrow = (carrier, owner) => { const mesh = piece(part(3, 'finish'), null); bindPiece(mesh, carrier, owner); return mesh; };
  // 전용 속성 칸을 다 채운다. 서 있는 건물의 것이 가장 오래됐다.
  const whole = borrow(standing), moving = borrow(falling), rest = borrow(null, rubble), far = borrow(away), gone = borrow(hidden);
  const others = Array.from({ length: detailRoom() - 5 }, () => borrow(falling));
  watchCuts(ball => ball.center.x < 500);
  const before = cutEvictions(), taken = () => borrow(falling);
  try {
    for (const [expected, name] of [[gone, 'hidden'], [far, 'offscreen'], [rest, 'rubble'], [moving, 'falling']]) {
      assert.ok(taken() === expected, name);
      assert.equal(cutEvictions()[name], before[name] + 1);
    }
    for (let i = 0; i < detailRoom() + 16; i++) assert.ok(taken() !== whole);
    assert.equal(cutEvictions().standing, before.standing);
    assert.equal(others.length, detailRoom() - 5);
  } finally {
    watchCuts(null);
    for (const owner of [hidden, away, falling, standing]) giveBack(owner);
    releaseCuts(rubble);
  }
});

test('작업 자리가 모자라면 새로 잡지 않고 구간을 나눠 자르며, 나눌 수 없으면 센 뒤 던진다', () => {
  const source = part(30);
  for (let i = 0; i < 30; i += 3) source.position.set([i, 0, 0, i + 1, 0, 0, i, 1, 0], i * 3);
  const work = soupWork(9, 4), got = [];
  const before = cutEvictions().clipShort;
  clipEach(source, [[0, 1, 0, -1]], work, out => { for (let i = 0; i < out.count; i++) got.push(out.position[(out.first + i) * 3]); });
  assert.deepEqual(got, Array.from({ length: 30 }, (_, i) => source.position[i * 3]));
  assert.ok(cutEvictions().clipShort > before);
  assert.equal(work.counts().used, 0);
  assert.throws(() => clipEach(source, [[0, 1, 0, -1]], soupWork(2, 4), () => {}), /작업 자리 부족/);
  const small = soupWork(2, 4);
  assert.throws(() => small.seal(small.open(), 3), RangeError);
  assert.equal(small.counts().short, 1);
});

test('서 있는 건물에 숨겨 둔 깨진 단면은 벽보다 먼저 내준다', () => {
  stockPieces();
  const house = { state: 'intact' }, tier = new Group(), other = new Group();
  tier.userData.house = other.userData.house = house;
  const borrow = carrier => { const mesh = piece(part(3, 'finish'), null); bindPiece(mesh, carrier); return mesh; };
  const wall = borrow(tier), torn = borrow(tier);
  torn.userData.torn = true;
  torn.visible = false;
  for (let i = detailRoom() - 2; i > 0; i--) borrow(other);
  try {
    const before = cutEvictions();
    assert.ok(borrow(other) === torn, '숨긴 단면을 먼저 내준다');
    assert.equal(cutEvictions().hidden, before.hidden + 1);
    assert.equal(cutEvictions().standing, before.standing);
    assert.ok(tier.userData.cuts.includes(wall));
  } finally { giveBack(tier); giveBack(other); }
});

test('wall 4200칸이 차면 900칸을 이어 담아 0으로 놀리지 않는다', () => {
  stockPieces();
  const root = new Group(), wallCut = () => part(1800, 'rim'), before = cutEvictions();
  try {
    for (let i = 0; i < 65; i++) eachPiece(wallCut(), null, undefined, mesh => bindPiece(mesh, root));
    const wallBins = cutCounts().filter(bin => bin.kind === 'wall');
    const small = wallBins.find(bin => bin.room === 900), large = wallBins.find(bin => bin.room === 4200);
    assert.equal(small.active, small.size);
    assert.equal(large.active, large.size);
    assert.ok(cutEvictions().spilled > before.spilled);
  } finally { giveBack(root); }
});

test('무너지는 건물 칸을 거둘 때는 외벽보다 내부 단면(torn)을 먼저 내준다', () => {
  stockPieces();
  const tier = new Group(), other = new Group();
  tier.userData.house = other.userData.house = { state: 'collapsing' };
  const borrow = carrier => { const mesh = piece(part(3, 'finish'), null); bindPiece(mesh, carrier); return mesh; };
  const wall = borrow(tier), torn = borrow(tier);
  torn.userData.torn = true;
  torn.visible = true;
  for (let i = detailRoom() - 2; i > 0; i--) borrow(other);
  try {
    const before = cutEvictions();
    assert.ok(borrow(other) === torn, '같은 무너짐 순위에서는 내부 단면을 외벽보다 먼저 내준다');
    assert.equal(cutEvictions().falling, before.falling + 1);
    assert.ok(tier.userData.cuts.includes(wall));
  } finally { giveBack(tier); giveBack(other); }
});

test('보이는 외벽을 거두면 주인에게 한 번 알리고, 자르는 건물의 것은 남의 것이 없을 때만 거둔다', () => {
  stockPieces();
  const house = { state: 'collapsing' }, mine = { state: 'intact' }, tier = new Group(), own = new Group(), lost = [];
  tier.userData.house = house;
  own.userData.house = mine;
  tier.userData.lose = (rank, torn) => lost.push([rank, torn]);
  own.userData.lose = () => lost.push('own');
  const borrow = carrier => { const mesh = piece(part(3, 'finish'), null); bindPiece(mesh, carrier); return mesh; };
  const theirs = borrow(tier);
  const held = Array.from({ length: detailRoom() - 1 }, () => borrow(own));
  try {
    workOn(mine);
    const taken = borrow(own);
    assert.ok(taken === theirs, '자르는 건물이 아닌 것을 거둔다');
    assert.deepEqual(lost, [[4, false]]);
    assert.equal(workOn(mine), false);
    const again = borrow(own);
    assert.ok(held.includes(again), '남의 것이 없으면 제 것 가운데 오래된 것이다');
    assert.deepEqual(lost, [[4, false]], '자르는 건물은 스스로 치우지 않는다');
    assert.equal(workOn(null), true, '자르기를 마치면 잃은 것을 알린다');
    assert.equal(reclaimable('detail', 300), 0);
    mine.state = 'collapsing';
    own.visible = false;
    assert.equal(reclaimable('detail', 300), detailRoom(), '숨긴 칸은 바로 쓸 수 있다');
  } finally { workOn(null); giveBack(tier); giveBack(own); }
});
