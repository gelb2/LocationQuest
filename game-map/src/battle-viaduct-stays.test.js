// 정본: [절단 칸과 작업 자리](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { bindPiece, cutCounts, cutEvictions, mountPieces, piece, releaseCuts, stockPieces, watchCuts } from './battle/cut.js';
import { isLasting, stripSpans } from './battle/strip-shape.js';
import { withRailDecks } from './mapped/viaducts.js';
import { wireStrips } from './battle/strips.js';

const mats = Object.fromEntries(['deck', 'bridge', 'darkMetal', 'laneYellow', 'laneWhite'].map(name => [name, new MeshBasicMaterial({ name })]));
const lost = [], folder = new URL('./world-real/viaducts/', import.meta.url);
stockPieces();
mountPieces(new Group(), { defer() {} }, new MeshBasicMaterial());
const strips = wireStrips({ mats, lost: half => lost.push(half) });
const drawn = owner => owner.grp?.userData.cuts.length ?? 0;
const plain = () => cutCounts().filter(({ kind }) => kind === 'plain');

/** 조각마다 부서지는 고가의 단면 목록. 칸이 많은 것부터다. 게임처럼 고가 선로(rail-decks)를 더한다. */
const read = (kind, name) => { const at = new URL(`./world-real/${kind}/${name}`, import.meta.url); return existsSync(at) ? JSON.parse(readFileSync(at)) : undefined; };
const names = new Set([...readdirSync(folder), ...readdirSync(new URL('./world-real/rail-decks/', import.meta.url))].filter(name => /^-?\d+_-?\d+\.json$/.test(name)));
const tiles = [...names].sort().map(name => {
  const { strips: all } = withRailDecks(read('viaducts', name), read('rail-decks', name));
  const found = all.filter(strip => !isLasting(strip)).map(strip => ({ strip, ...stripSpans(strip, [0, 0]) })).filter(({ spans }) => spans.length > 1);
  return { name, found: found.sort((a, b) => b.spans.length - a.spans.length) };
});

/** 고가 하나에서 고른 칸을 끊는다. decks.js 의 breakSpan 처럼 두 조각을 먼저, 남은 구간을 뒤에 짓는다. */
function cutThrough({ strip, rows, marks, spans }, chosen) {
  const bridge = { strip, rows, marks, broken: [] };
  bridge.spans = spans.map(own => ({ ...own, bridge, state: 'intact', halves: [] }));
  for (const b of bridge.spans.filter((_, i) => chosen(i, spans.length))) {
    b.state = 'collapsing';
    strips.halve(b);
    bridge.broken.push(b);
  }
  strips.rest(bridge);
  for (const b of bridge.broken) b.state = 'ruined';
  bridge.had = bridge.rest.map(drawn);
  return bridge;
}
function clear(bridges) {
  for (const { rest, broken } of bridges) { strips.discard(rest); for (const b of broken) strips.discard(b.halves); }
  assert.equal(strips.counts().active, 0);
}
const whole = ({ rest, had }) => rest.every((section, i) => had[i] > 0 && drawn(section) === had[i]);

// 2027-01-03 고가 선로 끝을 땅까지 내리는 상판을 더해 고가가 셋 이상인 조각이 142곳에서 144곳이 됐다.
test('고가가 셋 이상인 조각 144곳에서 고가를 모두 끊어도 멀쩡한 상판이 남고, 떨어진 두 조각도 남는다', () => {
  const many = tiles.filter(({ found }) => found.length > 2), short = [], fallen = [];
  assert.equal(many.length, 144);
  for (const { name, found } of many) {
    const bridges = [];
    for (const one of found) {
      bridges.push(cutThrough(one, (i, n) => i === n >> 1));
      if (!bridges.every(whole)) { short.push(`${name} ${bridges.length}번째`); break; }
    }
    if (!bridges.every(({ broken }) => broken.every(b => b.halves.every(half => drawn(half) > 0)))) fallen.push(name);
    clear(bridges);
  }
  assert.deepEqual([short.length, fallen.length], [0, 0], `상판이 빠진 조각: ${short}, 떨어진 두 조각이 빠진 조각: ${fallen}`);
});

test('한 조각의 고가를 한 칸 걸러 모두 끊어도 멀쩡한 상판은 빠지지 않는다', () => {
  const short = [], before = cutEvictions().standing;
  for (const { name, found } of tiles) {
    const bridges = found.map(one => cutThrough(one, i => i % 2));
    if (!bridges.every(whole)) short.push(name);
    clear(bridges);
  }
  assert.deepEqual(short, []);
  assert.equal(cutEvictions().standing, before);
});

test('화면 밖이어도 떨어진 조각을 먼저 내주고, 내준 조각은 그림이 통째로 빠지며 알린다', () => {
  const longest = tiles.flatMap(({ found }) => found).filter(({ spans }) => spans.length > 4).slice(0, 3);
  watchCuts(() => false);
  try {
    const bridges = longest.map(one => cutThrough(one, (i, n) => i === n >> 1)), other = new Group(), before = lost.length;
    // 남은 칸을 새것이 모두 차지할 때까지 빌린다.
    const halves = bridges.flatMap(({ broken }) => broken.flatMap(b => b.halves));
    for (const { kind, room, size, active } of plain()) for (let i = active; i < size; i++) bindPiece(piece({ count: room, position: new Float32Array(room * 3), normal: new Float32Array(room * 3), uv: new Float32Array(room * 2) }, mats.deck), other);
    assert.ok(plain().every(({ size, active }) => size === active));
    other.userData.house = { state: 'intact' };
    const small = { count: 3, position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6) };
    bindPiece(piece(small, mats.deck), other);
    assert.equal(lost.length, before + 1);
    assert.ok(lost.at(-1) === halves[0], '가장 먼저 떨어진 조각');
    assert.ok(!halves[0].grp, '일부만 남지 않는다');
    assert.ok(halves.slice(1).every(half => drawn(half) > 0));
    assert.ok(bridges.every(whole));
    releaseCuts(other.userData);
    clear(bridges);
  } finally { watchCuts(null); }
});

test('자세 무리가 모자라도 멀쩡한 구간이 아니라 떨어진 조각을 내준다', () => {
  const one = tiles.flatMap(({ found }) => found).find(({ spans }) => spans.length > 4);
  const bridge = cutThrough(one, i => i === 2), before = lost.length, spare = strips.counts().size - strips.counts().active;
  const others = Array.from({ length: spare + 2 }, () => ({}));
  for (const owner of others) strips.take(owner, { state: 'ruined' });
  assert.ok(whole(bridge));
  assert.equal(lost.length, before + 2);
  assert.ok(bridge.broken[0].halves.every(half => lost.includes(half) && !half.grp));
  strips.discard(others);
  clear([bridge]);
});
