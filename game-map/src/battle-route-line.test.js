// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 목적지 줄: 네 언어의 가장 긴 이름도 태블릿의 음악 단추와 접힌 시계 사이에 들고, 다른 글과 단추에 겹치지 않는다. 휴대폰과 데스크톱은 한 줄 그대로다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { layout, screens } from '../../verification/battle-boxes.mjs';
import { box, overlap } from '../../verification/style-boxes.mjs';
import { argosPlans } from './battle/argos-plans.js';
import { seatBubble } from './battle/argos/talk-bubble.js';
import { locationLabel, routeWidth } from './battle/navigation-label.js';
import { placeName, say, speak } from './shared/copy/index.js';

globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;
const read = path => readFileSync(new URL(path, import.meta.url));
const dongs = ['cities/seoul/', ''].map(city => JSON.parse(gunzipSync(read(`../public/${city}navigation/dongs.json.gz`))).names.filter(Boolean));
const stops = argosPlans({ point: () => [0, 0] }).candidates.map(({ name }) => name);
const tongues = ['ko', 'en', 'ja', 'de'];
const tablets = [...screens.filter(([, , , device]) => device === 'tablet'), [1112, 834, [0, 0, 20], 'tablet'], [1024, 600, [0, 0, 0], 'tablet'], [960, 600, [0, 0, 0], 'tablet']];
const at = ([width, height], lang, open = '') => `${width}×${height} ${lang} ${open}`;
const covers = (a, b) => overlap(a, b).every(length => length > .5);
const longest = (names, wide) => names.reduce((best, name) => wide(name) > wide(best) ? name : best);

/** 그 언어에서 가장 넓은 두 줄. 지금 자리는 모든 동, 목적지는 아르고스 장소와 모든 동이고 거리는 두 자리 km 다. */
async function widest(lang) {
  await speak(lang);
  const all = dongs.flat().map(placeName), places = stops.map(placeName), final = say('최종 {NAME}', { NAME: placeName('신림동') }), scan = say('· 스캔 중');
  const here = longest(all, name => routeWidth(name, '', '', '', '')), way = goal => routeWidth('', '', goal, '88.8km', final);
  const stop = longest(places, way), goal = longest([...places, ...all], way), held = longest(places, name => routeWidth(name, scan, '', '', ''));
  return { here, stop, goal, final, held, course: Math.max(routeWidth(here, '', stop, '88.8km', final), routeWidth(held, scan, '', '', '')), any: routeWidth(here, '', goal, '88.8km', final) };
}

test('폭 셈은 시스템 글꼴로 잰 폭보다 좁지 않다', async t => {
  t.after(() => speak('ko'));
  // 16px 에서 화살표와 사이까지 잰 아랫줄의 폭. 같은 방법으로 잰 한 줄(서빙고동 → 을지로3가 7.8km, 최종 신림동)은 화면에서 잰 독일어 424.2px, 영어 410.8px 과 같다.
  const measured = {
    ko: [['강남 테헤란로', 237.2]], ja: [['江南テヘラン路', 247.1], ['ヨンドゥンポ洞8街', 271.4]],
    en: [['Teheran-ro, Gangnam', 361.1], ['Yeongdeungpo-dong 8-ga', 396.6]], de: [['Teheran-ro, Gangnam', 374.5], ['Yeongdeungpo-dong 8-ga', 410]],
  };
  for (const lang of tongues) {
    const { stop, goal, final } = await widest(lang), known = new Map(measured[lang]);
    assert.ok(known.has(stop), `${lang}: 가장 긴 장소가 ${stop} (으)로 바뀌었다`);
    for (const [name, real] of known) {
      const told = routeWidth('', '', name, '88.8km', final) * 16;
      assert.ok(told >= real && told < real * 1.15, `${lang} ${name}: 셈 ${told.toFixed(1)}px, 잰 폭 ${real}px`);
    }
    assert.ok(known.has(goal) || routeWidth('', '', goal, '', '') <= routeWidth('', '', measured[lang].at(-1)[0], '', ''), `${lang}: 가장 긴 동이 ${goal} (으)로 바뀌었다`);
  }
});

test('태블릿의 목적지 줄은 가장 긴 이름도 음악 단추와 접힌 시계에서 8px 넘게 떨어진다', async t => {
  t.after(() => speak('ko'));
  for (const lang of tongues) {
    const { course, any } = await widest(lang);
    // 운영 화면에서 지은 이름은 한국어 스무 자, 다른 언어 마흔 자까지다.
    const own = routeWidth('', '', (lang === 'ko' || lang === 'ja' ? '가' : 'n').repeat(lang === 'ko' ? 20 : 40), '88.8km', say('최종 {NAME}', { NAME: placeName('신림동') }));
    for (const screen of tablets) for (const [name, road, least] of [['코스', course, screen[0] >= 1024 ? 14 : 11], ['모든 동', any, screen[0] >= 1024 ? 13 : 10], ['지은 이름', own, 0]]) {
      const { css, boxes, lines, route } = layout(screen, lang, '', road), { 목적지: line } = lines, where = `${at(screen, lang)} ${name}`;
      assert.ok(line.x - boxes['음악 단추'].r >= 7.9 && boxes['시계'].x - line.r >= 7.9, `${where}: 음악 단추까지 ${line.x - boxes['음악 단추'].r}px, 시계까지 ${boxes['시계'].x - line.r}px`);
      assert.ok(css.size(route) >= least, `${where}: 글자가 ${css.size(route)}px 로 작아진다`);
      assert.equal(line.b - line.y, 40, `${where}: 줄의 높이가 바뀐다`);
    }
  }
});

test('태블릿의 상태 글은 폈을 때의 시계와 음악 재생기, 멈춤 화면의 단추 줄과 겹치지 않는다', async t => {
  t.after(() => speak('ko'));
  for (const lang of tongues) {
    const { any } = await widest(lang);
    for (const screen of tablets) {
      for (const open of ['', ...screen[1] > 600 ? ['tools'] : [], 'clock', 'music']) {
        const { boxes, lines, seat, css, status } = layout(screen, lang, open, any), where = at(screen, lang, open);
        for (const [line, own] of Object.entries(lines)) for (const [name, each] of Object.entries(boxes)) assert.ok(!covers(own, each), `${where}: ${line} 글이 ${name} 와(과) 겹친다`);
        const room = css.length(status, 'var(--battle-status-room)');
        assert.ok(seat.b - seat.y <= room, `${where}: 상태 글이 비워 둔 ${room}px 보다 높다`);
      }
      // 끝내는 단추 두 줄(44px 둘과 사이 4px)은 멈춘 동안 보이는 상태 글 위에서 끝난다.
      const { foot, seat } = layout(screen, lang, 'paused', any);
      assert.ok(foot + 92 <= seat.y, `${at(screen, lang, 'paused')}: 단추 줄이 상태 글에 ${foot + 92 - seat.y}px 들어온다`);
    }
  }
});

test('세 줄짜리 말풍선과 타격 안내는 태블릿의 새 문건·조종 상태·목적지 글에 닿지 않는다', () => {
  const none = { left: 0, right: 0, top: 0, bottom: 0 }, sides = ({ x, y, r, b }) => ({ left: x, top: y, right: r, bottom: b });
  for (const screen of tablets.filter(([, height]) => height > 600)) for (const open of ['', 'tools']) {
    const [width, height] = screen, { css, boxes, status, lines, talkWide } = layout(screen, 'de', open, 28), end = 24 + css.length(status, 'var(--battle-log-width)');
    const breach = { ...sides(boxes[open ? '타격 4' : '도구']), left: 24 }, feeds = sides({ ...boxes['작은 지도'], b: boxes['건카메라'].b });
    const fire = { left: boxes['미사일'].x, right: boxes['주포'].r, top: boxes['표적'].y, bottom: boxes['주포'].b };
    // 전차 꼭대기는 화면 가운데보다 위에 있다.
    for (const said of [100, 200, 300, 402]) for (const radio of [0, 110, 150]) for (const y of [.2, .3, .4, .5]) for (const x of [.4, .5, .6]) for (const tall of [60, 110, 135]) {
      const ticker = radio ? { left: width / 2 - 240, right: width / 2 + 240, top: 24, bottom: radio } : none;
      const seat = seatBubble({}, x * width, y * height, talkWide, tall, width, height, { ticker, log: { left: 24, right: end, top: 24, bottom: said }, feeds, breach, fire, panel: none });
      for (const name of ['목적지', '조종 상태', '새 문건']) assert.ok(!covers({ x: seat.left, y: seat.top, r: seat.left + talkWide, b: seat.top + tall }, lines[name]), `${at(screen, 'de', open)} ${name}: 전차 ${x},${y} 말풍선 ${tall}px, 로그 ${said}px, 무전 ${radio}px`);
    }
  }
});

test('휴대폰과 데스크톱의 목적지 줄은 한 줄이다', () => {
  for (const screen of screens.filter(([, , , device]) => device !== 'tablet')) {
    const { css, route, status, lines } = layout(screen, 'de', '', 28), { values, size } = css, where = at(screen, 'de');
    const { display, gap, 'flex-direction': way, 'min-height': least } = values(route);
    assert.deepEqual([display, gap, way, least, size(route)], ['flex', '.42em', undefined, undefined, 16], where);
    for (const name of ['.battle-spot', '.battle-way']) assert.equal(values(box('span' + name, {}, route)).display, 'contents', where);
    assert.equal(values(status)['min-width'], undefined, where);
    assert.ok(Math.abs(lines['목적지'].b - lines['목적지'].y - 22.4) < .01, where);
  }
  const tablet = layout(tablets[0], 'de'), kind = name => tablet.css.values(box('span' + name, {}, tablet.route)).display;
  assert.deepEqual([kind('.battle-spot'), kind('.battle-way'), tablet.css.values(tablet.route)['flex-direction']], ['flex', 'flex', 'column']);
  const markup = read('./battle/hud.js').toString().replace(/\s+/g, ' ');
  assert.match(markup, /<span class="battle-spot"><span class="battle-current">(?:(?!battle-way).)*<span class="battle-scan"[^>]*><\/span><\/span> <span class="battle-way"><span class="battle-next"(?:(?!<\/span><\/span>).)*battle-range"><\/span><\/span><span class="battle-final" hidden><\/span><\/span>/);
});

test('목적지 줄의 폭은 글이 바뀔 때만 화면에 적는다', t => {
  const before = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { if (before) globalThis.matchMedia = before; else delete globalThis.matchMedia; });
  const parts = new Map(['here', 'prior', 'next', 'goal', 'scan', 'range', 'final'].map(name => [name, { hidden: true, textContent: name === 'scan' ? '· 스캔 중' : '' }]));
  const writes = [], show = locationLabel({ querySelector: selector => parts.get(selector.replace('.battle-', '')), style: { setProperty(name, value) { if (name === '--battle-route-width') writes.push(value); } } });
  const told = (...words) => Math.ceil(10 * routeWidth(...words)) / 10;
  show('서빙고동', '을지로3가', 78, '신림동');
  for (let tenth = 77; tenth > 10; tenth--) show('서빙고동', '을지로3가', tenth, '신림동');
  assert.deepEqual(writes, [told('서빙고동', '', '을지로3가', '7.8km', '최종 신림동')]);
  show('을지로3가', '을지로3가', 0, '신림동', true);
  assert.deepEqual(writes.slice(1), [told('을지로3가', '· 스캔 중', '', '', '')]);
});

test('태블릿에서 위로 자란 상태 글과 길어진 동 이름의 자리를 스타일이 미리 비운다', () => {
  for (const screen of tablets) {
    const { css, status, boxes, seat } = layout(screen, 'ko', '', 12), least = css.length(status, css.values(status)['min-width']);
    assert.ok(seat.r - seat.x >= least && least >= 290, at(screen, 'ko'));
    assert.ok(screen[0] / 2 - least / 2 >= boxes['음악 단추'].r + 7.9 && screen[0] / 2 + least / 2 <= boxes['시계'].x - 7.9, at(screen, 'ko'));
  }
});
