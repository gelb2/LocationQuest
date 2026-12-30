// 정본: [카메라와 화면](../../design/BATTLE-CANON.md#카메라와-화면)
// 네 언어의 가장 긴 말풍선: 도구와 음악 재생기를 편 태블릿과 휴대폰에서도 단추, 무전, 로그, 지도, 아래 상태 글을 덮지 않는다.
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { layout, screens, seatTalk, talkBlocks, talkSize, upright } from '../../verification/battle-boxes.mjs';
import { overlap } from '../../verification/style-boxes.mjs';
import { seatBubble } from './battle/argos/talk-bubble.js';
import { layPages, sheetRoom } from './battle/argos/talk.js';
import { argosCopy } from './battle/copy/argos.js';
import { fill, speak } from './shared/copy/index.js';

globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;
const tongues = ['ko', 'en', 'ja', 'de'];
const tablets = [...screens.filter(([, , , device]) => device === 'tablet'), [1112, 834, [0, 0, 20], 'tablet'], ...upright];
const phones = [...screens.filter(([, , , device]) => device === 'phone'), [915, 412, [0, 0, 0], 'phone'], [915, 412, [68, 68, 20], 'phone'], [740, 360, [59, 59, 20], 'phone'], [746, 420, [0, 0, 0], 'phone'], [755, 297, [0, 0, 0], 'phone']];
const sides = ({ left, top, right, bottom }) => ({ x: left, y: top, r: right, b: bottom });
const covers = (a, b) => overlap(a, b).every(length => length > .5);
/** 화면에 그려지는 사각형. 재생기의 칸은 곡 목록이 위로 자랄 자리까지라 목록을 접은 높이만 남긴다. */
const drawn = (name, each) => name === '음악 재생기' ? { ...each, y: each.b - each.high } : each;

/** 게임이 띄우는 모든 장. 한 장으로 띄우는 벌은 게임과 같이 `whole` 로 나눈다. */
function pages(phone) {
  const pack = argosCopy(), found = [], whole = { whole: true };
  const add = (lines, how) => { const laid = layPages(lines, pack.who, how, sheetRoom(phone), phone); for (const page of laid) found.push({ page, total: how?.bare ? 0 : laid.length }); };
  for (const bundle of [pack.places, pack.memories, pack.water]) for (const lines of Object.values(bundle)) add(lines);
  pack.visits.forEach((lines, i) => add(lines.map(line => typeof line === 'string' ? fill(line, { ROUND: '04' }) : line), i ? whole : undefined));
  for (const lines of [pack.lines.start, pack.radio.NEWS_CBC_NORTH_AMERICA.interrupt, ...pack.replies.map(line => [line]), [1, 2, 3, 4].map(() => fill(pack.lines.unlocked, { NO: pack.lines.epilogue }))]) add(lines, whole);
  for (const lines of [pack.empty, pack.early]) add(lines);
  for (const lines of Object.values(pack.echoes)) add(lines, { whole: true, bare: true });
  for (const text of [...Object.values(pack.breach.aims), pack.breach.aim]) found.push({ page: { title: '', line: { text }, large: true }, total: 0 });
  return found;
}
/** 넓게 폈을 때와 단추 사이로 줄였을 때 가장 높은 장 셋씩과, 글자가 가장 많은 장. */
function tallest(view, lang) {
  const all = pages(view.phone), high = most => ({ page, total }) => talkSize(view, page, total, most, lang)[1];
  const top = by => [...all].sort((a, b) => by(b) - by(a)).slice(0, 3);
  return new Set([...top(high(view.talkWide)), ...top(high(300)), ...top(({ page }) => page.line.text.length).slice(0, 1), ...all.slice(-2)]);
}
/** 전차 꼭대기, 로그 높이, 무전 높이를 바꿔 가며 앉힌 자리를 모두 준다. 무전은 네 줄까지라 태블릿에서 94px, 휴대폰에서 75px 이다. 휴대폰은 화면 검사가 나누지 않고 띄우는 긴 무전까지 본다. */
function* seats(view, lang, { logs, radios, xs, ys }) {
  for (const { page, total } of tallest(view, lang)) for (const said of logs) for (const radio of radios) {
    const blocks = talkBlocks(view, said, radio);
    for (const y of ys) for (const x of xs) yield { page, total, blocks, at: [x, y], seat: seatTalk(view, page, total, lang, [x, y], blocks), what: `${view.screen.join('×')} ${lang} ${view.open}: 전차 ${x},${y} 로그 ${said}px 무전 ${radio}px "${page.line.text.slice(0, 16)}"` };
  }
}
const onTablet = { logs: [60, 200, 342], radios: [0, 60, 94, 110], xs: [.4, .5, .6], ys: [.2, .3, .4, .5] };
const onPhone = { logs: [56], radios: [0, 45, 60, 75, 110, 150], xs: [.47, .5, .53], ys: [.2, .3, .4] };
/** 말풍선이 덮은 것의 이름. */
const covered = (view, { seat, blocks }) => [
  ...['ticker', 'log', 'feeds', 'breach', 'fire', 'panel'].filter(name => blocks[name].bottom && covers(seat, sides(blocks[name]))),
  ...view.phone ? [] : Object.keys(view.lines).filter(name => covers(seat, view.lines[name])),
  ...!view.phone && view.boxes['음악 재생기'] && covers(seat, drawn('음악 재생기', view.boxes['음악 재생기'])) ? ['음악 재생기'] : [],
  ...seat.x < 0 || seat.y < 0 || seat.r > view.screen[0] || seat.b > view.screen[1] ? ['화면 끝'] : [],
];

test('말풍선 크기 셈은 화면에서 잰 크기와 같다', async t => {
  t.after(() => speak('ko'));
  // 912×420 에서 도구와 재생기를 편 화면 검사의 말풍선은 그때의 넷째 타격 단추(290~350, 122~182)에 가로 20px, 세로 8px 걸렸다(2026-12-28). 단추가 다섯이 된 뒤에도 잰 자리와 견준다.
  for (const lang of ['en', 'de']) {
    await speak(lang);
    const view = layout([912, 420, [0, 0, 0], 'phone'], lang, 'tools music'), pack = argosCopy();
    const page = [pack.memories, pack.places, pack.water].flatMap(Object.values).flatMap(lines => layPages(lines, pack.who, {}, sheetRoom(true), true)).reduce((most, each) => each.line.text.length > most.line.text.length ? each : most);
    const [wide, high] = talkSize(view, page, 12, view.talkWide, lang), seat = seatBubble({}, 456, 126, wide, high, 912, 420, talkBlocks(view, 56, 110));
    const over = overlap({ x: seat.left, y: seat.top, r: seat.left + wide, b: seat.top + high }, { x: 290, y: 122, r: 350, b: 182 });
    assert.ok(Math.abs(over[0] - 20) <= 1.5 && Math.abs(over[1] - 8) <= 1.5, `${lang}: 셈 ${over}`);
  }
});

test('다섯 타격 단추는 모든 화면에서 44px 이상이고 서로와 다른 단추, 아래 상태 글을 덮지 않는다', () => {
  for (const screen of [...screens, ...tablets, ...phones]) for (const lang of tongues) for (const open of ['tools', 'tools music']) {
    const { boxes, lines, shown, phone, touch } = layout(screen, lang, open), where = `${screen.join('×')} ${lang} ${open}`;
    const keys = Object.entries(boxes).filter(([name]) => name.startsWith('타격'));
    assert.equal(keys.length, 5, where);
    for (const [name, key] of keys) {
      assert.ok(key.r - key.x >= 44 && key.b - key.y >= 44, `${where}: ${name} 이(가) 작다`);
      assert.ok(key.x >= 0 && key.y >= 0 && key.r <= screen[0] && key.b <= screen[1], `${where}: ${name} 이(가) 화면 밖이다`);
      for (const [other, each] of Object.entries(boxes)) if (other !== name) assert.ok(!covers(key, drawn(other, each)), `${where}: ${name} 이(가) ${other} 을(를) 덮는다`);
      if (shown && touch) for (const [line, own] of Object.entries(lines)) assert.ok(!covers(key, own), `${where}: ${name} 이(가) ${line} 글을 덮는다`);
    }
    // 편 재생기도 다른 단추와 작은 지도, 건카메라를 덮지 않고 화면 안에 있다.
    const music = boxes['음악 재생기'];
    assert.equal(Boolean(music), open === 'tools music', where);
    if (music) {
      const own = drawn('음악 재생기', music);
      assert.ok(own.x >= 0 && own.y >= 0 && own.r <= screen[0] && own.b <= screen[1] && own.r - own.x >= 304, `${where}: 재생기가 화면 밖이거나 좁다`);
      for (const [other, each] of Object.entries(boxes)) if (other !== '음악 재생기') assert.ok(!covers(own, each), `${where}: 재생기가 ${other} 을(를) 덮는다`);
    }
    // 좁은 휴대폰의 두 줄은 로그의 폭 안에 있어 무전을 밀지 않는다.
    if (phone && (screen[0] < 880 || screen[1] < 340)) {
      const at = i => boxes['타격 ' + i];
      assert.deepEqual([at(4).x, at(5).x, at(4).y > at(1).b], [at(2).x, at(3).x, true], where);
    }
  }
});

test('태블릿에서 가장 긴 말풍선은 도구와 재생기를 펴도 상태 글, 단추, 무전, 로그, 지도를 덮지 않는다', async t => {
  t.after(() => speak('ko'));
  for (const lang of tongues) {
    await speak(lang);
    for (const screen of tablets) for (const open of ['', 'tools', 'tools music']) {
      const view = layout(screen, lang, open, 28);
      for (const each of seats(view, lang, onTablet)) assert.deepEqual(covered(view, each), [], each.what);
    }
  }
});

test('912×420과 915×412 휴대폰에서 가장 긴 말풍선은 도구와 재생기를 함께 펴도 단추와 재생기를 덮지 않는다', async t => {
  t.after(() => speak('ko'));
  for (const lang of tongues) {
    await speak(lang);
    for (const screen of phones.filter(([width, height]) => width > 900 && height > 400)) for (const open of ['tools', 'tools music']) {
      const view = layout(screen, lang, open);
      for (const each of seats(view, lang, onPhone)) assert.deepEqual(covered(view, each), [], each.what);
    }
  }
});

test('좁거나 낮은 휴대폰에서도 도구와 재생기를 함께 편 말풍선은 단추, 무전, 로그, 지도, 재생기를 덮지 않는다', async t => {
  t.after(() => speak('ko'));
  const small = phones.filter(([width, height]) => width < 880 || height < 340);
  for (const [width, height] of [[667, 375], [755, 297]]) assert.ok(small.some(each => each[0] === width && each[1] === height), `${width}×${height}`);
  for (const lang of tongues) {
    await speak(lang);
    for (const screen of small) {
      const view = layout(screen, lang, 'tools music'), { boxes } = view;
      assert.equal(boxes['음악 재생기'].high, 48, view.screen.join('×'));
      // 게임은 휴대폰의 무전을 네 줄씩 나눠 75px 를 넘기지 않는다.
      for (const each of seats(view, lang, { ...onPhone, radios: [0, 45, 60, 75] })) {
        assert.deepEqual(covered(view, each), [], each.what);
        for (const [name, key] of Object.entries(boxes)) assert.ok(!covers(each.seat, drawn(name, key)), `${each.what}: ${name}`);
      }
    }
  }
});

test('휴대폰의 다른 배치는 그대로다: 도구나 재생기 하나만 펴면 발사 단추에 걸릴 때만 폭을 바꾼다', async t => {
  t.after(() => speak('ko'));
  for (const lang of tongues) {
    await speak(lang);
    for (const screen of phones) for (const open of ['', 'tools', 'music']) {
      const view = layout(screen, lang, open), [width, height] = view.screen;
      for (const { page, total, blocks, at: [x, y], seat, what } of seats(view, lang, onPhone)) {
        const [wide, high] = talkSize(view, page, total, view.talkWide, lang), first = seatBubble({}, x * width, y * height, wide, high, width, height, blocks);
        const before = { x: first.left, y: first.top, r: first.left + wide, b: first.top + high };
        if (!covers(before, sides(blocks.fire))) assert.deepEqual([seat.x, seat.y, seat.r, seat.b], [before.x, before.y, before.r, before.b], what);
      }
    }
  }
});
