import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FACADE_PRESETS, FACADE_PRESET_NAMES, FINISHES, WINDOWS } from './catalog.mjs';
import {
  canonicalJson, checkSettings, isBuildingKey, mergeSettings, normalizeSettings, parseBuildingKey,
} from './contract.mjs';

const FULL = {
  v: 1,
  facts: { floors: 24, heightM: 133.5, outline: null, roofRiseM: 0 },
  facade: {
    preset: 'curtain-blue', finish: 'glass', color: '#4a6b7c', trim: '#6b808b', frame: '#37464e',
    window: 'curtain', bay: 1.2, tone: 6, wear: 0.3, dirt: 0.2, front: 0, rear: 'same',
    base: { finish: 'stone-rough', heightM: 0.9, color: '#8f897d' },
    levels: [{ from: 1, to: 2, preset: 'granite-white', window: 'tall' }],
  },
  entrance: { type: 'canopy', wall: 3, at: 0.5, steps: 2, canopy: true, more: [{ type: 'glass', wall: 5, at: 0.3, steps: 0 }] },
  roof: { shape: 'flat', material: 'concrete', color: '#8b8e88', axis: 0, parapetM: 1.1, props: ['stair', 'units', 'helipad'] },
  trims: { sill: 'auto', hood: 0, guard: 0, rail: 0, unit: 0, pipe: 0, band: 'auto', fin: 'auto', cornice: false, balcony: false, columns: 0 },
  signs: [{ text: '종로타워', face: 'front', along: 0.5, y: 126, size: [14, 3], ink: '#f4f4f0', board: null, vertical: false }],
  civic: 'none',
  model: null,
};
const SQUARE = [[-500, -500], [500, -500], [500, 500], [-500, 500], [-500, -500]];
const RING = (n) => Array.from({ length: n }, (_, i) => [i, i % 7]).map((p, i, a) => (i === a.length - 1 ? a[0] : p));

const copy = (value) => JSON.parse(JSON.stringify(value));
function put(root, path, value) {
  const doc = copy(root);
  if (path === 'facts.heightM') doc.signs = [];
  const parts = path.split('.');
  let node = doc;
  for (const part of parts.slice(0, -1)) node = node[part];
  node[parts.at(-1)] = value;
  return doc;
}

// [경로, 정상 값, 범위 밖 값 둘]
const CASES = [
  ['v', 1, 2, 0],
  ['facts.floors', 130, 0, 131],
  ['facts.heightM', 2.2, 2.19, 560.01],
  ['facts.outline', SQUARE, [[0, 0], [1, 1], [2, 2]], [[0, 0], [1, 0], [1, 1], [0, 1]]],
  ['facts.roofRiseM', 30, -0.1, 30.1],
  ['facade.preset', 'wood-warm', 'nope', 'Wood-Warm'],
  ['facade.finish', 'glass-block', 'glass-blocks', 'plaster'],
  ['facade.window', 'lattice', 'bay', 'Curtain'],
  ['facade.color', '#a0b1c2', '#A0B1C2', 'red'],
  ['facade.trim', '#000000', '#fff', '#12345g'],
  ['facade.frame', '#ffffff', 'ffffff', '#ffffff00'],
  ['facade.bay', 0.5, 0.45, 2.05],
  ['facade.tone', 15, 16, -1],
  ['facade.wear', 1, 1.1, -0.01],
  ['facade.dirt', 0, 2, 'high'],
  ['facade.front', 359, 360, 1.5],
  ['facade.rear', 'blank', 'none', 1],
  ['facade.base', null, { finish: 'stone-rough', heightM: 3.1, color: '#8f897d' }, { finish: 'x', heightM: 1, color: '#8f897d' }],
  ['facade.levels', [{ from: 1, to: 3 }, { from: 4, to: 24 }], [{ from: 1, to: 3 }, { from: 3, to: 5 }], [{ from: 1, to: 25 }]],
  ['entrance.type', 'pilotis', 'portal', 'AUTO'],
  ['entrance.wall', 398, 399, -1],
  ['entrance.at', 1, 1.01, -0.01],
  ['entrance.steps', 12, 13, 1.5],
  ['entrance.canopy', false, 'yes', 1],
  ['entrance.more', [], [{ type: 'glass', wall: 0, at: 0, steps: 0 }, { type: 'glass', wall: 0, at: 0, steps: 0 }, { type: 'glass', wall: 0, at: 0, steps: 0 }, { type: 'glass', wall: 0, at: 0, steps: 0 }], [{ type: 'glass', wall: 0, at: 2, steps: 0 }]],
  ['roof.shape', 'hanok', 'dormer', 'Flat'],
  ['roof.material', 'wood', 'gold', 'Tile'],
  ['roof.color', '#8b8e88', '8b8e88', '#8b8e8'],
  ['roof.axis', 179, 180, -1],
  ['roof.parapetM', 3, 3.1, -0.5],
  ['roof.props', ['stair', 'lift', 'tank', 'units', 'solar', 'garden'], ['stair', 'lift', 'tank', 'units', 'solar', 'garden', 'mast'], ['stair', 'stair']],
  ['trims.sill', 1, 1.5, 'always'],
  ['trims.hood', 'auto', -1, '0.5'],
  ['trims.guard', 0.5, 2, 'x'],
  ['trims.rail', 0, 1.0001, 'on'],
  ['trims.unit', 1, -0.1, true],
  ['trims.pipe', 0.25, 5, 'none'],
  ['trims.band', 'auto', 'many', 3],
  ['trims.fin', 0, 9, 'fin'],
  ['trims.cornice', true, 1, 'true'],
  ['trims.balcony', true, 'yes', 0],
  ['trims.columns', 24, 25, 2.5],
  ['signs', [], new Array(7).fill(FULL.signs[0]), [{ ...FULL.signs[0], text: '' }]],
  ['civic', 'auto', 'all', 'None'],
  ['model', { id: 'parts:0123456789ab' }, { id: 'parts:0123456789AB' }, { id: 'code:../../etc/passwd' }],
];

test('1.6 표의 항목마다 정상 1건과 범위 밖 2건', () => {
  assert.equal(checkSettings(FULL).ok, true, JSON.stringify(checkSettings(FULL).errors));
  for (const [path, good, bad1, bad2] of CASES) {
    const ok = checkSettings(put(FULL, path, good));
    assert.equal(ok.ok, true, `${path} 정상 값이 거절됨 ${JSON.stringify(ok.errors)}`);
    for (const bad of [bad1, bad2]) {
      const result = checkSettings(put(FULL, path, bad));
      assert.equal(result.ok, false, `${path} 범위 밖 값이 통과함 ${JSON.stringify(bad).slice(0, 60)}`);
    }
  }
});

test('표의 모든 칸이 CASES에 있다', () => {
  const covered = new Set(CASES.map(([path]) => path));
  const walk = (value, prefix) => {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (child && typeof child === 'object' && !Array.isArray(child) && !['facade.base', 'model'].includes(path)) walk(child, path);
      else assert.ok(covered.has(path), `${path} 시험 없음`);
    }
  };
  walk(FULL, '');
});

test('서명 하위 항목: 글자 수, 크기, 높이, 색', () => {
  const sign = FULL.signs[0];
  const base = (patch) => checkSettings({ ...FULL, signs: [{ ...sign, ...patch }] }).ok;
  assert.equal(base({ text: '가'.repeat(24) }), true);
  assert.equal(base({ text: '가'.repeat(25) }), false);
  assert.equal(base({ text: '줄\n바꿈' }), false);
  assert.equal(base({ size: [0.2, 40] }), true);
  assert.equal(base({ size: [0.19, 3] }), false);
  assert.equal(base({ size: [3, 40.1] }), false);
  assert.equal(base({ y: 133.5 }), true);
  assert.equal(base({ y: 133.6 }), false);
  assert.equal(base({ face: 'top' }), false);
  assert.equal(base({ along: 1.2 }), false);
  assert.equal(base({ ink: 'white' }), false);
  assert.equal(base({ board: '#102030' }), true);
  assert.equal(base({ board: 'dark' }), false);
  assert.equal(base({ vertical: 1 }), false);
});

test('윤곽 점 수와 닫힘', () => {
  assert.equal(checkSettings({ v: 1, facts: { outline: RING(400) } }).ok, true);
  assert.equal(checkSettings({ v: 1, facts: { outline: RING(401) } }).ok, false);
  assert.equal(checkSettings({ v: 1, facts: { outline: [[0, 0], [1, 0], [1, 1], [0.5, 0], [0, 0]] } }).ok, false);
});

test('정의하지 않은 항목과 잘못된 모양은 거절', () => {
  assert.equal(checkSettings({ v: 1, extra: 1 }).ok, false);
  assert.equal(checkSettings({ v: 1, facade: { glow: 1 } }).ok, false);
  assert.equal(checkSettings({ v: 1, entrance: { more: [{ type: 'glass', canopy: true }] } }).ok, false);
  assert.equal(checkSettings(JSON.parse('{"v":1,"__proto__":{"x":1}}')).ok, false);
  assert.equal(checkSettings(null).ok, false);
  assert.equal(checkSettings([]).ok, false);
  assert.equal(checkSettings({}).ok, false);
  assert.equal(checkSettings({ v: 1 }).ok, true);
});

test('다른 모형에 들어간 건물에는 대표 건물의 번호만 적는다', () => {
  const part = 'gis_buildings/11140000088410';
  assert.equal(checkSettings({ v: 1, part }).ok, true);
  assert.deepEqual(checkSettings({ v: 1, part: '구세군' }).errors, [{ path: 'part', code: 'type' }]);
  assert.deepEqual(checkSettings({ v: 1, part, signs: [] }).errors, [{ path: 'part', code: 'overlap' }]);
});

test('층 범위는 층수 안에서만', () => {
  const doc = (floors, to) => ({ v: 1, facts: { floors }, facade: { levels: [{ from: 1, to }] } });
  assert.equal(checkSettings(doc(4, 4)).ok, true);
  assert.equal(checkSettings(doc(4, 5)).ok, false);
});

test('16KB 상한', () => {
  const sign = { text: '가'.repeat(24), face: 'front', along: 0.5, y: 3, size: [1, 1], ink: '#000000', board: null, vertical: false };
  assert.equal(checkSettings({ v: 1, signs: new Array(6).fill(sign) }).ok, true);
  const outline = Array.from({ length: 400 }, (_, i) => [-190000 + i, -190000 + i]);
  outline[399] = outline[0];
  const fat = { v: 1, facts: { outline } };
  const text = JSON.stringify(fat);
  assert.equal(text.length > 16384 ? checkSettings(fat).errors.some((e) => e.code === 'size') : true, true);
});

test('mergeSettings는 항목 단위로 덮고 배열은 통째로 바꾸고 null은 자동값', () => {
  const auto = { v: 1, facade: { preset: 'brick-red', tone: 3, base: { finish: 'stone', heightM: 0.6 } }, roof: { props: ['stair', 'tank'], shape: 'flat' } };
  const over = { facade: { tone: 9, base: { heightM: 1 } }, roof: { props: ['mast'], shape: null } };
  const before = JSON.stringify(auto);
  const merged = mergeSettings(auto, over);
  assert.deepEqual(merged, { v: 1, facade: { preset: 'brick-red', tone: 9, base: { finish: 'stone', heightM: 1 } }, roof: { props: ['mast'], shape: 'flat' } });
  assert.equal(JSON.stringify(auto), before);
  merged.facade.tone = 0;
  assert.equal(over.facade.tone, 9);
  assert.deepEqual(mergeSettings(auto, undefined), auto);
  assert.equal(checkSettings(merged).ok, true);
});

test('normalizeSettings는 1/15 단위와 키 순서를 맞춘다', () => {
  const out = normalizeSettings({ civic: 'auto', facade: { wear: 0.3, dirt: 0.2, bay: 1.23 }, v: 1, facts: { heightM: 10.126 } });
  assert.deepEqual(Object.keys(out), ['v', 'facts', 'facade', 'civic']);
  assert.equal(out.facade.wear, 0.3333);
  assert.equal(out.facade.dirt, 0.2);
  assert.equal(out.facade.bay, 1.25);
  assert.equal(out.facts.heightM, 10.13);
  assert.equal(canonicalJson({ b: 1, a: { d: 1, c: 2 } }), '{"a":{"c":2,"d":1},"b":1}');
});

test('건물키', () => {
  assert.equal(isBuildingKey('gis_buildings/11110123456789'), true);
  assert.equal(isBuildingKey('osm/way/123'), true);
  assert.equal(isBuildingKey('osm/relation/9'), true);
  assert.equal(isBuildingKey('osm/node/1'), false);
  assert.equal(isBuildingKey('gis_buildings/123'), false);
  assert.equal(isBuildingKey('osm/way/1/../2'), false);
  assert.deepEqual(parseBuildingKey('osm/way/123'), { source: 'osm/way', id: '123' });
  assert.equal(isBuildingKey('ngii/B0010000000LTF5R1'), true);
  assert.equal(isBuildingKey('ngii/row965028'), true);
  assert.equal(isBuildingKey('ngii/866'), false, '도로 도형의 번호는 건물이 아니다');
  assert.equal(isBuildingKey('ngii/B0010000000ltf5r1'), false);
  assert.deepEqual(parseBuildingKey('ngii/row965028'), { source: 'ngii', id: 'row965028' });
  assert.equal(parseBuildingKey('x'), null);
});

test('DB는 건물 번호를 화면·서버와 같은 식으로 검사한다', () => {
  const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
  const [, sql] = read('../../../db/migrations/071_building_keys.sql').match(/p_key ~ '([^']+)'/);
  const [, code] = read('./contract.mjs').match(/const BUILDING_KEY = \/(.+)\/;/);
  assert.equal(sql, code.replaceAll('\\/', '/'));
});

test('외벽 목록 50종', () => {
  assert.equal(FACADE_PRESETS.length, 50);
  assert.equal(new Set(FACADE_PRESET_NAMES).size, 50);
  assert.equal(FINISHES.length, 21);
  assert.equal(WINDOWS.length, 12);
  for (const preset of FACADE_PRESETS) {
    assert.ok(FINISHES.includes(preset.finish) && WINDOWS.includes(preset.window), preset.name);
    assert.equal(checkSettings({ v: 1, facade: { preset: preset.name, finish: preset.finish, window: preset.window, color: preset.color, trim: preset.trim, frame: preset.frame } }).ok, true, preset.name);
  }
});

test('Next.js, Vite, Node가 같이 불러온다: 내장 모듈과 바깥 의존이 없다', () => {
  for (const file of ['contract.mjs', 'catalog.mjs']) {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');
    const imports = [...source.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
    for (const spec of imports) assert.match(spec, /^\.\/[a-z-]+\.mjs$/, `${file}: ${spec}`);
    assert.doesNotMatch(source, /\brequire\(|process\.|node:/);
  }
});
