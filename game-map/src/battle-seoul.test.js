// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
// 서울 전투의 시작 자리와 한강 다리 규칙을 조각 자료로 확인한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { findHan, findStarts, index, sceneOf } from '../tools/battle-starts.mjs';
import { keyOf, river } from './battle/han.js';
import { overRoad } from './battle/over-road.js';
import { leastWidth } from './battle/start.js';
import { isLasting, stripSpans } from './battle/strip-shape.js';
import { areaIndex } from './mapped/area-index.js';
import { edgeDistance } from './mapped/bridge-grade.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { tileFrame } from './mapped/tile-index.js';
import { undersides } from './mapped/viaducts.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const all = read('./battle/starts.json'), regions = read('../geodata/cities/seoul/regions.json');
const starts = Object.fromEntries(regions.map(({ id }) => [id, all[id]]));

test('서울의 구역마다 시작 자리가 있고, 적힌 자리는 자료에서 고른 그 자리다', { timeout: 300_000 }, () => {
  assert.deepEqual(Object.keys(all).filter(id => !Object.hasOwn(starts, id)).sort(), ['chowol', 'gonjiam', 'songjeong', 'taejeon']);
  assert.deepEqual(findStarts(), starts);
});

test('시작 자리는 넓은 길 위이고, 물·건물·다리·고가 아래가 아니다', () => {
  for (const [region, { at: [x, z], widthM }] of Object.entries(starts)) {
    const frame = tileFrame(index, region), id = frame.at(x, z), [ox, oz] = frame.middle(id), data = sceneOf(id), here = [x - ox, z - oz];
    assert.ok(widthM >= leastWidth, region);
    for (const item of data.structures.buildings) assert.ok(!containsPoint(item, here) && edgeDistance(item, ...here) > 10, `${region} 건물`);
    for (const item of data.surface.water) assert.ok(!containsPoint(item, here), `${region} 물`);
    for (const deck of data.mobility.bridges) assert.ok(!containsPoint({ ring: deck.ring, holes: [] }, here), `${region} 다리`);
    assert.equal(undersides(data.viaducts)(...here), undefined, `${region} 고가 아래`);
  }
});

test('한강을 건너는 다리는 모두 부서지지 않는 목록에 있다', { timeout: 300_000 }, () => {
  assert.deepEqual(findHan(), read('./battle/han.json'));
  // 한강 물 위에 상판이 있는 칸은 한 칸도 빠지지 않는다.
  let over = 0;
  for (const id of Object.keys(index.tiles)) {
    const data = sceneOf(id), water = data.surface.water.filter(item => item.sourceId === river);
    if (!water.length) continue;
    const wet = areaIndex(water);
    for (const strip of data.viaducts?.strips ?? []) for (const span of stripSpans(strip, [0, 0]).spans) if (wet(span.x, span.z)) { over++; assert.ok(isLasting(strip), `${id} ${strip.id} ${strip.name}`); }
    for (const deck of data.mobility.bridges) if (wet(...deck.point ?? deck.ring[0])) { over++; assert.ok(isLasting(deck), `${id} ${keyOf(deck)} ${deck.name}`); }
  }
  assert.ok(over > 100, `한강 위의 칸 ${over}`);
});

test('다른 다리와 고가는 지금 규칙대로 부서진다', () => {
  const tancheon = sceneOf('-3_6');
  const breakable = [...tancheon.mobility.bridges.filter(({ name }) => name === '탄천1교'), ...tancheon.viaducts.strips.filter(({ name }) => name === '분당수서로')];
  assert.ok(breakable.length >= 2);
  for (const item of breakable) assert.equal(isLasting(item), false, item.name);
});

test('고가는 빈틈없이 칸으로 나뉘고 상판의 높이를 따라간다', () => {
  const strip = sceneOf('-3_6').viaducts.strips.find(({ name }) => name === '분당수서로'), { spans, marks } = stripSpans(strip, [100, 200]);
  assert.ok(spans.length > 1);
  assert.equal(spans[0].low, 0);
  assert.ok(Math.abs(spans.at(-1).high - marks.at(-1)) < 1e-6);
  spans.slice(1).forEach((span, i) => { assert.equal(span.low, spans[i].high); assert.ok(Math.abs(span.rows[0].y - spans[i].rows.at(-1).y) < 1e-6); });
  for (const span of spans) for (const { l, r, y } of span.rows) assert.ok(Math.abs(span.topAt((l[0] + r[0]) / 2, (l[1] + r[1]) / 2) - y) < .01);
});

test('길 위를 덮은 땅속 상가는 전투에서 세우지 않는다', () => {
  const data = sceneOf('-9_7'), names = overRoad(data).map(id => data.structures.buildings.find(item => item.id === id).name);
  assert.ok(names.includes('강남역지하쇼핑센터'));
});
