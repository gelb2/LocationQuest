// 정본: [프레임 최적화의 차례](../../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례)
import assert from 'node:assert/strict';
import test from 'node:test';
import { choose, done, faults } from './next.mjs';
import { common, drawing, orders, owners, parts } from './parts.mjs';
import { judge } from './rule.mjs';

const film = 'game-map/src/world-real/film.js', shadow = 'game-map/src/battle/shadow.js', now = { id: 'film', name: '후처리', ms: 6 };
const said = (rule, text = '번짐을 고친다') => text + '\n\n프레임 규칙: ' + rule + '\n';

test('표가 없으면 최적화 커밋을 막는다', () => {
  assert.match(judge({ message: said('항목 film'), files: [film] }), /표가 없습니다/);
  assert.match(judge({ message: '그림자 드로우콜을 줄인다', files: [shadow], now }), /줄이 없습니다/);
});
test('표의 1위 하나만 고친다', () => {
  assert.equal(judge({ message: said('항목 film'), files: [film, 'game-map/src/world-real/tile-world.js', 'design/BATTLE-CANON.md'], now }), '');
  assert.match(judge({ message: said('항목 shadow'), files: [shadow], now }), /차례가 아닙니다/);
  assert.match(judge({ message: said('항목 film'), files: [film, shadow], now }), /한 항목만/);
  assert.equal(judge({ message: said('지시 draw-rules, 항목 shadow'), files: [shadow], now }), '');
  assert.match(judge({ message: said('지시 draw-rules, 항목 film'), files: [film], now }), /지시에 든 항목이 아닙니다/);
  assert.match(judge({ message: said('지시 draw-rules, 항목 shadow'), files: [shadow, film], now }), /한 항목만/);
  assert.match(judge({ message: said('지시 draw-rules, 항목 shadow'), files: [shadow] }), /표가 없습니다/);
  assert.match(judge({ message: said('지시 other, 항목 shadow'), files: [shadow], now }), /열린 지시가 없습니다/);
});
test('파일을 정한 지시는 그 파일 하나만 지나가게 한다', () => {
  const src = 'game-map/src/', glint = src + 'world-real/object-reflections.js', first = { id: 'walls', name: '건물 벽과 지붕', ms: 6 };
  assert.deepEqual([orders.glint.items, orders.glint.files], [['film'], [glint]]);
  assert.ok(!orders['draw-rules'].items.includes('film') && !orders['draw-rules'].files, '앞의 지시는 넓히지 않는다');
  // 지시를 닫은 뒤에도 같은 것을 시험하도록 여닫은 사본을 준다.
  const ask = (files, { open = true, rule = '지시 glint, 항목 film', now = first } = {}) => judge({ message: said(rule), files, now, given: { ...orders, glint: { ...orders.glint, open } } });
  assert.equal(ask([glint]), '');
  assert.equal(ask([glint, src + 'object-reflections.test.js', 'design/RENDERING-STRATEGY-CANON.md']), '', '시험과 문서는 그리는 코드가 아니다');
  const shared = src + 'world-real/tile-world.js', loose = src + 'world-real/unlisted-example.js';
  assert.ok(common.test(shared) && drawing(loose) && !owners(loose).length && !common.test(loose));
  for (const other of [src + 'world-real/lamp-glow.js', src + 'world-real/lighting.js', film, shared, loose, shadow]) for (const files of [[other], [glint, other], [other, glint]]) {
    const told = ask(files);
    assert.match(told, /허용한 파일은/, files.join()); assert.ok(told.endsWith('밖의 파일: ' + other), told);
  }
  assert.match(ask([glint], { rule: '지시 glint, 항목 walls' }), /지시에 든 항목이 아닙니다/);
  assert.match(ask([glint], { rule: '지시 draw-rules, 항목 film' }), /지시에 든 항목이 아닙니다/);
  assert.match(ask([glint], { rule: '항목 film' }), /차례가 아닙니다/);
  assert.match(ask([glint], { now: null }), /표가 없습니다/);
  assert.match(ask([glint], { open: false }), /열린 지시가 없습니다/);
  assert.equal(judge({ message: said('지시 glint, 항목 film'), files: [glint], now: first }), orders.glint.open ? '' : '"glint" 라는 열린 지시가 없습니다.');
});
test('속도와 관계없는 고침, 되돌림, 문서, 글, 치트 코드는 지나간다', () => {
  assert.equal(judge({ message: said('속도 변경 아님(물의 색을 고침)'), files: ['game-map/src/world-real/water-shader.js'] }), '');
  assert.equal(judge({ message: said('속도 변경 아님(미사일이 나는 빠르기)', '미사일이 더 빠르게 난다'), files: ['game-map/src/battle/salvo-art.js'] }), '');
  assert.equal(judge({ message: said('되돌림 1a2b3c4d', 'GPU 시간이 늘어 뺀다'), files: [film] }), '');
  assert.equal(judge({ message: '말풍선 차례를 고친다', files: ['game-map/src/shared/copy/ko.js', 'src/app/page.tsx'] }), '');
  assert.equal(judge({ message: '프레임을 나눠 재는 스위치', files: ['game-map/src/cheat/breakdown.js', 'verification/cheat/run.py'] }), '');
});
test('속도를 말하면서 아니라고 적으면 막는다', () => {
  assert.match(judge({ message: said('속도 변경 아님(정리만 했음)', '최적화: 벽 셰이더'), files: [film] }), /속도를 말하면서/);
  assert.match(judge({ message: said('그냥'), files: [film], now }), /가운데 하나/);
});

const row = (id, ms, low = ms - .2) => ({ id, laps: [ms, ms], fit: { ms, low, high: ms + .2 }, delta: { mean: ms, p95: ms, cpu: 0, calls: 1, triangles: 1 } });
const table = (sizes = {}, p95 = 30) => ({ format: 'lq-frame-parts/1', commit: 'a', device: 'b', scene: 'c', seed: 2, picture: [1, 1], heat: [], baseline: { mean: 27, p95 }, fit: { r2: .97 }, rows: parts.map(({ id }) => row(id, sizes[id] ?? .5)) });
test('빠진 줄, 빠진 바퀴, 빠진 칸이 있는 표는 쓰지 않는다', () => {
  assert.deepEqual(faults(table()), []);
  const cut = table(); cut.rows.pop(); cut.rows[0].laps = [1]; delete cut.rows[1].fit; delete cut.rows[2].delta.p95;
  assert.equal(faults(cut).length, 4);
});
test('예산을 가장 많이 넘은 항목을 고르고, 0.3ms 안에서 겨루면 합의 상한을 넘긴 쪽을 많이 쓰는 것을 고른다', () => {
  // 예산은 벽 3.2ms, 후처리 1.9ms, 적과 잔해 2.8ms 다. 값은 벽이 크지만 넘은 ms 는 후처리가 크다.
  assert.equal(choose(table({ walls: 4, film: 3.5 })).id, 'film');
  const d8 = (cpu, gpu) => { const made = table({ walls: 6.1, enemies: 5.65, film: 3.24 }); Object.assign(made.baseline, { cpu, gpu }); made.rows.find(each => each.id === 'walls').delta.cpu = .33; made.rows.find(each => each.id === 'enemies').delta.cpu = 4.96; return choose(made).id; };
  assert.equal(d8(5), 'walls'); assert.equal(d8(14.65), 'enemies'); assert.equal(d8(9, 18), 'walls');
  const group = table({ 'gun-camera': 1.5, occlusion: 1.5, hud: 1.6, walls: 5 });
  assert.equal(choose(group).id, 'hud', '한 줄로 묶인 셋은 합으로 견준다');
});
test('오차를 넘는 것 가운데 가장 많이 넘은 항목을 고르고, 되돌린 항목은 건너뛴다', () => {
  const made = table({ walls: 6, water: 2.9 });
  assert.equal(choose(made).id, 'walls');
  assert.equal(choose(made, ['walls']).id, 'water');
  made.rows.find(each => each.id === 'walls').fit.low = -.1;
  assert.equal(choose(made).id, 'water');
  const on = (device, p95) => done({ ...table({}, p95), device });
  assert.equal(on('아이폰 에어', 16.6), true); assert.equal(on('아이폰 에어', 16.8), false);
  assert.equal(on('맥 Chrome, 아이폰 값 아님', 8), false);
});
test('사용자가 준 파일은 제 항목에 든다', () => {
  for (const [file, id] of [['battle/shadow.js', 'shadow'], ['world-real/film.js', 'film'], ['world-real/occlusion.js', 'occlusion'], ['battle/gun-camera.js', 'gun-camera'], ['battle/units.js', 'enemies'], ['battle/roads.js', 'enemies'], ['battle/flames.js', 'effects'], ['battle/dust.js', 'effects'], ['battle/batch.js', 'effects'], ['battle/escort.js', 'escort'], ['battle/hud.js', 'hud']]) assert.ok(owners('game-map/src/' + file).includes(id), file);
});
