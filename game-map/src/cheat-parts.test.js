import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { analyse, capped, findPairs, keys, leastSquares, periodOf, solve, summed, t95, wideOnes } from './cheat/parts/fit.js';
import { battleKind, kindOfMap, kinds, mapKind, overlaps, passOf, switchOf, switches, thirteen, union } from './cheat/parts/kinds.js';
import { dice, laps, mixes, more } from './cheat/parts/plan.js';
import { drawRules } from './shared/draw-rules.js';
import { detailNames } from './world-real/detail-range/names.js';

const source = fileURLToPath(new URL('./', import.meta.url));

test('앞의 여덟 항목은 사용자가 적은 이름과 번호 그대로다', () => {
  // 다음에 고칠 하나를 정하는 도구(verification/frame-parts)와 커밋 훅이 이 이름으로 표를 읽는다.
  assert.deepEqual(thirteen, ['shadow', 'film', 'occlusion', 'gun-camera', 'enemies', 'effects', 'escort', 'hud', 'walls', 'ground', 'water', 'props', 'far']);
  assert.deepEqual(thirteen.map(id => switchOf(id).no), Array.from({ length: 13 }, (_, i) => String(i + 1)));
  assert.deepEqual(['1', '6.flak', 'farPaint'].map(no => switchOf(no).id), ['shadow', 'effects.flak', 'farPaint']);
  assert.deepEqual(thirteen.slice(0, 8).map(id => switchOf(id).name), [
    '그림자 패스 (shadow.js)', '후처리 / 안개·반사 / 화면 다듬기 (film.js)', '건물 가림 점묘·오클루전 (occlusion.js)', '건카메라 보조 렌더 (gun-camera.js)',
    '적 유닛 그리기 + AI/길찾기 (units / roads)', '폭발·불길·먼지·잔해 (flames / dust / batch)', '호위전차 (escort)', 'HUD / DOM 갱신',
  ]);
  assert.deepEqual(overlaps(thirteen), [], '열세 항목은 서로 다른 것을 끈다');
  assert.deepEqual(overlaps(['effects', 'effects.dust']), [['effects', 'effects.dust']]);
});
test('스위치는 있는 종류만 끄고 번호가 겹치지 않는다', () => {
  assert.equal(new Set(switches.map(({ id }) => id)).size, switches.length);
  for (const { id, name, hide = [], acts = [], cheap = [] } of switches) {
    assert.ok(name && hide.length + acts.length + cheap.length, id);
    for (const kind of [...hide, ...cheap]) assert.ok(kinds[kind], id + ' ' + kind);
  }
  // 이름을 가리지 못한 것 말고는 모든 종류를 끌 수 있다.
  const reached = union(switches.map(({ id }) => id)).hide;
  assert.deepEqual(Object.keys(kinds).filter(kind => !reached.has(kind)), ['other']);
  assert.throws(() => union(['없음']), /없는 스위치/);
});
const namesIn = (folder, shape) => readdirSync(join(source, folder), { recursive: true }).filter(file => file.endsWith('.js') && !file.includes('.test.')).flatMap(file => [...readFileSync(join(source, folder, file), 'utf8').matchAll(shape)].map(([, name]) => name));
test('코드에 적힌 물체의 이름은 모두 종류표에 있다', () => {
  // 그리지 않는 묶음, 그림자에만 쓰는 재질, 건물의 고유 이름, 도형으로 원래 메시를 찾는 조각이다.
  // 'Fused '는 적·부서진 적·호위전차·내 전차가 함께 쓰는 이름이라 붙어 있는 유닛으로 가른다(cheat-switches.test.js).
  const known = new Set(['Fused ', 'Battle', 'Unit draws', 'Unit impostors', 'Own shades', 'Battle shadow', 'part shadow', 'Program hold', 'Environment light', 'Cover pieces', 'Cover piece', 'Explore life', '중앙하이츠빌라 A동', 'N서울타워', 'GA타워']);
  const names = [...namesIn('battle', /\.name = '([^']+)'/g), ...namesIn('world-real', /\.name = '([^']+)'/g), ...detailNames];
  assert.ok(names.length > 60, '이름을 읽지 못함 ' + names.length);
  assert.deepEqual([...new Set(names)].filter(name => !known.has(name) && !battleKind(name) && !mapKind(name)), []);
});
test('정밀공습 기체와 불꽃 그림판을 같은 효과로 센다', () => {
  const model = readFileSync(join(source, 'battle/as03-model.js'), 'utf8');
  const parts = [...model.matchAll(/\badd\('([^']+)', new T\./g)].map(([, part]) => 'AS-03 ' + part);
  assert.deepEqual(parts, ['AS-03 body', 'AS-03 body fade', 'AS-03 eye', 'AS-03 flame', 'AS-03 halo']);
  for (const name of ['AS-03', 'AS-03 ', 'AS-03 frame', ...parts, 'Impostor as03 flame']) assert.equal(battleKind(name), 'as03', name);
  assert.deepEqual(switchOf('6.as03').hide, ['as03']);
  assert.ok(union(['effects']).hide.has('as03'));
  assert.equal(battleKind('AS-03 unknown'), undefined);
  assert.equal(battleKind('Impostor as03 unknown'), undefined);
});
test('한 번에 그리는 잔해와 임포스터는 그 모형과 같은 종류다', () => {
  assert.deepEqual(['Wrecks together', 'Wrecks together fade', 'Player shadow', 'Escort shadow far'].map(battleKind), ['wrecks', 'wrecks', 'tank', 'escorts']);
  assert.deepEqual(['Facade civic', 'Impostor bridge'].map(name => kindOfMap({ names: ['', name] })), ['walls', 'bridges']);
  // 'Impostor ' 다음의 첫 낱말은 조건표(shared/draw-rules.js)의 줄이다. 여러 종류를 한 메시로 그리면 끝이 가장 먼 종류를 맨 앞에 적는다.
  const same = {
    enemy: 'enemies', player: 'tank', as03: 'as03', blast: 'shells', deck: 'ruins', roofRoom: 'roofs', gate: 'named', bridge: 'bridges', rail: 'rails', ridge: 'far', sky: 'sky', felledTree: 'trees',
    parkedCar: 'props', parkPiece: 'props', wire: 'props', mark: 'props', movingCar: 'cars', bird: 'cars', jet: 'water', train: 'cars', boat: 'cars', sign: 'ads', airship: 'ads', water: 'water',
  };
  assert.deepEqual(['GyeonganSurveyWater', 'Impostor water'].map(name => battleKind(name) ?? mapKind(name)), ['water', 'water'], '가까운 물과 먼 물은 같은 종류다');
  const names = new Set(['battle', 'world-real', 'ads'].flatMap(folder => namesIn(folder, /'(Impostor [a-z][^']*)'/g)));
  assert.ok(names.size > 20, '이름을 읽지 못함 ' + names.size);
  for (const name of names) {
    const [, rule] = name.split(' ');
    assert.ok(drawRules()[rule], name + ': 조건표에 없는 종류');
    assert.ok(Object.hasOwn(same, rule), name + ': 기대한 종류가 없음');
    assert.equal(battleKind(name) ?? mapKind(name), same[rule], name);
  }
});
test('지도의 메시는 조각의 표시, 이름, 도형 차례로 가른다', () => {
  assert.equal(kindOfMap({ part: 'facade', names: ['무엇'] }), 'walls');
  assert.equal(kindOfMap({ names: ['', 'Road words', '서울'] }), 'words');
  assert.equal(kindOfMap({ names: [''], pooled: true }), 'ground');
  assert.equal(kindOfMap({ names: ['모르는 것'] }), 'other');
});
test('화면 처리의 단계는 이름이 없는 판에서도 읽는 값으로 가른다', () => {
  const made = (name, ...uniforms) => ({ isShaderMaterial: true, name, uniforms: Object.fromEntries(uniforms.map(key => [key, {}])) });
  assert.equal(passOf(made('Film air')), 'air');
  assert.equal(passOf(made('', 'mist', 'steps')), 'air');
  assert.equal(passOf(made('', 'skyTop', 'picture')), 'wet');
  assert.equal(passOf(made('', 'source', 'texel')), 'bloom');
  assert.equal(passOf(made('', 'picture', 'glowAmount', 'airTexel')), 'finish');
  assert.equal(passOf({ isMeshBasicMaterial: true, name: 'Film air' }), undefined);
});

test('묶음은 항목마다 고르게 나오고 두 항목이 늘 함께 꺼지지 않으며 씨앗이 같으면 같다', () => {
  const sets = mixes(thirteen, 7), times = Object.fromEntries(thirteen.map(id => [id, sets.filter(set => set.includes(id)).length])), counts = Object.values(times), met = {};
  assert.deepEqual(sets, mixes(thirteen, 7));
  assert.notDeepEqual(sets, mixes(thirteen, 8));
  assert.deepEqual([sets.filter(set => set.length === 2).length, sets.filter(set => set.length === 3).length, sets.length], [13, 13, 26]);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, JSON.stringify(times));
  for (const set of sets) { assert.equal(new Set(set).size, set.length); for (let i = 0; i < set.length; i++) for (let k = i + 1; k < set.length; k++) { const pair = set[i] + '|' + set[k]; met[pair] = (met[pair] ?? 0) + 1; } }
  assert.ok(Math.max(...Object.values(met)) <= 2, JSON.stringify(met));
});
test('정순과 역순 두 바퀴이고 바퀴마다 처음과 끝이 모두 켠 구간이다', () => {
  const [first, second] = laps(thirteen, 3);
  assert.deepEqual(second.map(({ off }) => off), first.map(({ off }) => off).toReversed());
  for (const lap of [first, second]) {
    assert.deepEqual([lap[0].kind, lap.at(-1).kind], ['base', 'base']);
    assert.deepEqual(lap.filter(({ kind }) => kind === 'one').map(({ off }) => off[0]).toSorted(), thirteen.toSorted());
    assert.ok(lap.every(({ kind, off }) => kind === 'all' || off.length <= 3));
    // 한 구간 2.6초로 셈해 한 바퀴가 3분 안이다.
    assert.ok(lap.length * 2.6 < 180, String(lap.length));
  }
  const adding = laps(['1', '2', '3'], 3, { whole: false, adding: true })[0];
  assert.deepEqual(adding.filter(({ kind }) => kind === 'add').map(({ on, off }) => [on, off.length]).sort(), [['1', 2], ['2', 2], ['3', 2]]);
  assert.equal(adding.filter(({ kind }) => kind === 'all').length, 1, '하나씩 넣기는 모두 끈 값과 견준다');
  assert.deepEqual(more(['1', '2', '3', '4'], 1, 1).filter(({ kind }) => kind === 'base').length, 2);
});

/** 답을 아는 가짜 자료. 한 장 = 바탕 + 켜진 항목의 ms + 함께 켠 짝의 ms + 시간에 따른 밀림 + 흔들림. */
function played({ cost, pair, floor = 6, drift = 0, shake = .15, period = 0, seed = 5, plans = laps(thirteen, 11).flat() }) {
  const random = dice(seed), noise = () => (random() + random() + random() - 1.5) * 2 * shake;
  return plans.map((plan, i) => {
    const at = i * 2.6, on = id => !plan.off.includes(id);
    let ms = floor + drift * at / 60 + noise();
    for (const id of thirteen) if (on(id)) ms += cost[id] ?? 0;
    if (pair && on(pair.of[0]) && on(pair.of[1])) ms += pair.ms;
    const gaps = Array.from({ length: 60 }, () => Math.max(period, ms + noise()));
    return { ...plan, at, ...summed(gaps, gaps.map(gap => gap * .3)), calls: 400 - plan.off.length * 20, triangles: 900000 - plan.off.length * 50000, gaps, capped: period > 0 && capped(gaps, period) };
  });
}
const items = thirteen.map(id => ({ id, name: switchOf(id).name, hidden: 1 }));
const cost = { shadow: 3.2, film: 6.4, occlusion: 1.1, 'gun-camera': .9, enemies: 2.3, effects: 5.1, escort: 1.4, hud: .8, walls: 4.2, ground: 2.8, water: 1.9, props: 1.2 };

test('식은 답을 아는 자료에서 항목마다의 ms 와 밀림을 되찾는다', () => {
  const report = analyse(played({ cost, drift: 1.5 }), items), of = id => report.rows.find(row => row.id === id);
  for (const [id, ms] of Object.entries(cost)) { const { fit } = of(id); assert.ok(Math.abs(fit.ms - ms) < .35 && fit.low < fit.ms && fit.high > fit.ms, `${id} ${JSON.stringify(fit)}`); }
  assert.ok(Math.abs(report.fit.drift.ms - 1.5) < .3, JSON.stringify(report.fit.drift));
  assert.ok(report.fit.r2 > .98 && report.fit.residual < .4, JSON.stringify(report.fit));
  assert.deepEqual(report.rows.slice(0, 3).map(({ id, rank }) => [id, rank]), [['film', 1], ['effects', 2], ['walls', 3]]);
  // 드는 것이 없는 항목은 0ms 가 아니라 값 없음이고 순위가 없다.
  if (of('far').fit.low <= 0 && of('far').fit.high >= 0) assert.deepEqual([of('far').state, of('far').rank], ['값 없음', null]);
  assert.equal(report.bound, '그래픽 칩');
  assert.equal(of('film').laps.length, 2);
  assert.ok(Math.abs(of('film').delta.mean - of('film').fit.ms) < 1.3);
  assert.ok(Math.abs(report.whole.fits - Object.values(cost).reduce((sum, ms) => sum + ms, 0)) < 1.5);
});
test('함께 켰을 때만 더 드는 짝을 찾고, 없는 짝은 만들지 않는다', () => {
  const plans = laps(thirteen, 11).flat(), together = plans.find(({ kind, off }) => kind === 'mix' && off.length === 2).off;
  const spans = played({ cost, pair: { of: together, ms: 3 }, plans });
  assert.deepEqual(findPairs(spans, thirteen)[0], together);
  const [found] = analyse(spans, items).fit.pairs;
  assert.ok(Math.abs(found.ms - 3) < .9, JSON.stringify(found));
  assert.deepEqual(findPairs(played({ cost, shake: .1, plans }), thirteen), []);
});
test('화면 주기에 닿은 구간은 식에서 빼고 수를 적는다', () => {
  const period = 1000 / 60, gentle = { shadow: 4, film: 7, walls: 5 };
  const spans = played({ cost: gentle, floor: 11, period }), report = analyse(spans, items);
  assert.ok(report.fit.capped > 0 && report.fit.used < spans.length);
  const whole = analyse(played({ cost: {}, floor: 8, period }), items);
  assert.equal(whole.bound, '화면 주기');
  assert.ok(whole.rows.every(row => row.rank === null && row.state === '가릴 수 없음'));
});
test('끄지 못한 항목과 이 판에 없는 항목은 0ms 로 적지 않는다', () => {
  const report = analyse(played({ cost }), items.map(item => item.id === 'props' ? { ...item, state: '끄지 못함', hidden: 0 } : item.id === 'far' ? { ...item, state: '이 판에는 없음', hidden: 0 } : item));
  for (const id of ['props', 'far']) { const row = report.rows.find(each => each.id === id); assert.deepEqual([row.rank, row.fit, row.delta, row.absent], [null, null, null, true]); }
  assert.deepEqual(report.rows.slice(-2).map(({ state }) => state), ['끄지 못함', '이 판에는 없음']);
});
test('하나씩 끈 값이 식과 20% 넘게 다르면 표시한다', () => {
  const spans = played({ cost });
  for (const span of spans) if (span.kind === 'one' && span.off[0] === 'escort') span.mean += 1.5;
  const rows = analyse(spans, items).rows;
  assert.equal(rows.find(({ id }) => id === 'escort').apart, true);
  assert.equal(rows.find(({ id }) => id === 'film').apart, false);
});
test('더 잴 항목은 신뢰구간이 넓은 차례다', () => {
  const report = { rows: [{ id: 'a', fit: { low: 0, high: 2 } }, { id: 'b', fit: { low: 1, high: 1.4 } }, { id: 'c', fit: { low: 0, high: 3 } }, { id: 'd', fit: null }] };
  assert.deepEqual(wideOnes(report), ['c', 'a']);
});
test('최소제곱과 t 값', () => {
  const { at, residual, r2 } = leastSquares([[1, 0], [1, 1], [1, 2], [1, 3]], [1, 3, 5, 7]);
  assert.ok(Math.abs(at[0] - 1) < 1e-9 && Math.abs(at[1] - 2) < 1e-9 && residual < 1e-6 && r2 > .999999);
  // 앞 기둥과 똑같은 기둥은 풀지 않고 비운다.
  assert.equal(leastSquares([[1, 0, 0], [1, 1, 1], [1, 2, 2], [1, 3, 3]], [1, 3, 5, 7]).at[2], null);
  for (const [df, value] of [[5, 2.571], [10, 2.228], [30, 2.042], [120, 1.98]]) assert.ok(Math.abs(t95(df) - value) < .01, `${df} ${t95(df)}`);
  assert.deepEqual(solve([], thirteen, 'mean'), { used: 0 });
  assert.deepEqual([periodOf([[16.6, 33.3, 16.7]]), periodOf([[8.3, 8.4, 16.6]])], [1000 / 60, 1000 / 120]);
  assert.equal(keys.length, 5);
});
test('시뮬레이터 회차는 항목 없이 바퀴만 달리고, 항목이나 시점과 함께 주면 받지 않는다', async () => {
  const { partDefaults, partFaults } = await import('./cheat/parts/run.js'), faults = wanted => partFaults({ ...partDefaults, ...wanted }, []);
  assert.deepEqual(faults({ items: [], rounds: 5 }), []);
  assert.match(faults({ items: [] }).join(), /잴 항목이 없습니다/);
  assert.match(faults({ items: ['walls'], rounds: 5 }).join(), /항목과 시점을 주지 않습니다/);
  assert.match(faults({ items: [], rounds: 5, view: '탑뷰' }).join(), /항목과 시점을 주지 않습니다/);
  // 둘씩, 셋씩 끄는 바퀴를 빼면 항목마다 한 번과 모두 끈 한 번, 모두 켠 바퀴만 남는다.
  assert.deepEqual([...new Set(laps(thirteen, 1, { every: 4, pairs: 0, triples: 0 }).flat().map(({ kind }) => kind))].sort(), ['all', 'base', 'one']);
});
