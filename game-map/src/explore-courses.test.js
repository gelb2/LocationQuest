// 정본: [서울 관광코스](../../QUEST-COURSE-CANON.md#서울-관광코스) · [화면](../../design/UI-CANON.md#서울-관광코스-화면)
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { courses, factsOf, factsText, introOf, lineOf, placesOf, samplesOf, stopName, titleOf } from './explore/courses/catalog.js';
import { makeBeat, makeSession } from './explore/courses/session.js';
import { makeVisit } from './explore/courses/visit.js';
import { placeName, say, speak } from './shared/copy/index.js';
import { limits } from '../../src/shared/seoul-tours/contract.mjs';

globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;
const root = fileURLToPath(new URL('../../', import.meta.url)), read = path => readFileSync(root + path, 'utf8');
const sources = JSON.parse(read('game-map/geodata/cities/seoul/courses.json'));
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * Math.cos(a[0] * Math.PI / 180));

test('장소마다 서로 다른 자료의 근거가 둘 있고 좌표는 200m 안에서 맞는다', () => {
  for (const { id, record, left, stops } of sources) {
    assert.ok(stops.length >= 4 && Array.isArray(left), id);
    // 자치구가 순서를 공개하지 않은 코스는 LocationQuest가 정한 순서다(세션 판단). 근거 둘과 200m 조건은 같다.
    assert.ok(['15017321', 'locationquest'].includes(record.dataset) && record.name && record.by && record.route && /^\d{4}-\d\d-\d\d$/.test(record.date), id);
    for (const { name, evidence } of stops) {
      assert.equal(evidence.length, 2, name);
      const [first, second] = evidence;
      assert.notEqual(first.dataset, second.dataset, name);
      assert.ok(first.at && first.record && first.name, name);
      if (second.dataset === record.dataset) assert.match(name, /(길|마을|광장)$/);
      else assert.ok(second.name && (second.record || second.address), name);
      if (second.at) assert.ok(metres(first.at, second.at) <= 200, `${id} ${name} ${metres(first.at, second.at).toFixed()}m`);
    }
  }
});

test('이태원 추모 시설물과 청와대는 코스에 없다', () => {
  for (const { id, title, stops } of sources) assert.doesNotMatch(title + stops.map(({ name }) => name).join(), /이태원|추모 ?공간|청와대/, id);
});

test('화면이 쓰는 목록은 원본의 이름과 순서를 따르고 거리가 길과 맞는다', () => {
  assert.deepEqual(courses.map(({ id, title, stops }) => [id, title, stops.map(({ name }) => name)]), sources.map(({ id, title, stops }) => [id, title, stops.map(({ name }) => name)]));
  assert.equal(new Set(courses.map(({ id }) => id)).size, courses.length);
  for (const { id, stops } of courses) stops.forEach(({ name, at, path, metres: said }, index) => {
    if (!index) return assert.ok(!path && said === undefined, id);
    const line = [stops[index - 1].at, ...path, at], length = line.slice(1).reduce((sum, point, i) => sum + metres(line[i], point), 0);
    assert.ok(Math.abs(length - said) <= 5 + said * .005, `${id} ${name} ${length.toFixed()} ${said}`);
  });
});

test('걷는 속도와 장소마다 더하는 시간은 광주 코스와 같다', () => {
  assert.match(read('src/entities/quest/distance.ts'), /metersPerMinute = 63\b/);
  assert.match(read('src/entities/quest/course-facts.ts'), /minutesPerPlace = 2\b/);
  // 코스 모듈은 길 찾기를 부르지 않는다. 탐색 길안내와 같은 속도인지 값으로 맞춘다.
  assert.match(read('game-map/src/explore/courses/catalog.js'), /metresPerMinute = 63\b/);
  assert.match(read('game-map/src/mapped/walking-route.js'), /metresPerMinute = 63\b/);
  assert.deepEqual(factsOf({ stops: [{}, { metres: 630 }, { metres: 630 }] }), { places: 3, metres: 1260, minutes: 25 });
  assert.equal(factsText({ by: '중구', stops: [{}, { metres: 5550 }, {}, {}, {}, {}, {}, {}] }), '중구 · 8곳 · 5.5km · 1시간 45분');
});

test('표식의 번호는 저장할 수 있는 장소 수까지 있다', () => {
  const css = read('game-map/src/explore/courses/courses.css');
  for (let number = 1; number <= Math.max(limits.stops, ...courses.map(({ stops }) => stops.length)); number++) assert.ok(css.includes(`:nth-child(${number})::after { content:'${number}' }`), String(number));
});

// 운영자가 만든 코스의 칸(`words`, `made`, 비운 `by`)을 모르던 코드에서는 이름이 한국어로만 나오고, 자치구를 비운 줄이 'undefined'로 시작했다.
test('만든 코스는 적은 외국어를 먼저 쓰고, 비운 언어는 한국어나 지도의 번역을 쓴다', async () => {
  const [{ stops }] = courses, stop = { ...stops[1], name: '시험 자리', words: { en: 'Test spot' } };
  const made = { id: 'own-abc123', title: '시험 코스', intro: '시험 소개', words: { en: { title: 'Test walk' } }, by: '', made: true, stops: [stops[0], stop] };
  assert.deepEqual([titleOf(made), introOf(made), stopName(stop), introOf({ intro: '' })], ['시험 코스', '시험 소개', '시험 자리', '']);
  assert.match(factsText(made), /^2곳 · /);
  const [plain, named] = placesOf(made, (...at) => at);
  assert.deepEqual([plain.named, named.title, named.named()], [undefined, '시험 자리', '시험 자리']);
  try {
    await speak('en');
    assert.deepEqual([titleOf(made), introOf(made), stopName(stop), named.named()], ['Test walk', '시험 소개', 'Test spot', 'Test spot']);
    assert.deepEqual([titleOf(courses[0]), stopName(stops[0])], [say(courses[0].title), placeName(stops[0].name)]);
    await speak('ja');
    assert.deepEqual([titleOf(made), stopName(stop)], ['시험 코스', placeName('시험 자리')]);
  } finally { await speak('ko'); }
});

/** 시킨 일을 적기만 하는 지도. */
function stand() {
  const did = [], state = { ready: true, ground: 0 };
  const map = {
    ready: () => state.ready, point: (lat, lon) => [(lon - 127) * 88000, (37.5 - lat) * 111000], height: () => state.ground,
    show(places, middle) { for (const place of places) place.baseY = state.ground; did.push(['show', places.length, middle]); },
    route: points => did.push(['route', points?.length ?? 0]), focus: place => did.push(['focus', place.title, place.baseY]), back: () => did.push(['back']),
  };
  let address, drawn = 0;
  const session = makeSession({ map, write: (id, stop) => { address = id && id + '/' + stop; }, changed: () => { drawn++; } });
  return { session, map, state, take: () => did.splice(0), get address() { return address; }, get drawn() { return drawn; } };
}

test('코스를 고르면 첫 장소와 길을 보이고, 끝내면 되돌린다', () => {
  const it = stand(), [course] = courses, line = lineOf(course, it.map.point), places = placesOf(course, it.map.point);
  assert.equal(it.session.pick(0), false);
  assert.equal(it.session.open('없는 코스'), false);
  assert.equal(it.session.open(course.id), true);
  assert.deepEqual(it.take(), [['show', course.stops.length, places[0].point], ['route', line.length], ['focus', course.stops[0].name, 0]]);
  assert.equal(it.address, course.id + '/1');
  it.session.step(-1);
  assert.deepEqual(it.take(), []);
  it.session.step(1);
  assert.equal(it.session.pick(3), true);
  assert.equal(it.session.pick(99), true);
  assert.deepEqual(it.take().map(([, name]) => name), [course.stops[1].name, course.stops[3].name]);
  assert.deepEqual([it.session.now().stop, it.address], [3, course.id + '/4']);
  it.session.end();
  assert.deepEqual(it.take(), [['route', 0], ['back']]);
  assert.deepEqual([it.session.now(), it.address, it.session.pick(1)], [undefined, undefined, false]);
  it.session.end();
  assert.deepEqual(it.take(), []);
});

test('주소에는 코스, 장소, 자리를 적고 끝내면 셋을 지운다', async () => {
  const source = read('game-map/src/explore/courses/index.js'), body = source.slice(source.indexOf('export function addressWith'), source.indexOf('/**\n * 서울 탐색'));
  const { addressWith } = await import('data:text/javascript,' + encodeURIComponent(body));
  const seen = addressWith('?city=seoul&view=3d&region=jongno&spot=37.5,127&name=a', 'ikseon', 2, [37.57, 126.98]);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(seen)), { city: 'seoul', view: '3d', region: 'jongno', course: 'ikseon', stop: '2', at: '37.57,126.98' });
  assert.equal(addressWith(seen), '?city=seoul&view=3d&region=jongno');
  assert.equal(addressWith('?at=37.5,127'), '?at=37.5,127');
  assert.equal(addressWith(''), '');
});

test('주소의 장소에서 열고, 지도가 바뀐 뒤에는 지도에 손대지 않는다', () => {
  const it = stand(), [, course] = courses;
  it.session.open(course.id, 2);
  assert.deepEqual([it.session.now().stop, it.address], [2, course.id + '/3']);
  it.session.open(course.id, 40);
  assert.equal(it.session.now().stop, 0);
  it.session.open(course.id, NaN);
  assert.equal(it.session.now().stop, 0);
  it.take();
  it.state.ready = false;
  it.session.step(1); it.session.follow(); it.session.drop();
  assert.deepEqual([it.take(), it.session.now(), it.address], [[], undefined, undefined]);
  assert.equal(it.session.open(course.id), false);
});

/** 방문 기록이 있는 화면. 주소는 `코스/장소` 로 줄여 적는다. */
function visited(first = '') {
  const [course] = courses, screen = { on: true, shown: [], entries: [first], at: 0 };
  const it = stand(), session = makeSession({ map: it.map, write: (id, stop) => { screen.entries[screen.at] = id ? id + '/' + stop : ''; }, changed() {} });
  const visit = makeVisit({
    session, allowed: () => screen.on, show: on => screen.shown.push(on), forget: () => { screen.entries[screen.at] = ''; },
    address: () => { const [id, stop] = screen.entries[screen.at].split('/'); return new URLSearchParams(id && { course: id, stop }); },
  });
  return { ...it, course, screen, session, visit, go(to) { screen.at = to; visit.moved(); } };
}

test('뒤로 갔다가 앞으로 오면 주소에 적힌 코스와 장소를 다시 연다', () => {
  const it = visited(), { screen, session, visit, course } = it;
  visit.look();
  session.open(course.id, 1);
  screen.entries.unshift('');
  screen.at = 1;
  it.take();
  it.go(0); screen.on = false; visit.look();
  assert.deepEqual([session.now(), screen.entries], [undefined, ['', course.id + '/2']], '떠난 기록의 주소는 그대로다');
  assert.deepEqual(it.take(), [['route', 0], ['back']]);
  it.go(1); session.end(); visit.look();
  assert.equal(session.now(), undefined, '화면이 준비되기 전에는 열지 않는다');
  screen.on = true; visit.look();
  assert.deepEqual([session.now().stop, screen.entries], [1, ['', course.id + '/2']]);
  session.end(); visit.look(); visit.look();
  assert.deepEqual([session.now(), screen.entries], [undefined, ['', '']], '끝낸 코스는 다시 열리지 않는다');
  assert.deepEqual(screen.shown, [true, false, true]);
});

test('같은 화면에서 주소만 바뀌어도 새 주소의 코스로 바꾸고, 없는 코스는 주소에서 지운다', () => {
  const it = visited(courses[0].id + '/1'), { screen, session, visit } = it;
  screen.entries.push(courses[1].id + '/3', '없는 코스/1');
  visit.look();
  assert.equal(session.now().course, courses[0]);
  it.go(1); visit.look();
  assert.deepEqual([session.now().course, session.now().stop, screen.entries[0]], [courses[1], 2, courses[0].id + '/1']);
  it.go(2); visit.look();
  assert.deepEqual([session.now(), screen.entries[2]], [undefined, '']);
});

test('모드를 바꾸는 동안 켜지 못한 단추는 끝난 뒤에 켠다', () => {
  const { screen, visit } = visited();
  screen.on = false; visit.look();
  screen.on = true; visit.look(); visit.look();
  assert.deepEqual(screen.shown, [true]);
});

test('2D와 3D 사이를 오갈 때 코스와 고른 표식을 이어서 연다', () => {
  const it = visited(), { screen, session, visit, course } = it;
  visit.look();
  session.open(course.id, 1);
  for (const view of ['2d', '3d']) {
    it.take();
    visit.moved();
    screen.on = false;
    visit.look();
    assert.deepEqual([session.now(), screen.entries[0]], [undefined, course.id + '/2'], view);
    assert.deepEqual(it.take(), [['route', 0], ['back']], view);
    screen.on = true;
    visit.look();
    assert.equal(session.now().stop, 1, view);
    assert.ok(it.take().some(([action, name]) => action === 'focus' && name === course.stops[1].name), view);
  }
});

test('1초 타이머는 코스를 보는 동안에만 하나 돈다', () => {
  const alive = new Map();
  let made = 0;
  const beat = makeBeat(() => {}, { start: (_, ms) => { alive.set(++made, ms); return made; }, stop: id => alive.delete(id) });
  beat(false);
  assert.equal(alive.size, 0);
  beat(true); beat(true);
  assert.deepEqual([...alive.values()], [1000]);
  beat(false); beat(false);
  assert.equal(alive.size, 0);
  beat(true);
  assert.deepEqual([alive.size, made], [1, 2]);
});

test('길은 높이가 바뀐 때만 다시 그리고, 사람이 움직인 카메라는 두고 표식만 고친다', () => {
  const it = stand(), [course] = courses;
  it.session.open(course.id);
  it.take();
  for (let second = 0; second < 60; second++) it.session.follow();
  assert.deepEqual(it.take(), []);
  it.state.ground = 40;
  it.session.follow(); it.session.follow();
  assert.deepEqual(it.take().map(([what]) => what), ['route', 'focus']);
  it.session.hold();
  it.state.ground = 80;
  it.session.follow();
  assert.deepEqual(it.take().map(([what]) => what), ['route']);
  it.session.step(1);
  assert.deepEqual(it.take(), [['focus', course.stops[1].name, 80]]);
  const line = lineOf(course, it.map.point), dots = samplesOf(line);
  assert.deepEqual(dots.at(-1), line.at(-1));
  for (let i = 1; i < dots.length; i++) assert.ok(Math.hypot(dots[i][0] - dots[i - 1][0], dots[i][1] - dots[i - 1][1]) <= 30.001);
});

const scripts = folder => readdirSync(root + folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile() && /\.m?js$/.test(entry.name) && !entry.name.includes('.test.')).map(entry => relative(root, entry.parentPath + '/' + entry.name));
const calls = file => [...read(file).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"]+)\1/g)].map(([, , to]) => to.startsWith('.') ? relative(root, resolve(root, dirname(file), to)) : to);

test('코스 모듈은 자기 폴더만 부르고, 바깥은 index.js 하나만 부른다', () => {
  const home = 'game-map/src/explore/courses/', own = scripts(home), tools = scripts('game-map/tools/courses');
  assert.ok(tools.length >= 3);
  for (const file of tools) for (const to of calls(file)) assert.doesNotMatch(to, /battle|game-mode/, `${file} 가 ${to} 를 부릅니다.`);
  assert.ok(own.length >= 4);
  for (const file of own) for (const to of calls(file)) assert.ok(to.startsWith(home) || to === 'src/shared/seoul-tours/published.mjs' || to === 'game-map/src/shared/copy/index.js', `${file} 가 ${to} 를 부릅니다.`);
  const outside = [...scripts('game-map/src'), ...scripts('game-mode/src')].filter(file => !file.startsWith(home));
  assert.ok(outside.some(file => file.startsWith('game-map/src/battle/')));
  for (const file of outside) for (const to of calls(file).filter(to => to.startsWith(home))) {
    assert.equal(to, home + 'index.js', file);
    assert.equal(file, 'game-map/src/explore/index.js');
  }
});

test('코스 자료는 코드와 함께 로딩에서 받고, 단추를 누른 뒤 부르는 파일이 없다', () => {
  const home = 'game-map/src/explore/courses/';
  for (const file of scripts(home)) assert.doesNotMatch(read(file).replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, ''), /\bfetch\s*\(|\bimport\s*\(|XMLHttpRequest|EventSource|new Image|new Worker|new URL\(|\.src\s*=|\.href\s*=|modulepreload/, file);
  assert.match(read(home + 'catalog.js'), /^import list from '\.\/courses\.json' with \{ type: 'json' \};$/m);
  assert.doesNotMatch(read(home + 'courses.css'), /url\(|@import/);
});
