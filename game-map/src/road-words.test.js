// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { covers, roadWords } from './mapped/road-words.js';

const box = (w, n, e, s) => [[w, n], [e, n], [e, s], [w, s], [w, n]];
/** 북쪽(-z)으로 가는 폭 `wide`m 길. 글자는 [내용, x, z], 화살표는 [x, z]에서 북쪽으로 4m다. */
const scene = (wide, texts, arrows = [], sidewalks = []) => ({
  mobility: { roads: [{ id: 'osm/way/1:0', role: 'residential', widthM: wide, ring: box(-wide / 2, -60, wide / 2, 60), holes: [], centerlines: [[[0, 60], [0, -60]]], markings: [
    ...texts.map(([text, x, z]) => ({ type: 'text', text, points: [[x, z + 3], [x, z - 3]] })), ...arrows.map(([x, z]) => ({ type: 'fill', points: [[x - .2, z], [x + .2, z], [x + .2, z - 4], [x - .2, z - 4]] }))] }] },
  street: { roadSurfaces: sidewalks.map(ring => ({ role: 'sidewalk', ring, holes: [] })), crosswalks: [] },
});
const half = word => [...word.text].length * word.step / 2, touches = (word, ring) => covers(word.x, word.z, word.fx, word.fz, word.along / 2, half(word), ring);
const square = word => [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([f, s]) => [word.x + word.fx * f * word.along / 2 - word.fz * s * half(word), word.z + word.fz * f * word.along / 2 + word.fx * s * half(word)]);

test('걸리는 것이 없는 글자는 기록된 자리에 원래 크기로 둔다', () => {
  assert.deepEqual(roadWords(scene(8, [['천천히', 1, 5]])).map(({ x, z, step, along }) => [x, z, step, along]), [[1, 5, 1, 2.6]]);
});

test('화살표와 겹친 글자는 길을 따라 앞뒤로 떨어진다', () => {
  const data = scene(8, [['일방통행', 0, 0]], [[0, 2]]), [word] = roadWords(data);
  assert.equal(word.x, 0);
  assert.ok(!touches(word, data.mobility.roads[0].markings[1].points));
  assert.ok(Math.abs(word.z) > 1 && Math.abs(word.z) < 6, `${word.z}m`);
});

test('겹쳐 적힌 글자는 순서를 지키며 떨어지고, 두 번 적힌 같은 글자는 하나만 남는다', () => {
  const words = roadWords(scene(8, [['어린이', 0, 0], ['보호구역', 0, 1.2], ['30', 0, 2.4], ['30', .3, 2.6]]));
  assert.deepEqual(words.toSorted((a, b) => a.z - b.z).map(({ text }) => text), ['어린이', '보호구역', '30']);
  for (const a of words) for (const b of words) if (a !== b) assert.ok(!touches(a, square(b)), a.text + ' ' + b.text);
});

test('앞뒤로 빽빽한 세 줄은 가운데 글자의 길이를 줄여 모두 남긴다', () => {
  const words = roadWords(scene(8, [['어린이', 0, -2.8], ['30', 0, 2.7], ['보호구역', 0, 0]]));
  assert.deepEqual(words.toSorted((a, b) => a.z - b.z).map(({ text }) => text), ['어린이', '보호구역', '30']);
  assert.ok(words.find(({ text }) => text === '보호구역').along < 2.6);
});

test('사이에 들어갈 자리가 없으면 앞뒤 글자를 밀어내고 셋을 모두 남긴다', () => {
  const words = roadWords(scene(6, [['30', 0, 2], ['어린이', 0, -2], ['보호구역', 0, 0]]));
  assert.deepEqual(words.toSorted((a, b) => a.z - b.z).map(({ text }) => text), ['어린이', '보호구역', '30']);
  for (const a of words) for (const b of words) if (a !== b) assert.ok(!touches(a, square(b)), a.text + ' ' + b.text);
});

test('보도에 걸친 글자는 차도 안으로 들어오고, 좁은 길에서는 줄어든다. 읽을 폭이 없으면 뺀다', () => {
  const [moved] = roadWords(scene(10, [['일방통행', 1.8, 0]], [], [box(2.6, -60, 5, 60)]));
  assert.ok(moved.x + half(moved) <= 2.6 && moved.step === .75, `${moved.x}`);
  const [small] = roadWords(scene(2.6, [['일방통행', 0, 0]]));
  assert.ok(small.step < .75 && small.step >= .5 && half(small) <= 1.3 && small.along < 2.6);
  assert.deepEqual(roadWords(scene(1.8, [['일방통행', 0, 0]], [[0, 2]])), []);
});

test('건대입구 조각의 글자는 화살표나 다른 글자와 겹치지 않고, 거의 모두 남는다', () => {
  const read = url => JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(url.href + '.gz')))), base = new URL('../public/cities/seoul/tiles/', import.meta.url), index = read(new URL('index.json', base)), id = '-5_2';
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, base))])));
  const marks = data.mobility.roads.flatMap(road => road.markings ?? []), arrows = marks.filter(({ type }) => type === 'fill'), written = marks.filter(({ type }) => type === 'text'), words = roadWords(data);
  assert.ok(words.length > written.length * .95, `${written.length}개 가운데 ${words.length}개`);
  for (const word of words) {
    for (const { points } of arrows) assert.ok(!touches(word, points), `${word.text} ${word.x} ${word.z}`);
    for (const other of words) assert.ok(other === word || !touches(word, square(other)), `${word.text} ${other.text}`);
  }
});
