// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
import assert from 'node:assert/strict';
import test from 'node:test';
import { drawRules, hold, pixelScale, pixelsAt, stageOf } from '../../game-map/src/shared/draw-rules.js';

const views = [[false, false], [false, true], [true, false], [true, true]].map(([battle, touch]) => drawRules({ battle, touch }));
const lens = { projectionMatrix: { elements: [0, 0, 0, 0, 0, 1 / Math.tan(22 * Math.PI / 180)] } };
const iphone = pixelScale(lens, 663), mac = pixelScale(lens, 1080);

test('1m의 화소는 정책의 두 기기와 같다', () => {
  assert.equal(Math.round(iphone), 820);
  assert.equal(Math.round(mac), 1337);
  assert.equal(Math.round(pixelsAt(iphone, 8, 83)), 79);
});

test('네 화면의 종류가 같고 칸의 차례가 맞는다', () => {
  const names = Object.keys(views[0]);
  for (const rules of views) {
    assert.deepEqual(Object.keys(rules), names);
    for (const { kind, label, lod, impostor, end, unit, edges, picture, gone } of Object.values(rules).filter(each => each.kind)) {
      assert.ok(label && unit && lod && impostor && end, kind);
      assert.equal(edges.length, gone, kind);
      assert.equal(picture, gone - 1, kind);
      // 0m는 처음부터 임포스터인 하늘뿐이다.
      for (const edge of edges) assert.ok((edge.px ?? edge.m) > 0 || kind === 'sky' && edge.m === 0, kind);
    }
  }
});

test('가까운 것에서 먼 것으로 갈수록 단계가 되돌아가지 않는다', () => {
  for (const rules of views) for (const rule of Object.values(rules).filter(each => each.kind)) for (const scale of [iphone, mac]) for (const size of [.5, 1.8, 4.5, 8, 18, 60]) {
    let last = 0;
    for (let metres = 1; metres < 3000; metres *= 1.03) {
      const stage = stageOf(rule, undefined, metres, scale, size);
      assert.ok(stage >= last && stage <= rule.gone, `${rule.kind} ${size}m ${metres.toFixed(0)}m: ${last} → ${stage}`);
      last = stage;
    }
  }
});

test('7.5% 안에서 흔들려도 단계가 바뀌지 않는다', () => {
  const { enemy, streetPiece } = views[3], edge = iphone * 8 / 181;
  let stage = stageOf(enemy, undefined, edge * .99, iphone, 8);
  assert.equal(stage, 1);
  for (const shake of [1.05, .95, 1.07, .94]) assert.equal(stageOf(enemy, stage, edge * shake, iphone, 8), 1);
  stage = stageOf(enemy, stage, edge * 1.1, iphone, 8);
  assert.equal(stage, 2);
  for (const shake of [1.05, .95, .935]) assert.equal(stageOf(enemy, stage, edge * shake, iphone, 8), 2);
  assert.equal(stageOf(enemy, stage, edge * .9, iphone, 8), 1);
  assert.equal(stageOf(streetPiece, 0, 55 * (1 + hold) - .1), 0);
  assert.equal(stageOf(streetPiece, 0, 55 * (1 + hold) + .1), streetPiece.picture);
  assert.equal(stageOf(streetPiece, streetPiece.picture, 55 * (1 - hold) + .1), streetPiece.picture);
});

test('위에서 보는 끝은 일반모드에만 있다', () => {
  for (const { reach, tree, felledTree, ridge, wall, roofRoom, ground, water } of views.slice(0, 2)) {
    for (const { end } of [tree, felledTree]) assert.deepEqual(end, { m: 560, above: 1120 });
    assert.deepEqual(ridge.end, { m: 20_000, above: 0 });
    // 옥상 상자는 벽과 함께 끝나고, 조각의 땅과 물은 지은 조각을 그리는 끝까지다. 그 밖은 먼 땅의 끝까지 먼 땅이다.
    assert.equal(roofRoom.end.above, wall.end.above);
    for (const { impostor, end } of [ground, water]) assert.deepEqual([impostor, end], [{ m: reach.open, above: reach.longest },  { m: reach.far, above: reach.farAbove, cast: reach.far }]);
  }
  for (const rules of views.slice(2)) for (const { kind, end } of Object.values(rules).filter(each => each.kind)) assert.deepEqual([end.above, end.cast, rules[kind].impostor.above], [undefined, undefined, undefined], kind);
});

test('구역만 연 지도의 표는 벽, 지붕, 땅, 물이 그리는 끝까지 구역의 것이라는 데서만 다르다', () => {
  for (const [touch, whole] of [[false, views[0]], [true, views[1]]]) {
    const { reach, ...region } = drawRules({ touch, alone: true });
    assert.deepEqual(reach, whole.reach);
    assert.deepEqual(Object.keys(region).filter(kind => JSON.stringify(region[kind]) !== JSON.stringify(whole[kind])), ['wall', 'roof', 'ruin', 'ground', 'water']);
    for (const { edges, end } of [region.wall, region.roof]) assert.deepEqual([edges.slice(0, 2), end], [whole.wall.edges.slice(0, 2), { m: reach.longest, above: reach.longest }]);
    for (const { lod, impostor, end } of [region.ground, region.water]) assert.deepEqual([lod, impostor, end], [whole.ground.lod, { m: reach.longest, above: reach.longest }, { m: reach.longest, above: reach.longest, cast: reach.longest }]);
  }
});

test('정책의 바뀌는 자리와 같다', () => {
  const phone = views[3], desk = views[2];
  assert.equal(stageOf(phone.wall, undefined, 41, iphone), 0);
  assert.equal(stageOf(phone.wall, undefined, 43, iphone), 1);
  assert.equal(stageOf(phone.wall, undefined, 61, iphone), phone.wall.picture);
  assert.equal(stageOf(desk.wall, undefined, 97, mac), 1);
  assert.equal(stageOf(desk.wall, undefined, 99, mac), desk.wall.picture);
  assert.equal(stageOf(phone.wall, undefined, 309, iphone), phone.wall.gone);
  assert.equal(stageOf(phone.player, undefined, 185, iphone, 18), phone.player.picture);
  assert.equal(stageOf(phone.sign, undefined, 400, iphone, 2), phone.sign.gone);
});

test('먼 능선은 4km에서 임포스터로 바뀌고 20km에서 끝난다', () => {
  for (const [at, { ridge }] of views.entries()) {
    const battle = at > 1;
    assert.deepEqual([ridge.from, ridge.fall], battle ? [540, 26] : [780, 33]);
    assert.deepEqual([3999, 4001, 19_999, 20_001].map(metres => stageOf(ridge, undefined, metres)), [0, ridge.picture, ridge.picture, ridge.gone]);
  }
});
