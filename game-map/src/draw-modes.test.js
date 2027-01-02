// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 일반모드와 전투의 그리는 조건이 서로 영향을 주지 않는지, 나누기 전의 값과 기기의 기준이 그대로인지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { battleDraw } from './shared/draw-battle.js';
import { exploreDraw } from './shared/draw-explore.js';
import { drawKinds } from './shared/draw-kinds.js';
import { drawRules, hold, stageOf } from './shared/draw-rules.js';

const names = Object.keys(drawKinds), devices = [false, true], iphone = 820;
const views = devices.flatMap(touch => [{ touch }, { touch, battle: true }, { touch, alone: true }]);
const valuesOf = ({ lod, impostor, end, plain, from, fall }) => JSON.stringify({ lod, impostor, end, plain, from, fall });
const differ = (a, b) => names.filter(kind => valuesOf(a[kind]) !== valuesOf(b[kind]));
const absentIn = rules => names.filter(kind => rules[kind].absent);
/** 안의 숫자를 모두 못 쓰는 값으로 바꾼다. */
function spoil(value) { for (const key of Object.keys(value)) if (typeof value[key] === 'number') value[key] = -1; else if (typeof value[key] === 'object') spoil(value[key]); }
function frozen(value, at) { assert.ok(Object.isFrozen(value), at); for (const [key, each] of Object.entries(value)) if (each && typeof each === 'object') frozen(each, at + '.' + key); }

test('한 모드의 정책을 모두 바꿔도 다른 모드와 이미 짠 표는 그대로다', () => {
  for (const touch of devices) for (const [change, keep] of [[exploreDraw, battleDraw], [battleDraw, exploreDraw]]) {
    const kept = keep({ touch }), before = structuredClone(kept), tables = structuredClone(views.map(drawRules)), changed = change({ touch });
    spoil(changed);
    assert.equal(changed.kinds.wall.end.m, -1);
    assert.deepEqual(kept, before);
    assert.deepEqual(keep({ touch }), before);
    assert.deepEqual(views.map(drawRules), tables);
  }
});

test('모든 종류에 줄이 있고 표는 속까지 얼어 있다', () => {
  for (const policy of [exploreDraw(), battleDraw()]) assert.deepEqual(Object.keys(policy.kinds).filter(kind => !drawKinds[kind]), []);
  for (const kind of names) assert.ok(exploreDraw().kinds[kind] || battleDraw().kinds[kind], kind);
  for (const view of views) {
    const rules = drawRules(view);
    assert.deepEqual(Object.keys(rules), ['reach', ...names]);
    assert.equal(drawRules({ ...view }), rules);
    frozen(rules, JSON.stringify(view));
  }
});

test('그 화면에 없는 종류는 모드마다 따로다', () => {
  for (const touch of devices) {
    const missing = ['enemy', 'wreck', 'escort', 'as03', 'container', 'missile', 'player', 'ruin', 'crushedCar', 'fallenLamp', 'deck', 'felledTree', 'crack', 'rod', 'salvo', 'splash'];
    assert.deepEqual(absentIn(drawRules({ touch })), missing);
    assert.deepEqual(absentIn(drawRules({ touch, alone: true })), missing);
    assert.deepEqual(absentIn(drawRules({ touch, battle: true })), ['mark', 'bird', 'jet', 'train', 'boat']);
  }
});

test('두 모드의 값이 갈리는 종류와 그 값이 나누기 전과 같다', () => {
  for (const touch of devices) {
    const walk = drawRules({ touch }), fight = drawRules({ touch, battle: true }), open = touch ? 308 : 574;
    assert.deepEqual(differ(walk, fight), ['wall', 'roof', 'ruin', 'wallFrame', 'wallPipe', 'roofRoom', 'parkedCar', 'crushedCar', 'movingCar', 'busStop', 'streetPiece', 'bridge', 'rail', 'deck', 'ground', 'water', 'ridge', 'mark', 'tree', 'felledTree']);
    const ends = rules => ['wall', 'wallFrame', 'wallPipe', 'roofRoom', 'parkedCar', 'movingCar', 'busStop', 'streetPiece', 'bridge', 'ground', 'ridge', 'mark', 'tree'].map(kind => rules[kind].end);
    assert.deepEqual(ends(walk), [{ m: open, above: 574 }, { m: 49 }, { m: 105 }, { m: 220, above: 574 }, { m: 280 }, { m: 280 }, { m: 280 }, { m: 224 }, { m: 560, above: 1600, cast: 560 }, { m: 800, above: 3600, cast: 800 }, { m: 20_000, above: 0 }, { m: 800, above: 1600 }, { m: 560, above: 1120 }]);
    assert.deepEqual(ends(fight), [open, 35, 70, 220, 250, 250, 130, 130, 560, 560, 20_000, 560, 560].map(m => ({ m })));
    assert.deepEqual([walk, fight].map(({ ground }) => ground.impostor), [{ m: open, above: 1600 }, { m: open }]);
    assert.deepEqual([walk, fight].map(({ ridge }) => [ridge.from, ridge.fall]), [[780, 33], [540, 26]]);
  }
});

test('그리는 끝은 모드와 기기마다 나누기 전과 같다', () => {
  const same = { openAbove: 574, draw: 560, fine: 560, farAbove: 3600, hazeFrom: .55, boxCell: 240, cell: 64, narrow: 2.9, narrowAbove: 1.43, cover: { houses: 200, farHouses: 250, farFrom: 100, reach: 300, steep: 40 } }, glass = { tall: 100, narrow: 5, dry: .3 };
  const walk = { ...same, far: 800, longest: 1600, mirror: { ...glass, river: 560, stream: 480 } }, fight = { ...same, far: 560, longest: 560, mirror: { ...glass, river: 420, stream: 308 } };
  assert.deepEqual(drawRules().reach, { ...walk, open: 574, keep: 1500 });
  assert.deepEqual(drawRules({ touch: true }).reach, { ...walk, open: 308, keep: 940 });
  assert.deepEqual(drawRules({ battle: true }).reach, { ...fight, open: 574, keep: 1500 });
  assert.deepEqual(drawRules({ battle: true, touch: true }).reach, { ...fight, open: 308, keep: 560 });
});

test('휴대폰·태블릿과 데스크톱은 두 모드에서 같은 종류만 갈린다', () => {
  for (const battle of [false, true]) {
    const [desk, phone] = devices.map(touch => drawRules({ battle, touch }));
    assert.deepEqual(differ(desk, phone), ['wall', 'roof', 'ruin', 'ground', 'water', 'tree', 'felledTree']);
    assert.deepEqual([desk, phone].map(({ tree }) => [tree.lod.m[0], tree.impostor.m]), [[57, 57], [42, 42]]);
  }
});

test('구역만 연 지도는 battle 을 함께 주어도 일반모드의 표다', () => {
  for (const touch of devices) {
    const region = drawRules({ touch, alone: true }), whole = drawRules({ touch });
    assert.equal(drawRules({ touch, alone: true, battle: true }), region);
    assert.deepEqual(region.reach, whole.reach);
    assert.deepEqual(differ(region, whole), ['wall', 'roof', 'ruin', 'ground', 'water']);
    assert.deepEqual([region.wall.end, region.ground.impostor, region.ground.end], [{ m: 1600, above: 1600 }, { m: 1600, above: 1600 }, { m: 1600, above: 1600, cast: 1600 }]);
  }
});

test('전투에만 있는 것의 화질이 나누기 전과 같다', () => {
  for (const touch of devices) {
    const rules = drawRules({ battle: true, touch }), row = ({ lod, impostor, end }) => [...lod.px, impostor.px, end.m];
    for (const kind of ['enemy', 'escort', 'as03', 'container', 'missile']) assert.deepEqual(row(rules[kind]), [541, 181, 79, 560], kind);
    assert.deepEqual(row(rules.wreck), [700, 280, 93, 560]);
    assert.deepEqual(row(rules.player), [541, 158, 100, Infinity]);
    for (const kind of ['blast', 'rod', 'salvo', 'splash']) assert.deepEqual(row(rules[kind]), [48, 16, 800], kind);
    assert.deepEqual(row(rules.crack), [48, 16, 120]);
  }
});

test('같은 셈으로 고르고 끝은 제 모드의 값을 따른다', () => {
  const walk = drawRules({ touch: true }), fight = drawRules({ battle: true, touch: true });
  for (const { wall } of [walk, fight]) assert.deepEqual([41, 43, 61, 309].map(metres => stageOf(wall, undefined, metres, iphone)), [0, 1, wall.picture, wall.gone]);
  for (const [kind, metres, size] of [['busStop', 200, 3], ['parkedCar', 260, 4.5], ['streetPiece', 180, 1], ['ground', 700, 32]])
    assert.deepEqual([walk, fight].map(rules => stageOf(rules[kind], undefined, metres, iphone, size)), [walk[kind].picture, fight[kind].gone], kind);
  // 들고 나는 여유는 두 모드가 같다.
  for (const { busStop } of [walk, fight]) {
    const { m } = busStop.end;
    assert.equal(stageOf(busStop, busStop.picture, m * (1 + hold) - .1, iphone, 3), busStop.picture);
    assert.equal(stageOf(busStop, busStop.picture, m * (1 + hold) + .1, iphone, 3), busStop.gone);
    assert.equal(stageOf(busStop, busStop.gone, m * (1 - hold) + .1, iphone, 3), busStop.gone);
  }
});
