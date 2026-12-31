// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 전투 화면에 놓인 게임 단추와 치트 단추의 사각형을 셈한다. 자리는 게임의 CSS 를 그대로 읽는다. 글자 길이에 따라 달라지는 폭만 가장 긴 언어보다 넉넉히 잡는다.
import { readFileSync } from 'node:fs';
import { node, openValues, rulesOf } from './css-values.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const game = ['game-mode/style.css', 'game-map/src/mapped/timeline.css', 'game-mode/src/ui/music-player.css', 'game-map/src/battle/battle.css'].map(read).join('\n');
export const cheatStyle = read('game-map/src/cheat/panel.css');
/** 글자가 든 자리의 폭과 높이. */
const hints = 680, tool = 170, span = 460, cell = { width: 170, height: 60 }, foot = { width: 430, height: 100 }, playerHeight = 160;
/** 타격 단추의 수. 화면을 여는 breach.js 를 들이지 않고 수만 적고, 시험이 그 목록과 견준다. */
export const strikeCount = 5;

const rect = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
export const crossed = (a, b, gap = 0) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

/** `phone` 은 휴대폰, `touch` 는 손가락 화면이다. `safe` 는 [왼쪽, 오른쪽, 아래] 안전 영역이다. `state` 는 여는 화면이고 함께 편 것은 띄어 적는다: tools, clock, music, list, pause, tools music. `meter` 는 FPS 표시를 켰는지다. 치트빌드는 늘 켜고 돈다. 치우지 않는 단추는 모두 돌려준다. */
export function buttonBoxes({ width, height, phone = false, touch = true, safe = [0, 0, 0], state = '', meter = true, style = cheatStyle }) {
  const { box, length, written } = openValues(rulesOf(game + style), { width, height });
  const [left, right, bottom] = safe.map(side => side + 'px'), fingers = phone || touch, has = name => state.split(' ').includes(name);
  const html = node(undefined, 'html', { 'data-landscape': '', values: { '--safe-top': '0px', '--safe-left': left, '--safe-right': right, '--safe-bottom': bottom } });
  const body = node(html, 'body', {
    'data-battle': 'seoul', 'data-device': phone ? 'phone' : touch ? 'tablet' : 'desktop', ...touch && { 'data-input': 'touch' }, ...meter && { 'data-meter': '' }, ...has('tools') && { 'data-tools': '' },
    ...has('clock') && { 'data-clock-open': '' }, ...(has('music') || has('list')) && { 'data-panels': has('list') ? 'music list' : 'music' }, ...has('pause') && { 'data-commanding': '' },
  });
  const stage = node(body, 'div', { classes: ['stage'] }), hud = node(body, 'div', { id: 'battle-hud', ...has('pause') && { 'data-paused': '' }, ...has('tools') && { 'data-tools': '' } }), shown = {};
  const px = name => length(body, name);
  const put = (name, each, place) => { if (written(each, 'display') !== 'none') shown[name] = place; };

  const cheat = node(node(hud, 'div', { id: 'cheat-panel' }), 'button', { classes: ['cheat-open'] });
  put('치트', cheat, box(cheat));
  const now = node(hud, 'div', { id: 'cheat-now' }), low = length(now, 'top'), side = width - length(now, 'right');
  if (meter) shown['시험 줄'] = { left: side - Math.min(span, length(now, 'max-width', width)), top: low, right: side, bottom: low + length(now, 'height') };

  const display = node(hud, 'div', { id: 'battle-display' }), hintRow = node(display, 'div', { id: 'battle-hints' }), pause = node(hintRow, 'button', { id: 'battle-pause' }), row = box(hintRow);
  // 데스크톱의 키 안내는 음악 단추 밑까지 쌓일 수 있다.
  if (fingers) put('멈춤', pause, rect(row.left, row.top, length(pause, 'min-width'), length(pause, 'min-height'))); else put('키 안내와 멈춤', pause, { left: row.left, right: row.left + hints, bottom: row.bottom + 10, top: height - px('--battle-tools-bottom') });
  // 셋은 한 줄로 쌓인다. FPS 표시를 켜면 지도와 건카메라가 표시의 높이와 틈만큼 내려간다.
  const feed = px('--battle-feed'), feeds = node(display, 'div', { id: 'battle-feeds' }), gap = length(feeds, 'gap'), end = width - length(feeds, 'right');
  let top = length(feeds, 'top');
  for (const [name, tall] of [...meter ? [['FPS 수치', length(node(feeds, 'output', { id: 'battle-meter' }), 'height')]] : [], ['작은 지도', feed], ['건카메라', feed]]) { shown[name] = { left: end - feed, top, right: end, bottom: top + tall }; top += tall + gap; }

  const breach = node(hud, 'div', { id: 'battle-breach' }), opener = node(breach, 'button', { classes: ['breach-tool'] }), at = box(breach);
  if (fingers) put('도구', breach, rect(at.left, at.top, length(opener, 'width'), length(opener, 'height') + 17)); else put('도구', breach, { left: at.left, right: at.left + tool, bottom: at.bottom, top: at.bottom - 44 });
  if (has('tools')) {
    const keys = node(breach, 'div', { classes: ['breach-keys'] }), key = length(node(keys, 'button'), 'height'), gap = length(keys, 'gap');
    // 손가락 화면은 `--breach-columns` 칸씩 놓는다. 좁은 휴대폰의 아랫줄은 조종 원판을 비켜 둘째 칸에서 시작한다. 데스크톱은 아래에서 위로 쌓는다.
    const columns = fingers ? length(hud, '--breach-columns') : 1, from = at.left + (fingers ? length(hud, '--breach-label') + length(breach, 'column-gap') : 0);
    const roof = fingers ? at.top : height - px('--battle-bottom') - length(keys, 'bottom') - strikeCount * key - (strikeCount - 1) * gap;
    for (let i = 0; i < strikeCount; i++) {
      const row = Math.floor(i / columns), column = i % columns + (fingers && row ? 1 : 0);
      shown['타격 ' + (i + 1)] = rect(from + column * (key + gap), roof + row * (key + gap), fingers ? key : length(keys, 'width'), key);
    }
  }

  const music = node(stage, 'button', { classes: ['music-key'] }), clock = node(stage, 'section', { id: 'timeline', 'data-battle': '', ...has('clock') && { 'data-open': '' } });
  put('음악', music, box(music));
  if (!(phone && has('list'))) put('시계', clock, box(clock));
  if (has('music') || has('list')) {
    // 플레이어는 이 칸의 아래에서 위로 자란다. 태블릿과 데스크톱은 칸을 다 채운 것으로 친다. 도구를 함께 펴면 목록을 접은 높이만 친다. 좁은 휴대폰에서는 도구 옆의 플레이어가 한 줄이다.
    const place = node(stage, 'div', { classes: ['music-space'], 'data-open': '' }), space = box(place), skin = node(place, 'aside', { classes: ['music-player'] });
    const single = written(skin, 'flex-direction') === 'row', wide = length(skin, 'width', space.right - space.left), left = phone && !single ? (space.left + space.right - wide) / 2 : space.left;
    const top = single ? space.bottom - 48 : has('list') || !phone && !has('tools') ? space.top : space.bottom - (has('tools') ? 109 : playerHeight);
    shown['재생기'] = { left, right: left + wide, top, bottom: space.bottom };
  }
  if (has('pause')) {
    const menu = node(hud, 'div', { id: 'battle-command', 'data-paused': '' }), x = length(menu, '--command-x'), y = length(menu, '--command-y'), sound = node(menu, 'button', { classes: ['command-sound'] }), line = length(sound, 'top', height);
    for (const [name, dx, dy] of [['멈춤 위 칸', 0, -y], ['열람 기록', -x, 0], ['멈춤 오른쪽 칸', x, 0], ['멈춤 아래 칸', 0, y], ['FPS 표시', x, -y], ['소리', 0, 0]]) shown[name] = rect(width / 2 + dx - cell.width / 2, line + dy - cell.height / 2, cell.width, cell.height);
    const under = node(menu, 'div', { classes: ['command-foot'] }), low = line + length(under, 'margin-top'), far = written(under, 'right');
    shown['멈춤 아랫줄'] = rect(far ? width - length(under, 'right', width) - foot.width : width / 2 - foot.width / 2, low, foot.width, foot.height);
  }

  if (touch) {
    const hands = node(body, 'div', { id: 'touch-ui' }), pad = node(hands, 'div', { id: 'fire-pad' }), area = box(pad);
    for (const [name, mark, ...classes] of [['주포', 'main', 'tbtn-main'], ['미사일', 'pod'], ['표적', 'target'], ['명령', 'command', 'tbtn-command']]) { const key = node(pad, 'button', { classes: ['tbtn', ...classes], 'data-touch': mark }); put(name, key, box(key, area)); }
    shown['조종 스틱'] = box(node(hands, 'div', { id: 'stick-zone' }));
  }
  return shown;
}
