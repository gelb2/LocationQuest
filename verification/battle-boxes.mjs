// 정본: [카메라와 화면](../design/BATTLE-CANON.md#카메라와-화면)
// 전투 화면의 단추와 글이 놓이는 사각형을 스타일 파일로 셈한다. 배치 시험이 함께 쓴다.
import { ui as de } from '../game-map/src/shared/copy/de.js';
import { ui as en } from '../game-map/src/shared/copy/en.js';
import { ui as ja } from '../game-map/src/shared/copy/ja.js';
import { reseat, seatBubble } from '../game-map/src/battle/argos/talk-bubble.js';
import { strikes } from '../game-map/src/battle/breach.js';
import { box, readRules, styles } from './style-boxes.mjs';

const sheet = name => new URL('../' + name, import.meta.url);
export const files = ['game-mode/style.css', 'game-mode/src/ui/music-player.css', 'game-map/src/mapped/timeline.css', 'game-map/src/battle/battle.css', 'game-map/src/battle/keys.css', 'game-map/src/battle/argos/hud.css'].map(sheet);
export const rules = readRules(files);
export const notices = { ko: '새 문건 갱신 - 열람기록 확인 요망', en: en['새 문건 갱신 - 열람기록 확인 요망'], ja: ja['새 문건 갱신 - 열람기록 확인 요망'], de: de['새 문건 갱신 - 열람기록 확인 요망'] };
const said = { ko: {}, en, ja, de };
/** 글의 너비를 넉넉히 어림한다. 한글·가나·한자는 글자 크기만큼, 나머지는 그 0.62배다. */
const across = (text, size) => [...text].reduce((sum, letter) => sum + (/[ᄀ-ᇿ぀-ヿ㄰-㆏㐀-鿿가-힯]/.test(letter) ? 1 : .62), 0) * size;

/** 한 화면의 배치. `open` 은 편 것(`tools`·`clock`·`music`·`paused`)을 띄어 적고 `road` 는 목적지 줄의 폭(em)이다. */
export function layout([width, height, [left, right, bottom], device], lang, open = '', road = 22) {
  const touch = device !== 'desktop', has = name => open.split(' ').includes(name), on = (name, held) => held ? { [name]: '' } : {};
  const body = box('body', { 'data-battle': 'seoul', 'data-device': device, 'data-input': touch ? 'touch' : 'pointer', ...on('data-tools', has('tools')),
    ...on('data-commanding', has('paused')), ...on('data-clock-open', has('clock')), ...has('music') ? { 'data-panels': 'music' } : {} });
  body.style = { '--safe-left': left + 'px', '--safe-right': right + 'px', '--safe-top': '0px', '--safe-bottom': bottom + 'px' };
  const css = styles(rules, [width, height]), { values, length, place, size } = css;
  const hud = box('#battle-hud', { lang, 'data-unread': '', ...on('data-tools', has('tools')), ...on('data-paused', has('paused')), ...on('data-command', has('paused')) }, body);
  const display = box('#battle-display', {}, hud), stage = box('.stage', {}, body), pads = box('#touch-ui', {}, hud);
  // 말풍선이 가장 넓을 때의 폭.
  const talk = box('#argos-talk', {}, hud), talkWide = length(talk, values(talk)['max-width']);
  const boxes = {}, stick = box('#stick-zone', {}, pads);

  // 멈춤 단추. 데스크톱은 키 안내 줄의 마지막이고, 손가락 화면은 이 단추만 보인다.
  const hints = box('#battle-hints', {}, display), halt = box('button#battle-pause', on('data-stopped', has('paused')), hints);
  const say = text => said[lang][text] ?? text, least = length(halt, values(halt)['min-width']), tall = length(halt, values(halt)['min-height']);
  const hint = (key, text) => across(key, 10) + 16 + 5 + across(say(text), 12) + 4;
  const wide = touch ? [least] : [hint('TAB', '명령 열기'), hint('R', '표적 전환'), Math.max(least, across('ESC', 10) + 16 + 5 + across(say('멈춤'), 12))];
  const stacked = values(hints)['flex-direction'] === 'column', gap = length(hints, values(hints).gap), row = touch ? tall : tall - 20;
  const line = place(hints, { own: stacked ? [Math.max(...wide), wide.length * row + (wide.length - 1) * gap] : [wide.reduce((a, b) => a + b) + (wide.length - 1) * gap, row] });
  let x = line.x, y = line.y;
  for (const [i, each] of wide.entries()) {
    const last = i === wide.length - 1, extra = last ? (tall - row) / 2 : 0;
    boxes[last ? '멈춤' : '키 안내 ' + (i + 1)] = { x, y: y - extra, r: x + each, b: y + row + extra };
    if (stacked) y += row + gap; else x += each + gap;
  }

  const feeds = place(box('#battle-feeds', {}, display), { own: [length(body, 'var(--battle-feed)'), 0] }), feed = feeds.r - feeds.x, between = length(body, 'var(--battle-feed-gap, 12px)');
  boxes['작은 지도'] = { ...feeds, b: feeds.y + feed };
  boxes['건카메라'] = { ...feeds, y: feeds.y + feed + between, b: feeds.y + 2 * feed + between };
  if (touch) {
    boxes['조이스틱 원판'] = place(box('#stick-base', {}, stick), { room: place(stick) });
    const pad = box('#fire-pad', {}, pads), room = place(pad);
    for (const [name, key, more] of [['주포', 'main', '.tbtn-main'], ['미사일', 'pod', ''], ['표적', 'target', ''], ['명령', 'command', '.tbtn-command']]) {
      boxes[name] = place(box('button.tbtn' + more, { 'data-touch': key }, pad), { room });
    }
  } else boxes['장전 막대'] = place(box('#battle-ammo', {}, display), { own: [170, 56] });
  if (!has('music')) boxes['음악 단추'] = place(box('button.music-key', {}, stage), { own: [44, 44] });
  else {
    const space = box('.music-space', { 'data-open': '' }, stage), dock = place(space), skin = box('aside.music-player', {}, space), whole = dock.r - dock.x;
    // 두 줄로 편 타격 단추 옆의 재생기는 한 줄이다. 사각형은 위로 자랄 자리까지이고 `high` 는 목록을 접었을 때 그려지는 높이다.
    const single = values(skin)['flex-direction'] === 'row', wide = length(skin, values(skin).width, whole);
    const x = dock.x + (single ? 0 : length(body, 'var(--battle-dock-x, 0%)', whole - wide));
    boxes['음악 재생기'] = { x, y: dock.y, r: x + wide, b: dock.b, high: single ? 48 : player };
  }
  const watch = box('#timeline', { 'data-battle': '', ...on('data-open', has('clock')) }, stage);
  if (values(watch).visibility !== 'hidden') boxes['시계'] = place(watch);
  const breach = box('#battle-breach', {}, hud), tool = box('button.breach-tool', {}, breach);
  if (values(breach).display !== 'none') {
    const at = place(breach, { own: [150, 26] }), own = name => length(tool, values(tool)[name]);
    const toolWide = values(tool).width ? own('width') : Math.max(own('min-width'), across(say('도구'), 12) + 20);
    boxes['도구'] = { x: at.x, y: at.y, r: at.x + toolWide, b: at.y + own('height') };
    if (has('tools')) {
      const each = length(breach, touch ? 'var(--breach-key)' : '44px');
      const from = touch ? at.x + length(breach, 'var(--breach-label)') + 6 : at.x, apart = touch ? length(breach, 'var(--breach-gutter)') : 4;
      const count = strikes.length, columns = touch ? length(breach, 'var(--breach-columns)') : 1;
      const list = box('.breach-keys', {}, breach), top = at.y + length(list, values(list)['margin-top'] ?? '0px');
      const keys = touch ? undefined : place(list, { room: at, own: [184, count * each + (count - 1) * apart] });
      for (let i = 0; i < count; i++) {
        // 좁은 휴대폰의 아랫줄은 조종 원판을 비켜 둘째 칸에서 시작한다(battle.css 의 button:nth-child(4)).
        const down = touch ? Math.floor(i / columns) : i, over = touch ? i % columns + (down ? 1 : 0) : 0;
        const x = touch ? from + over * (each + apart) : keys.x, y = (touch ? top : keys.y) + down * (each + apart);
        boxes['타격 ' + (i + 1)] = { x, y, r: touch ? x + each : keys.r, b: y + each };
      }
    }
  }

  // 아래 상태 글은 아래에서부터 현재 위치, 조종 상태, 새 문건, 회차다. 현재 위치는 태블릿에서만 두 줄이고 `road` 는 그 넓은 줄의 폭(em)이다.
  const status = box('.field-status', {}, display), notice = box('button#battle-unread', {}, status), letters = size(notice), round = box('#battle-round', {}, status);
  const route = box('span#battle-destination', {}, status);
  route.style = { '--battle-route-width': String(road), '--battle-location-chars': String(Math.ceil(road)) };
  const rows = [
    ['목적지', size(route) * road, Math.max(length(route, values(route)['min-height'] ?? '0px'), size(route) * 1.4)],
    ['조종 상태', Math.max(...['자율 기동', '외부 조종 감지'].map(each => across(say(each), size(status)))), size(status) * 1.4],
    ...values(notice).display === 'none' ? [] : [['새 문건', across(notices[lang], letters), letters * 1.4]],
    ['회차', across(say('{N}회차 클리어 · 을지로3가 복귀 중'), size(round)), size(round) * 1.5],
  ];
  const seat = place(status, { own: [Math.max(...rows.map(([, wide]) => wide)), rows.reduce((sum, [, , high]) => sum + high, 0)] }), lines = {};
  let floor = seat.b;
  for (const [name, wide, high] of rows) { lines[name] = { x: (seat.x + seat.r - wide) / 2, y: floor - high, r: (seat.x + seat.r + wide) / 2, b: floor }; floor -= high; }
  const writing = lines['새 문건'] ?? lines['조종 상태'];
  const shown = values(status).visibility !== 'hidden' && values(notice).visibility !== 'hidden';
  const grip = touch ? place(notice, { room: writing, part: 'after' }) : writing;
  // 점의 자리는 단추의 테두리 안쪽에서 재고, 점을 두른 1.5px 까지 점으로 친다.
  const dot = (element, { x, y, r, b }) => {
    if (!values(element, 'after').width) return;
    const edge = parseFloat(values(element).border), at = place(element, { room: { x: x + edge, y: y + edge, r: r - edge, b: b - edge }, part: 'after' });
    return { x: at.x - 1.5, y: at.y - 1.5, r: at.r + 1.5, b: at.b + 1.5 };
  };
  const menu = box('#battle-command', on('data-paused', has('paused')), hud), letter = size(menu), line12 = letter * 1.2, side = length(menu, 'var(--command-x)');
  const button = (direction, text, more) => {
    const element = box('button.command-cell', { 'data-direction': direction, ...more }, menu);
    const padding = parseFloat(values(element).padding.split(' ')[1]) * 2;
    return { element, own: [across(say(text), letter) + 28 + padding, line12] };
  };
  const leftCell = button('left', '열람 기록', { 'data-records': '' }), cell = leftCell.element;
  const sound = box('button.command-sound', {}, menu);
  const soundWidth = Math.max(length(sound, values(sound)['min-width']), across(say('설정'), letter) + 20);
  // 독일어 휴대폰의 멈춤 메뉴는 세 버튼의 실폭 합을 가운데에 둔다. 나머지는 각자 절대 배치다.
  const flexRow = values(cell).position === 'relative';
  const spacing = flexRow ? length(menu, values(menu).gap) : 0;
  const firstX = flexRow ? (width - leftCell.own[0] - soundWidth - button('right', '도시 복구').own[0]) / 2 - spacing : undefined;
  const records = place(cell, { own: leftCell.own, flowX: firstX });
  const vertical = ({ element, own }) => place(element, { own });
  const around = { '자동 칸': vertical(button('up', '자동')), '직접 칸': vertical(button('down', '직접')),
    '설정': place(sound, { own: [soundWidth, 44], flowX: flexRow ? records.r + spacing : undefined }) };
  const foot = place(box('.command-foot', {}, menu), { own: [0, 0] }).y;
  const reach = touch && { zone: place(stick), above: +values(stick)['z-index'] > +values(status)['z-index'] };
  return { screen: [width, height], open, phone: device === 'phone', css, boxes, talk, status, route, seat, lines, foot, talkWide, reach, notice, writing, grip, shown, halt, cell, records, around, line12, side, touch, haltDot: dot(halt, boxes['멈춤']), cellDot: dot(cell, records) };
}

const none = { left: 0, right: 0, top: 0, bottom: 0 };
const sides = ({ x, y, r, b }) => ({ left: x, top: y, right: r, bottom: b });
/** 두 단으로 펼친 재생기의 높이. 위아래 테두리 4px, 제목 줄 44px과 그 밑줄 1px, 조작 줄 60px이다. 손가락 화면의 단추는 44px이다. */
const player = 4 + 45 + 60;

/** 말풍선이 비키는 사각형. `said` 는 왼쪽 로그의 높이, `radio` 는 무전의 높이다. */
export function talkBlocks({ screen: [width], open, phone, touch, css, boxes, status }, said, radio) {
  const own = value => css.length(status, value), left = boxes['멈춤'].x, top = own('var(--battle-top)'), opened = open.split(' '), tools = opened.includes('tools'), log = left + own('var(--battle-log-width)');
  const keys = tools ? strikes.map((_, i) => boxes['타격 ' + (i + 1)]) : [];
  const right = tools ? Math.max(...keys.map(each => each.r)) : left + 80, feeds = sides({ ...boxes['작은 지도'], b: boxes['건카메라'].b }), dock = boxes['음악 재생기'];
  const ticker = phone ? { left: Math.max(width / 2 - 240, Math.max(log, right) + 12), right: width - own('var(--battle-ticker-end)') } : { left: width / 2 - 240, right: width / 2 + 240 };
  const fire = ['주포', '미사일', '표적', '명령'].map(name => boxes[name]);
  const shownTools = phone ? [boxes['음악 단추'], !opened.includes('clock') && boxes['시계']].filter(Boolean) : [];
  const toolsBox = shownTools.length ? { left: Math.min(...shownTools.map(each => each.x)), top: Math.min(...shownTools.map(each => each.y)), right: Math.max(...shownTools.map(each => each.r)), bottom: Math.max(...shownTools.map(each => each.b)) } : { ...none };
  return {
    ticker: radio ? { ...ticker, top, bottom: top + radio } : { ...none }, log: { left, right: log, top, bottom: top + said }, feeds,
    // 도구 단추 44px 밑에 3px 띄워 Breach 글자 14px이 있다.
    breach: { left, top: boxes['도구'].y, right, bottom: Math.max(boxes['도구'].b + 17, ...keys.map(each => each.b)) },
    fire: { left: Math.min(...fire.map(each => each.x)), top: Math.min(...fire.map(each => each.y)), right: Math.max(...fire.map(each => each.r)), bottom: Math.max(...fire.map(each => each.b)) },
    panel: touch && dock ? { ...sides(dock), top: dock.b - dock.high } : { ...none }, tools: toolsBox, phone, narrow: false, low: false,
  };
}

/** 고정폭 글꼴(SF Mono)에서 잰 글자의 폭(em). 한글·가나·한자는 다른 글꼴로 그려진다. */
const mono = text => [...text].reduce((sum, letter) => sum + (/[ᄀ-ᇿ　-ヿ㄰-㆏㐀-鿿가-힯＀-￯]/.test(letter) ? .87 : .62), 0);
/** `room`(em)에 놓을 때의 줄 수. 일본어는 글자 사이에서, 나머지는 낱말 사이에서 바꾸고, 한 줄보다 긴 낱말은 글자에서 끊는다. */
function rowsOf(text, room, lang) {
  let rows = 1, at = 0;
  for (const word of lang === 'ja' ? [...text] : text.split(/(\s+)/)) {
    const wide = mono(word);
    if (/^\s+$/.test(word) || at + wide <= room) { at += wide; continue; }
    if (at) { rows++; at = 0; }
    if (wide <= room) { at = wide; continue; }
    for (const letter of word) { const each = mono(letter); if (at + each > room) { rows++; at = 0; } at += each; }
  }
  return rows;
}
const measures = new WeakMap();
/** 말풍선의 글자 크기, 줄 높이, 여백. 화면마다 한 번만 읽는다. */
function measureOf(view, large) {
  if (!measures.has(view)) measures.set(view, {});
  return measures.get(view)[large ? 'large' : 'plain'] ??= (() => {
    const { css: { values, length, size }, talk } = view, row = box('p.talk-row', {}, large ? { ...talk, attrs: { 'data-large': '' } } : talk), head = box('.talk-title', {}, talk);
    const [above, side, below] = values(talk).padding.split(' ').map(each => length(talk, each));
    const gaps = values(head).gap.split(' ').map(each => length(head, each)), wrap = values(head)['flex-wrap'] === 'wrap';
    return { above, side, below, letters: size(row), high: +(values(row)['line-height'] ?? values(talk)['line-height']), big: size(head), tall: +values(head)['line-height'], wrap, rowGap: gaps[0], colGap: gaps[1] ?? gaps[0], sizes: new Map() };
  })();
}
/** 말풍선 한 장의 [너비, 높이]. `most` 는 그 장에 준 폭이고 `total` 은 장 수다. */
export function talkSize(view, page, total, most, lang) {
  const { title, line: { text, speakers = [] } } = page, { above, side, below, letters, high, big, tall, wrap, rowGap, colGap, sizes } = measureOf(view, page.large);
  if (!sizes.has(page)) sizes.set(page, {});
  return sizes.get(page)[total + ' ' + most] ??= (() => {
    const pips = total ? total * 7 - 3 : 0, marks = total ? colGap + pips : 0, named = title && !speakers.length, lines = text.split('\n').map((said, i) => speakers[i] ? speakers[i] + ' ' + said : said);
    const wide = Math.min(most, Math.ceil(Math.max(named ? mono(title) * big + marks : 0, ...lines.map(each => mono(each) * letters))) + 2 * side), room = wide - 2 * side;
    const rows = lines.reduce((sum, each) => sum + rowsOf(each, room / letters, lang), 0);
    const wrapped = wrap && named && total && mono(title) * big + marks > room;
    const pipRows = wrapped ? Math.ceil(pips / room) : 0;
    const head = named ? rowsOf(title, (wrapped ? room : room - marks) / big, lang) * big * tall + (wrapped ? rowGap + big * .2 + pipRows * (big * .7 + 3) - 3 : 0) + 2 : 0;
    return [wide, Math.ceil(head + rows * letters * high + above + below)];
  })();
}

/** 게임이 하는 대로 말풍선 한 장을 앉힌다. (x, y)는 전차 꼭대기의 화면 비율이다. 폭이 바뀌면 줄을 다시 세어 다시 앉힌다. */
export function seatTalk(view, page, total, lang, [x, y], blocks) {
  const [width, height] = view.screen, seat = {}, own = { ...blocks };
  for (let most = view.talkWide; ;) {
    const [wide, high] = talkSize(view, page, total, most, lang);
    seatBubble(seat, x * width, y * height, wide, high, width, height, own);
    most = reseat(seat, wide, high, own);
    if (!most) return { x: seat.left, y: seat.top, r: seat.left + wide, b: seat.top + high, narrow: own.narrow, low: own.low };
  }
}

/** 세로로 든 태블릿. 화면을 통째로 90도 돌려 가로로 배치하므로(landscape.css) 너비와 높이가 바뀌고 기기의 위아래 안전 영역이 왼쪽과 오른쪽으로 온다. 768×1024, 820×1180, 712×1138 이고 반대로 돌린 것까지 본다. */
export const upright = [[1024, 768], [1180, 820], [1138, 712]].flatMap(([width, height]) => [[width, height, [24, 20, 0], 'tablet'], [width, height, [32, 20, 0], 'tablet'], [width, height, [20, 32, 0], 'tablet']]);

// [너비, 높이, [왼쪽, 오른쪽, 아래 안전 영역], 기기]. 912×420 은 1440×663 과 비율이 같은 휴대폰이다.
export const screens = [
  [912, 420, [68, 68, 20], 'phone'], [912, 420, [0, 0, 0], 'phone'], [844, 390, [59, 59, 20], 'phone'], [740, 360, [0, 0, 0], 'phone'], [667, 375, [0, 0, 0], 'phone'], [912, 310, [68, 68, 20], 'phone'],
  [1440, 663, [0, 0, 0], 'tablet'], [1138, 712, [0, 0, 0], 'tablet'], [1024, 768, [0, 0, 20], 'tablet'], [1080, 810, [0, 0, 0], 'tablet'], [1133, 744, [0, 0, 20], 'tablet'], [1180, 820, [0, 0, 20], 'tablet'], [1366, 1024, [0, 0, 20], 'tablet'],
  [1024, 640, [0, 0, 0], 'desktop'], [1280, 720, [0, 0, 0], 'desktop'], [1440, 900, [0, 0, 0], 'desktop'], [1920, 1080, [0, 0, 0], 'desktop'],
];
