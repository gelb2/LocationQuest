// 정본: [카메라와 화면](../design/BATTLE-CANON.md#카메라와-화면)
// 전투 화면의 단추와 글이 놓이는 사각형을 스타일 파일로 셈한다. 배치 시험이 함께 쓴다.
import { ui as de } from '../game-map/src/shared/copy/de.js';
import { ui as en } from '../game-map/src/shared/copy/en.js';
import { ui as ja } from '../game-map/src/shared/copy/ja.js';
import { box, readRules, styles } from './style-boxes.mjs';

const sheet = name => new URL('../' + name, import.meta.url);
export const files = ['game-mode/style.css', 'game-mode/src/ui/music-player.css', 'game-map/src/mapped/timeline.css', 'game-map/src/battle/battle.css', 'game-map/src/battle/keys.css', 'game-map/src/battle/argos/hud.css'].map(sheet);
export const rules = readRules(files);
export const notices = { ko: '새 문건 갱신 - 열람기록 확인 요망', en: en['새 문건 갱신 - 열람기록 확인 요망'], ja: ja['새 문건 갱신 - 열람기록 확인 요망'], de: de['새 문건 갱신 - 열람기록 확인 요망'] };
const said = { ko: {}, en, ja, de };
/** 글의 너비를 넉넉히 어림한다. 한글·가나·한자는 글자 크기만큼, 나머지는 그 0.62배다. */
const across = (text, size) => [...text].reduce((sum, letter) => sum + (/[ᄀ-ᇿ぀-ヿ㄰-㆏㐀-鿿가-힯]/.test(letter) ? 1 : .62), 0) * size;

/** 한 화면의 배치. `open` 은 편 것(`tools`·`clock`·`music`·`paused`)이고 `road` 는 목적지 줄의 폭(em)이다. */
export function layout([width, height, [left, right, bottom], device], lang, open = '', road = 22) {
  const touch = device !== 'desktop', has = name => open === name, on = (name, held) => held ? { [name]: '' } : {};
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
    const dock = place(box('.music-space', { 'data-open': '' }, stage));
    boxes['음악 재생기'] = { ...dock, r: Math.min(dock.r, dock.x + 304) };
  }
  const watch = box('#timeline', { 'data-battle': '', ...on('data-open', has('clock')) }, stage);
  if (values(watch).visibility !== 'hidden') boxes['시계'] = place(watch);
  const breach = box('#battle-breach', {}, hud), tool = box('button.breach-tool', {}, breach);
  if (values(breach).display !== 'none') {
    const at = place(breach, { own: [150, 26] }), own = name => length(tool, values(tool)[name]);
    boxes['도구'] = { x: at.x, y: at.y, r: at.x + Math.max(own('min-width'), across(say('도구'), 12) + 20), b: at.y + own('height') };
    if (has('tools')) {
      const each = length(breach, touch ? 'var(--breach-key)' : '44px');
      const from = touch ? at.x + length(breach, 'var(--breach-label)') + 6 : at.x, apart = touch ? length(breach, 'var(--breach-gutter)') : 4;
      const keys = touch ? undefined : place(box('.breach-keys', {}, breach), { room: at, own: [184, 4 * each + 3 * apart] });
      for (let i = 0; i < 4; i++) boxes['타격 ' + (i + 1)] = touch ? { x: from + i * (each + apart), y: at.y, r: from + i * (each + apart) + each, b: at.y + each }
        : { x: keys.x, y: keys.y + i * (each + apart), r: keys.r, b: keys.y + i * (each + apart) + each };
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
  const cellOf = (direction, words, more = {}) => { const each = box('button.command-cell', { 'data-direction': direction, ...more }, menu); return [each, place(each, { own: [across(words, letter) + 28 + parseFloat(values(each).padding.split(' ')[1]) * 2, line12] })]; };
  const [cell, records] = cellOf('left', say('열람 기록'), { 'data-records': '' });
  const around = { '자동 칸': cellOf('up', say('자동'))[1], '직접 칸': cellOf('down', say('직접'))[1], '소리': place(box('button.command-sound', {}, menu), { own: [across(say('소리'), letter) + 20, 44] }) };
  const foot = place(box('.command-foot', {}, menu), { own: [0, 0] }).y;
  const reach = touch && { zone: place(stick), above: +values(stick)['z-index'] > +values(status)['z-index'] };
  return { css, boxes, status, route, seat, lines, foot, talkWide, reach, notice, writing, grip, shown, halt, cell, records, around, line12, side, touch, haltDot: dot(halt, boxes['멈춤']), cellDot: dot(cell, records) };
}

// [너비, 높이, [왼쪽, 오른쪽, 아래 안전 영역], 기기]. 912×420 은 1440×663 과 비율이 같은 휴대폰이다.
export const screens = [
  [912, 420, [68, 68, 20], 'phone'], [912, 420, [0, 0, 0], 'phone'], [844, 390, [59, 59, 20], 'phone'], [740, 360, [0, 0, 0], 'phone'], [667, 375, [0, 0, 0], 'phone'], [912, 310, [68, 68, 20], 'phone'],
  [1440, 663, [0, 0, 0], 'tablet'], [1138, 712, [0, 0, 0], 'tablet'], [1024, 768, [0, 0, 20], 'tablet'], [1080, 810, [0, 0, 0], 'tablet'], [1133, 744, [0, 0, 20], 'tablet'], [1180, 820, [0, 0, 20], 'tablet'], [1366, 1024, [0, 0, 20], 'tablet'],
  [1024, 640, [0, 0, 0], 'desktop'], [1280, 720, [0, 0, 0], 'desktop'], [1440, 900, [0, 0, 0], 'desktop'], [1920, 1080, [0, 0, 0], 'desktop'],
];
