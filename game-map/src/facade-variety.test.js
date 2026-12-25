// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Group } from 'three';
import { assembleBuildingDetails } from './world-real/building-details.js';
import { facadePropSteps, propStride, shapes, tintOf } from './world-real/facade-props.js';
import { GeometryBatch } from './world-real/geometry.js';
import { frontsOf, signSpots } from './world-real/ground-floor.js';
import { wallFrame } from './world-real/street-buildings/exterior-geometry.js';
import { bayOf, exteriorOf, groundPresets, presets, skinOf, windows } from './world-real/factory/exterior.js';
import { drain } from './world-real/steps.js';

const ring = [[0, 0], [12, 0], [12, 9], [0, 9], [0, 0]], box = { ring, holes: [] };
const wallBytes = (seed, apartment) => {
  const batch = new GeometryBatch();
  batch.walls(box, 0, 9.6, { base: 0, height: 3.2, tone: .5, seed, skin: [1, 1, 20, apartment], tint: [1, 2, 3, 4], trim: [5, 6, 7, 8] });
  const bytes = [];
  for (let at = 0; at < batch.skins.length; at += 24) bytes.push([...new Set(Array.from({ length: 6 }, (_, corner) => batch.skins.array[at + corner * 4 + 3]))]);
  return bytes;
};

test('벽마다 다른 번호를 싣고 아파트 표시는 그대로 둔다', () => {
  for (const apartment of [0, 1]) {
    const walls = wallBytes(41, apartment);
    assert.equal(walls.length, 4);
    assert.ok(walls.every(values => values.length === 1), '한 벽의 꼭짓점은 같은 번호를 싣는다');
    assert.ok(walls.every(([value]) => value % 2 === apartment));
    assert.equal(new Set(walls.map(([value]) => value >> 1)).size, 4);
  }
  assert.notDeepEqual(wallBytes(41, 0), wallBytes(42, 0));
});

const home = id => ({ id, source: 'gis_buildings', use: '단독주택', floors: 3, heightM: 9.6, ring, holes: [], settings: { facade: { preset: 'brick-red' } } });
const many = Array.from({ length: 400 }, (_, i) => home('gis_buildings/11140000' + (i * 37 + 100000)));

test('돌 테두리는 벽돌과 회벽 계열에만 두르고, 창틀은 외벽 목록의 색 그대로다', () => {
  const ringed = new Set(['brick', 'long-brick', 'stucco', 'stucco-line']);
  for (const preset of ['brick-red', 'brick-long-white', 'stucco-ivory', 'render-white', 'tile-beige', 'mosaic-white', 'granite-white', 'concrete-bare']) {
    const item = { ...many[0], baseY: 0, settings: { facade: { preset } } }, { finish, trim, frame } = exteriorOf(item);
    const lists = drain(facadePropSteps([item], new Set(), () => false, { ground: () => -1, built: () => undefined, street: () => undefined })), [used, bare] = ringed.has(finish) ? ['frame', 'rim'] : ['rim', 'frame'];
    assert.ok(lists[used].length > 0, `${preset}: ${used}`);
    assert.equal(lists[bare].length, 0, `${preset}: ${bare}`);
    assert.equal(lists[used][propStride - 1], tintOf(new Color(used === 'frame' ? trim : frame)), preset);
  }
});

test('띠창은 칸마다 틀을 두르지 않고, 창턱과 윗틀이 유리의 아래와 위에 붙는다', () => {
  for (const preset of ['office-band', 'stone-dark', 'louver-gray', 'metal-silver']) {
    const item = { ...many[0], baseY: 0, settings: { facade: { preset } } }, { rect } = windows.find(({ id }) => id === exteriorOf(item).window);
    const lists = drain(facadePropSteps([item], new Set(), () => false, { ground: () => -1, built: () => undefined, street: () => undefined }));
    assert.equal(lists.frame.length + lists.rim.length, 0, preset);
    assert.ok(lists.band.length > 0 && lists.fin.length > 0, preset);
    const storey = item.heightM / item.floors, foot = [0, 1, 2].map(row => 3 * storey * (1 - (row * 42 + rect.y + rect.height) / 128));
    for (let at = 0; at < lists.band.length; at += propStride) {
      assert.ok(foot.some(y => Math.abs(y - lists.band[at + 1]) < .01), `${preset} 창턱 ${lists.band[at + 1]}`);
      assert.ok(Math.abs(lists.band[at + 5] - 3 * storey * rect.height / 128) < .01, `${preset} 띠 높이 ${lists.band[at + 5]}`);
    }
  }
});

test('쌍창 건물은 네 가지 창으로 갈리고, 그림 자리와 창틀 자리가 같은 값을 쓴다', () => {
  const kinds = new Map();
  for (const item of many) {
    const { exterior, skin, window } = skinOf(item);
    kinds.set(exterior.window, (kinds.get(exterior.window) ?? 0) + 1);
    assert.equal(windows[window].id, exterior.window);
    assert.equal(skin[2], Math.round(bayOf(item) * 20));
  }
  assert.deepEqual([...kinds.keys()].sort(), ['pair', 'pair-low', 'pair-step', 'pair-wide']);
  assert.ok(Math.max(...kinds.values()) < many.length * .5);
});

test('제작기가 앞벽에 맞춘 건물도 창 종류의 간격을 지키고, 앞벽은 칸 수로 나누어떨어진다', () => {
  const front = 24, shop = (item, facade) => ({ ...item, use: '제2종근린생활시설', ring: [[0, 0], [front, 0], [front, 9], [0, 9], [0, 0]], settings: { facade: { bay: 1, ...facade } } });
  for (const [preset, low, high] of [['office-grid', 1.15, 1.45], ['marble-beige', 1.15, 1.45], ['brick-red', .9, 1.15]]) {
    const bays = many.map(item => bayOf(shop(item, { preset })));
    for (const bay of bays) {
      assert.ok(bay >= low && bay <= high, `${preset} ${bay}`);
      // 0.05 단위로 내므로 칸마다 6 cm까지 어긋난다.
      const columns = Math.round(front / (bay * 2.4));
      assert.ok(Math.abs(front - columns * bay * 2.4) <= columns * .06 + 1e-6, `${preset} 앞벽 끝에 남는 폭`);
    }
  }
  assert.equal(bayOf(shop(many[0], { preset: 'curtain-blue', bay: 1.1 })), 1.1, '유리로 잇는 벽은 제작기의 값');
});

test('윤곽이 없는 건물의 간격, 높은 단지와 광주 건물의 창은 바꾸지 않는다', () => {
  const [item] = many, set = facade => ({ ...item, settings: { facade } });
  assert.equal(bayOf({ ...set({ preset: 'brick-red', bay: 1.1 }), ring: undefined }), 1, '윤곽이 없으면 창 종류의 간격');
  assert.equal(bayOf(set({ preset: 'hanok-plaster' })), .85);
  assert.equal(bayOf(set({ preset: 'curtain-blue' })), 1);
  for (const each of many.slice(0, 40)) {
    assert.equal(exteriorOf({ ...each, settings: { facade: { preset: 'brick-red', window: 'pair' } } }).window, 'pair');
    assert.equal(exteriorOf({ ...each, floors: 15, settings: { facade: { preset: 'apt-white' } } }).window, 'pair');
    assert.ok(!exteriorOf({ ...each, settings: undefined }).window.startsWith('pair-'));
  }
});

test('1층 마감과 발코니를 창 번호 바이트의 윗자리에 싣고, 벽이 없는 1층에는 싣지 않는다', () => {
  const [item] = many, read = value => ({ window: value & 15, ground: value >> 4 & 7, balcony: value >> 7 });
  assert.ok(windows.length <= 16);
  const stone = preset => ({ ...item, settings: { facade: { preset: 'brick-red', levels: [{ from: 1, to: 1, preset }] } } });
  for (const [at, preset] of ['granite-rough', 'granite-white', 'stone-dark', 'metal-dark', 'tile-beige'].entries()) {
    const made = skinOf(stone(preset)), { window, ground, balcony } = read(made.skin[1]);
    assert.deepEqual([window, ground, balcony], [made.window, at + 1, 0]);
    assert.equal(groundPresets[at].wall, presets.find(({ id }) => id === preset).wall);
  }
  assert.equal(read(skinOf({ ...stone('stone-dark'), pilotis: {} }).skin[1]).ground, 0);
  assert.equal(read(skinOf({ ...stone('stone-dark'), floors: 1, heightM: 3.2 }).skin[1]).ground, 0);
  const flat = { ...item, use: '공동주택(아파트)', floors: 15, heightM: 43, settings: { facade: { preset: 'apt-white' }, trims: { balcony: true } } };
  assert.equal(read(skinOf(flat).skin[1]).balcony, 1);
  assert.equal(read(skinOf({ ...flat, use: '업무시설' }).skin[1]).balcony, 0);
  assert.ok(skinOf(flat).skin.every(value => value >= 0 && value <= 255));
});

test('돌림띠는 자료가 정한 건물에만 두 줄로 두른다', () => {
  const draw = trims => {
    const group = new Group();
    assembleBuildingDetails(group, { structures: { buildings: [{ ...many[0], baseY: 0, point: [6, 4.5], settings: { ...many[0].settings, trims } }] } }, new Set(), () => false);
    return group.children[0].geometry.attributes.position.count;
  };
  const added = draw({ cornice: true }) - draw({ cornice: false });
  assert.ok(added > 0 && added <= 4 * 2 * 30, String(added));
});

test('실외기는 가게 간판에 걸리지 않게 옆이나 위로 비켜 달고, 간판이 없는 건물에서는 자리가 그대로다', () => {
  const around = { ground: () => 0, built: () => undefined, street: () => true }, shops = [[1, '건대네일'], [1, '시안사진관'], [2, '하늘미용실'], [3, '바다학원']];
  const units = items => drain(facadePropSteps(items, new Set(), () => false, around)).unit, unit = shapes.unit();
  unit.computeBoundingBox();
  const { min, max } = unit.boundingBox;
  let hung = 0;
  for (const { id } of many) {
    const item = { ...home(id), baseY: 0, use: '제2종근린생활시설', shops }, list = units([item]), signs = signSpots(item, frontsOf(item, around.street, around.built, () => false), around.ground);
    assert.ok(signs.length > 3, '가게 건물에는 간판 자리가 있다');
    for (let at = 0; at < list.length; at += propStride) for (const [index, left, right, low, high] of signs) {
      const [along, out] = wallFrame(ring[index - 1], ring[index]).project(list[at], list[at + 2]);
      if (Math.abs(out) > .03) continue;
      hung++;
      assert.ok(along + max.x <= left + .01 || along + min.x >= right - .01 || list[at + 1] + max.y <= low + .01 || list[at + 1] + min.y >= high - .01, `${id}: 벽 ${index}의 실외기가 간판에 걸린다`);
    }
  }
  assert.ok(hung > 1000, '실외기를 모두 빼서 통과하지 않는다');
  assert.deepEqual(signSpots({ ...home('a'), baseY: 0 }, frontsOf(home('a'), around.street, around.built, () => false), around.ground), [], '주택에는 간판 자리가 없다');
});
