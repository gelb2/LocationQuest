// 정본: [아르고스 기록](../../design/BATTLE-CANON.md#아르고스-기록)
// 새 문건 알림: 글을 누르면 전투를 이어 가며 기록을 열고, 멈춤 단추와 열람 기록 칸의 점과 글이 다른 단추를 덮지 않는다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { El } from '../../verification/fake-page.mjs';
import { box, overlap, readRules, styles } from '../../verification/style-boxes.mjs';
import { command, mountCommand } from './battle/command.js';
import { ui as de } from './shared/copy/de.js';
import { ui as en } from './shared/copy/en.js';
import { ui as ja } from './shared/copy/ja.js';

/** 명령 메뉴와 새 문건 알림을 붙인 작은 화면. `calls` 는 전투에 시킨 일이다. */
function surface(t) {
  const world = new EventTarget(), body = new El('body'), calls = [];
  const named = (tag, id) => { const el = new El(tag); el.id = id; return el; };
  const hud = named('div', 'battle-hud'), halt = named('button', 'battle-pause'), notice = named('button', 'battle-unread'), touch = new El('button');
  halt.innerHTML = '<b data-say="멈춤"></b>'; halt.dataset.sayLabel = '멈춤'; touch.dataset.touch = 'command';
  notice.blur = () => calls.push('초점 놓음');
  hud.append(halt, notice, touch); body.append(hud);
  const all = () => [body, ...body.self.all()];
  const document = { body, createElement: tag => new El(tag), getElementById: id => all().find(el => el.id === id) ?? null,
    querySelector: sought => sought === '[data-touch=command]' ? touch : sought.startsWith('[data-cam=') ? new El('button') : null };
  for (const [key, value] of Object.entries({ document, addEventListener: world.addEventListener.bind(world) })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const reset = mountCommand({ driveLocked: () => false, navigation: { stops: [] } }, { targetMode: () => 'both', turretModes: {}, turretWeapon: () => undefined },
    () => {}, on => calls.push(on ? '멈춤' : '이음'), { presets: [], plans: [] }, () => calls.push('열람 기록'));
  t.after(() => reset.dispose());
  /** 창이 먼저 듣는 짚음, 이어서 누름이다. `detail` 이 0 이면 키보드로 누른 것이다. */
  const press = (el, detail = 1) => {
    world.dispatchEvent(Object.defineProperty(new Event('pointerdown'), 'target', { value: el.self }));
    el.dispatchEvent(Object.defineProperty(new Event('click'), 'detail', { value: detail }));
  };
  const key = code => world.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  return { hud, halt, notice, calls, press, key, cells: () => hud.querySelectorAll('.command-cell') };
}

test('새 문건 알림을 누르면 전투를 멈추지 않고 열람 기록을 연다', t => {
  const { notice, calls, press, hud } = surface(t);
  press(notice);
  assert.deepEqual(calls, ['초점 놓음', '열람 기록']);
  assert.equal(command.stage, 0);
  assert.equal(hud.hasAttribute('data-paused'), false);
  calls.length = 0;
  press(notice, 0);
  assert.deepEqual(calls, ['열람 기록'], '키보드로 누른 단추는 초점을 지킨다');
});

test('명령 메뉴를 연 채 알림을 누르면 메뉴를 닫고 기록을 연다', t => {
  const { notice, calls, press, key } = surface(t);
  key('Tab');
  press(notice);
  assert.equal(command.stage, 0);
  assert.equal(calls.at(-1), '열람 기록');
  assert.ok(!calls.includes('멈춤'));
});

test('점은 열람 기록 칸에만 달린다', t => {
  const { halt, press, cells, key } = surface(t);
  const marked = () => cells().filter(cell => cell.hasAttribute('data-records')).map(cell => cell.querySelector('b').textContent);
  key('Tab');
  assert.deepEqual(marked(), [], '첫 화면의 시점 칸은 열람 기록 칸과 같은 자리다');
  command.direction('down');
  assert.deepEqual(marked(), ['열람 기록']);
  command.close();
  press(halt);
  assert.deepEqual(marked(), ['열람 기록']);
  command.close(); key('Tab');
  assert.deepEqual(marked(), []);
});

const sheet = name => new URL(name, import.meta.url);
const files = ['../../game-mode/style.css', '../../game-mode/src/ui/music-player.css', './mapped/timeline.css', './battle/battle.css', './battle/keys.css'].map(sheet);
const rules = readRules(files);
const notices = { ko: '새 문건 갱신 - 열람기록 확인 요망', en: en['새 문건 갱신 - 열람기록 확인 요망'], ja: ja['새 문건 갱신 - 열람기록 확인 요망'], de: de['새 문건 갱신 - 열람기록 확인 요망'] };
const said = { ko: {}, en, ja, de };
/** 글의 너비를 넉넉히 어림한다. 한글·가나·한자는 글자 크기만큼, 나머지는 그 0.62배다. */
const across = (text, size) => [...text].reduce((sum, letter) => sum + (/[ᄀ-ᇿ぀-ヿ㄰-㆏㐀-鿿가-힯]/.test(letter) ? 1 : .62), 0) * size;

/** 한 화면의 배치. `open` 은 편 것(`tools`·`clock`·`music`·`paused`)이다. */
function layout([width, height, [left, right, bottom], device], lang, open = '') {
  const touch = device !== 'desktop', has = name => open === name, on = (name, held) => held ? { [name]: '' } : {};
  const body = box('body', { 'data-battle': 'seoul', 'data-device': device, 'data-input': touch ? 'touch' : 'pointer', ...on('data-tools', has('tools')),
    ...on('data-commanding', has('paused')), ...on('data-clock-open', has('clock')), ...has('music') ? { 'data-panels': 'music' } : {} });
  body.style = { '--safe-left': left + 'px', '--safe-right': right + 'px', '--safe-top': '0px', '--safe-bottom': bottom + 'px' };
  const css = styles(rules, [width, height]), { values, length, place, size } = css;
  const hud = box('#battle-hud', { lang, 'data-unread': '', ...on('data-tools', has('tools')), ...on('data-paused', has('paused')), ...on('data-command', has('paused')) }, body);
  const display = box('#battle-display', {}, hud), stage = box('.stage', {}, body), pads = box('#touch-ui', {}, hud);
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
      const each = length(hud, touch ? 'var(--breach-key)' : '44px');
      const from = touch ? at.x + length(hud, 'var(--breach-label)') + 6 : at.x, apart = touch ? length(hud, 'var(--breach-gutter)') : 4;
      const keys = touch ? undefined : place(box('.breach-keys', {}, breach), { room: at, own: [184, 4 * each + 3 * apart] });
      for (let i = 0; i < 4; i++) boxes['타격 ' + (i + 1)] = touch ? { x: from + i * (each + apart), y: at.y, r: from + i * (each + apart) + each, b: at.y + each }
        : { x: keys.x, y: keys.y + i * (each + apart), r: keys.r, b: keys.y + i * (each + apart) + each };
    }
  }

  // 아래 상태 글은 새 문건, 조종 상태, 현재 위치의 세 줄이다.
  const status = box('.field-status', {}, display), notice = box('button#battle-unread', {}, status), letters = size(notice), text = letters * 1.4, below = size(status) * 1.4 + 16 * 1.4;
  const seat = place(status, { own: [across(notices[lang], letters), text + below] }), writing = { ...seat, b: seat.y + text };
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
  const reach = touch && { zone: place(stick), above: +values(stick)['z-index'] > +values(status)['z-index'] };
  return { css, boxes, reach, notice, writing, grip, shown, halt, cell, records, around, line12, side, touch, haltDot: dot(halt, boxes['멈춤']), cellDot: dot(cell, records) };
}

// [너비, 높이, [왼쪽, 오른쪽, 아래 안전 영역], 기기]. 912×420 은 1440×663 과 비율이 같은 휴대폰이다.
const screens = [
  [912, 420, [68, 68, 20], 'phone'], [912, 420, [0, 0, 0], 'phone'], [844, 390, [59, 59, 20], 'phone'], [740, 360, [0, 0, 0], 'phone'], [667, 375, [0, 0, 0], 'phone'], [912, 310, [68, 68, 20], 'phone'],
  [1440, 663, [0, 0, 0], 'tablet'], [1138, 712, [0, 0, 0], 'tablet'], [1024, 768, [0, 0, 20], 'tablet'], [1080, 810, [0, 0, 0], 'tablet'], [1133, 744, [0, 0, 20], 'tablet'], [1180, 820, [0, 0, 20], 'tablet'], [1366, 1024, [0, 0, 20], 'tablet'],
  [1024, 640, [0, 0, 0], 'desktop'], [1280, 720, [0, 0, 0], 'desktop'], [1440, 900, [0, 0, 0], 'desktop'], [1920, 1080, [0, 0, 0], 'desktop'],
];
const covers = (a, b) => overlap(a, b).every(length => length > .5);
/** 점이 단추의 오른쪽 위 모서리에 걸쳐 있다. */
const corner = (dot, key) => dot.x < key.r && dot.r > key.r && dot.r - key.r < 6 && dot.y < key.y && key.y - dot.y < 6 && dot.b > key.y;

test('새 문건 알림을 누르는 자리는 네 언어와 모든 화면에서 다른 단추와 겹치지 않는다', () => {
  let seen = 0;
  for (const screen of screens) for (const lang of Object.keys(notices)) for (const open of ['', 'tools', 'clock', 'music']) {
    const { boxes, reach, grip, shown, touch } = layout(screen, lang, open), where = `${screen[0]}×${screen[1]} ${screen[3]} ${lang} ${open}`;
    if (!shown) continue;
    seen++;
    if (touch) {
      assert.ok(grip.b - grip.y >= 44, `${where}: 누르는 자리가 ${grip.b - grip.y}px 이다`);
      // 원판보다 넓은 조이스틱의 손가락 자리와 겹친 끝은 조이스틱이 듣는다. 나머지로도 누를 수 있어야 한다.
      assert.ok(reach.above && grip.r - Math.max(grip.x, reach.zone.r) > 150, `${where}: 알림이 조이스틱의 손가락 자리에 가린다`);
    }
    assert.ok(grip.x >= 0 && grip.r <= screen[0] && grip.b <= screen[1], `${where}: 화면 밖으로 나간다`);
    for (const [name, each] of Object.entries(boxes)) assert.ok(!covers(grip, each), `${where}: 알림이 ${name} 와(과) ${overlap(grip, each).map(Math.round).join('×')} 겹친다`);
  }
  assert.ok(seen > screens.length * 4 * 2);
});

test('멈춤 단추의 점은 다른 단추와 글을 덮지 않는다', () => {
  for (const screen of screens) for (const lang of Object.keys(notices)) for (const open of ['', 'tools', 'clock', 'music']) {
    const { boxes, haltDot: dot, writing, shown, touch } = layout(screen, lang, open), where = `${screen[0]}×${screen[1]} ${screen[3]} ${lang} ${open}`;
    for (const [name, each] of Object.entries(boxes)) if (name !== '멈춤') assert.ok(!covers(dot, each), `${where}: 점이 ${name} 을(를) 덮는다`);
    if (shown) assert.ok(!covers(dot, writing), `${where}: 점이 알림 글을 덮는다`);
    const { 멈춤: key } = boxes, icon = screen[3] === 'tablet' ? 28 : 27, x = (key.x + key.r) / 2, y = (key.y + key.b) / 2;
    if (touch) {
      assert.ok(corner(dot, key), `${where}: 점이 멈춤 단추의 오른쪽 위 모서리에 없다`);
      assert.ok(!covers(dot, { x: x - icon / 2, y: y - icon / 2, r: x + icon / 2, b: y + icon / 2 }), `${where}: 점이 멈춤 그림을 덮는다`);
    } else assert.ok(dot.x >= key.r && dot.x - key.r < 8, `${where}: 점이 멈춤 글 끝에 붙지 않는다`);
  }
});

test('열람 기록 칸의 점은 칸 모서리에 있고 글과 다른 칸에 닿지 않는다', () => {
  for (const screen of screens) for (const lang of Object.keys(notices)) {
    const { cellDot: dot, records, around, line12, haltDot, shown } = layout(screen, lang, 'paused'), where = `${screen[0]}×${screen[1]} ${lang}`;
    assert.ok(corner(dot, records), `${where}: 점이 칸의 오른쪽 위 모서리에 없다`);
    assert.ok(dot.b <= (records.y + records.b - line12) / 2, `${where}: 점이 칸의 글에 닿는다`);
    for (const [name, each] of Object.entries(around)) assert.ok(!covers(dot, each), `${where}: 점이 ${name} 을(를) 덮는다`);
    assert.equal(haltDot, undefined, '멈춘 동안의 계속 단추에는 점이 없다');
    assert.equal(shown, false, '멈춘 동안 알림 글은 전투를 끝내는 단추 줄과 겹치지 않게 감춘다');
  }
});

test('점은 알림 글과 같은 색이고 CSS 로만 깜박인다', () => {
  const { css, notice, halt, cell } = layout(screens[0], 'ko'), { values, fill } = css;
  const plain = value => value.replace(/[()]/g, '');
  const color = plain(fill(notice, values(notice).color));
  assert.equal(color, '#ffa24a');
  for (const element of [halt, cell]) {
    const dot = values(element, 'after');
    assert.equal(plain(fill(element, dot.background)), color);
    assert.equal(dot['border-radius'], '50%');
    assert.equal(dot.animation, values(notice).animation);
    assert.equal(dot['pointer-events'], 'none');
  }
  const written = files.map(file => readFileSync(file, 'utf8')).join('\n');
  assert.match(written, /@keyframes battle-unread \{ 60%, 100% \{ opacity: 0; \} \}/, '깜박임은 opacity 만 바꾼다');
  const still = rules.filter(({ when }) => when.some(each => each.includes('prefers-reduced-motion')));
  for (const sought of ['#battle-unread:not([hidden])', '#battle-pause:not([data-stopped])']) assert.ok(still.some(({ selector, declarations }) => selector.includes(sought) && declarations.some(([name, value]) => name === 'animation' && value === 'none')), sought);
  for (const file of ['hud.js', 'argos/hud.js', 'command.js', 'command/paint.js']) assert.doesNotMatch(readFileSync(sheet('./battle/' + file), 'utf8').match(/.*(?:unread|data-records).*/g)?.join('\n') ?? '', /requestAnimationFrame|setInterval|setTimeout/);
});

test('새 문건이 없으면 점도 없다', () => {
  const css = styles(rules, [912, 420]), hud = box('#battle-hud', {}, box('body', { 'data-battle': 'seoul', 'data-device': 'phone', 'data-input': 'touch' }));
  assert.equal(css.values(box('button#battle-pause', {}, hud), 'after').animation, undefined);
  assert.equal(css.values(box('button.command-cell', { 'data-records': '' }, hud), 'after').animation, undefined);
});
