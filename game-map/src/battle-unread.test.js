// 정본: [아르고스 기록](../../design/BATTLE-CANON.md#아르고스-기록)
// 새 문건 알림: 글을 누르면 전투를 이어 가며 기록을 열고, 멈춤 단추와 열람 기록 칸의 점과 글이 다른 단추를 덮지 않는다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { files, layout, notices, rules, screens } from '../../verification/battle-boxes.mjs';
import { El } from '../../verification/fake-page.mjs';
import { box, overlap, styles } from '../../verification/style-boxes.mjs';
import { command, mountCommand } from './battle/command.js';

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
    for (const rect of [dot, records, ...Object.values(around)]) assert.ok(Object.values(rect).every(Number.isFinite), where);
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
  for (const file of ['hud.js', 'argos/hud.js', 'command.js', 'command/paint.js']) assert.doesNotMatch(readFileSync(new URL('./battle/' + file, import.meta.url), 'utf8').match(/.*(?:unread|data-records).*/g)?.join('\n') ?? '', /requestAnimationFrame|setInterval|setTimeout/);
});

test('새 문건이 없으면 점도 없다', () => {
  const css = styles(rules, [912, 420]), hud = box('#battle-hud', {}, box('body', { 'data-battle': 'seoul', 'data-device': 'phone', 'data-input': 'touch' }));
  assert.equal(css.values(box('button#battle-pause', {}, hud), 'after').animation, undefined);
  assert.equal(css.values(box('button.command-cell', { 'data-records': '' }, hud), 'after').animation, undefined);
});
