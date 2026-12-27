// 정본: [카메라와 화면](../../design/BATTLE-CANON.md#카메라와-화면)
// 네 언어의 가장 긴 말풍선: 도구와 음악 재생기를 편 태블릿과 휴대폰에서도 단추, 무전, 로그, 지도, 아래 상태 글을 덮지 않는다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { layout, screens, seatTalk, talkBlocks, talkSize } from '../../verification/battle-boxes.mjs';
import { overlap } from '../../verification/style-boxes.mjs';
import { seatBubble } from './battle/argos/talk-bubble.js';
import { layPages, sheetRoom } from './battle/argos/talk.js';
import { argosCopy } from './battle/copy/argos.js';
import { fill, speak } from './shared/copy/index.js';

globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;
const tongues = ['ko', 'en', 'ja', 'de'];
const tablets = [...screens.filter(([, , , device]) => device === 'tablet'), [1112, 834, [0, 0, 20], 'tablet']];
const phones = [...screens.filter(([, , , device]) => device === 'phone'), [915, 412, [0, 0, 0], 'phone'], [915, 412, [68, 68, 20], 'phone'], [740, 360, [59, 59, 20], 'phone'], [746, 420, [0, 0, 0], 'phone'], [755, 297, [0, 0, 0], 'phone']];
const sides = ({ left, top, right, bottom }) => ({ x: left, y: top, r: right, b: bottom });
const covers = (a, b) => overlap(a, b).every(length => length > .5);

/** 게임이 띄우는 모든 장. 한 장으로 띄우는 벌은 게임과 같이 `whole` 로 나눈다. */
function pages(phone) {
  const pack = argosCopy(), found = [], whole = { whole: true };
  const add = (lines, how) => { const laid = layPages(lines, pack.who, how, sheetRoom(phone), phone); for (const page of laid) found.push({ page, total: how?.bare ? 0 : laid.length }); };
  for (const bundle of [pack.places, pack.memories, pack.water]) for (const lines of Object.values(bundle)) add(lines);
  pack.visits.forEach((lines, i) => add(lines.map(line => typeof line === 'string' ? fill(line, { ROUND: '04' }) : line), i ? whole : undefined));
  for (const lines of [pack.lines.start, pack.radio.NEWS_CBC_NORTH_AMERICA.interrupt, ...pack.replies.map(line => [line]), [1, 2, 3, 4].map(() => fill(pack.lines.unlocked, { NO: pack.lines.epilogue }))]) add(lines, whole);
  for (const lines of [pack.empty, pack.early]) add(lines);
  for (const lines of Object.values(pack.echoes)) add(lines, { whole: true, bare: true });
  found.push({ page: { title: '', line: { text: pack.breach.aim }, large: true }, total: 0 });
  return found;
}
/** 넓게 폈을 때와 단추 사이로 줄였을 때 가장 높은 장 셋씩과, 글자가 가장 많은 장. */
function tallest(view, lang) {
  const all = pages(view.phone), high = most => ({ page, total }) => talkSize(view, page, total, most, lang)[1];
  const top = by => [...all].sort((a, b) => by(b) - by(a)).slice(0, 3);
  return new Set([...top(high(view.talkWide)), ...top(high(300)), ...top(({ page }) => page.line.text.length).slice(0, 1), all.at(-1)]);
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
  ...!view.phone && view.boxes['음악 재생기'] && covers(seat, { ...view.boxes['음악 재생기'], y: view.boxes['음악 재생기'].b - 109 }) ? ['음악 재생기'] : [],
  ...seat.x < 0 || seat.y < 0 || seat.r > view.screen[0] || seat.b > view.screen[1] ? ['화면 끝'] : [],
];

test('말풍선 크기 셈은 화면에서 잰 크기와 같다', async t => {
  t.after(() => speak('ko'));
  // 912×420 에서 도구와 재생기를 편 화면 검사의 말풍선은 넷째 타격 단추(290~350, 122~182)에 가로 20px, 세로 8px 걸렸다(2026-12-28).
  for (const lang of ['en', 'de']) {
    await speak(lang);
    const view = layout([912, 420, [0, 0, 0], 'phone'], lang, 'tools music'), pack = argosCopy();
    const page = [pack.memories, pack.places, pack.water].flatMap(Object.values).flatMap(lines => layPages(lines, pack.who, {}, sheetRoom(true), true)).reduce((most, each) => each.line.text.length > most.line.text.length ? each : most);
    const [wide, high] = talkSize(view, page, 12, view.talkWide, lang), seat = seatBubble({}, 456, 126, wide, high, 912, 420, talkBlocks(view, 56, 110));
    const over = overlap({ x: seat.left, y: seat.top, r: seat.left + wide, b: seat.top + high }, view.boxes['타격 4']);
    assert.ok(Math.abs(over[0] - 20) <= 1.5 && Math.abs(over[1] - 8) <= 1.5, `${lang}: 셈 ${over}`);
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
