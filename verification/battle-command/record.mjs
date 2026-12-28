// 정본: [명령 메뉴](../../design/BATTLE-CANON.md#명령-메뉴)
// 명령 메뉴(game-map/src/battle/command.js)를 작은 가짜 문서 위에 붙이고, 키·손가락·칸 누름마다 화면에 적은 것과 전투에 시킨 것을 적는다.
// 다시 적기: node verification/battle-command/record.mjs
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { El, take, wrote } from '../fake-page.mjs';

// 말 고르는 목록은 자기 시험이 따로 있어 빈 칸으로 둔다.
const instead = { '.css': '', '/pick-list.js': 'export const pickList = () => {};', '/shared/sound-settings.js': "export const openSoundSettings = () => globalThis.commandSaid('소리 설정');" };
registerHooks({ load(url, context, next) { const end = Object.keys(instead).find(each => url.endsWith(each)); return end ? { format: 'module', source: instead[end], shortCircuit: true } : next(url, context); } });
globalThis.commandSaid = wrote;

let lines = [];
const signal = (type, more = {}) => Object.defineProperties(new Event(type, { cancelable: true }), Object.fromEntries(Object.entries(more).map(([key, value]) => [key, { value }])));
const named = (tag, id) => { const el = new El(tag); el.id = id; return el; };

/** 한 판. `act` 는 붙인 메뉴에 할 일을 차례대로 부르고, 부를 때마다 줄 하나가 남는다. */
async function play(name, { plans = true, armory = true, lab = false }, act) {
  const { mountCommand } = await import('../../game-map/src/battle/command.js'), menuFile = await import('../../game-map/src/battle/command.js');
  let now = 1000, timers = new Map(), timerId = 0, listShown = false, drive = false, mode = 'both', camera = 'aerial';
  const world = new EventTarget(), body = new El('body'), hud = named('div', 'battle-hud'), hint = named('span', 'battle-hint-command'), halt = named('button', 'battle-pause'), touch = new El('button');
  halt.innerHTML = '<b data-say="멈춤"></b>'; halt.dataset.sayLabel = '멈춤'; hint.dataset.hint = 'command'; touch.dataset.touch = 'command';
  const notice = named('button', 'battle-unread');
  notice.blur = () => wrote('초점 놓음');
  hud.append(hint, halt, notice, touch); body.append(hud);
  if (lab) body.setAttribute('data-battle-lab', '');
  const cams = Object.fromEntries(['aerial', 'hero', 'gunner'].map(id => { const el = new El('button'); el.dataset.cam = id; if (id === camera) el.classList.add('active'); el.addEventListener('click', () => { wrote('시점', id); cams[camera].classList.remove('active'); el.classList.add('active'); camera = id; }); el.click = () => el.send('click'); return [id, el]; }));
  const extra = new Map(), all = () => [body, ...body.self.all()], kept = {};
  const page = { body, createElement: tag => new El(tag), getElementById: id => extra.get(id) ?? all().find(el => el.id === id) ?? null,
    querySelector: sought => sought.startsWith('[data-cam=') ? cams[sought.slice(10, -1)] : sought.startsWith('#battle-navigation[open]') ? (listShown ? body : null) : sought === '[data-touch=command]' ? touch : null };
  const fake = { document: page, addEventListener: world.addEventListener.bind(world), localStorage: { getItem: () => null, setItem() {} },
    setTimeout: (run, ms) => { timers.set(++timerId, run); wrote('나중에', ms); return timerId; }, clearTimeout: id => { if (timers.delete(id)) wrote('나중에 할 일 지움'); } };
  for (const key in fake) { kept[key] = Object.getOwnPropertyDescriptor(globalThis, key); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: fake[key] }); }
  const clock = performance.now;
  performance.now = () => now;
  take(/$^/);
  const line = label => lines.push(`${name} · ${label} | 단계 ${menuFile.command.stage} | ${take(/글 "|멈춤|시킴|나중|hidden|초점|가로챔|소리/, 6).line}`);
  const said = what => (...a) => wrote('시킴', what, ...a);
  const places = ['을지로3가', '홍대입구', '강남 테헤란로', '신림동'].map((text, i) => ({ id: 'p' + i, name: text }));
  const routes = [['short', '짧은 길'], ['middle', '중간 길'], ['long', '긴 길']].map(([id, label]) => ({ id, label }));
  const navigation = { presets: places, set: said('목적지'), plans: plans ? routes : undefined, activePlan: 'middle', follow: plan => { navigation.activePlan = plan.id; wrote('시킴 길', plan.id); }, open: said('큰 지도') };
  const field = { records: { setItem: said('저장') }, navigation: { stops: places }, driveLocked: () => drive, lockDrive: on => { drive = on; wrote('시킴 조종', on); } };
  const marks = Object.fromEntries(['main', 'pod'].map(key => [key, 'both'])), order = ['both', 'ground', 'air'];
  const { SECONDARY_IDS, TURRET_IDS: ids } = await import('../../game-mode/src/weapons/catalog.js');
  for (const id of ids) marks[id] ??= 'both';
  let fitted = ids.filter((_, i) => i % 2 === 0);
  const ROE_META = { both: { label: '전부', color: '#fff' }, ground: { label: '지상', color: '#fa0' }, air: { label: '공중', color: '#0af' } };
  const panel = { setTargetMode: value => { mode = value; wrote('시킴 사격', value); }, targetMode: () => mode, turretModes: marks, turretWeapon: id => fitted.includes(id) ? ['main', 'pod'].includes(id) ? id : SECONDARY_IDS[ids.indexOf(id) % 3] : undefined, ROE_META,
    cycleTargetMode: (id, step) => { marks[id] = order[(order.indexOf(marks[id]) + step + 3) % 3]; wrote('시킴 무기', id, marks[id]); } };
  try {
    const reset = mountCommand(field, panel, said('도시 복구'), said('멈춤'), navigation, said('열람 기록'), armory ? said('무장고') : undefined, (exit, button) => wrote('시킴 나가기', exit, button.dataset.exit));
    line('붙임');
    const { command } = menuFile, find = sought => hud.querySelector(sought);
    /** 창이 먼저 듣고, 막지 않았으면 그 자리가 듣는다. */
    const send = (el, type, more = {}) => {
      const event = signal(type, more), node = el ?? body;
      let stopped = false;
      Object.defineProperty(event, 'target', { value: node.self });
      const stop = event.stopImmediatePropagation.bind(event);
      event.stopImmediatePropagation = () => { stopped = true; stop(); };
      world.dispatchEvent(event);
      if (stopped) wrote('가로챔');
      if (event.defaultPrevented) wrote('기본 동작 막음');
      if (el && !stopped) {
        const again = signal(type, more);
        const menu = page.getElementById('battle-command');
        if (type === 'pointerdown' && menu?.contains(el)) menu.dispatchEvent(signal(type, more));
        el.dispatchEvent(again);
        if (again.defaultPrevented) wrote('기본 동작 막음');
      }
    };
    await act({
      command, reset, find, send, halt, notice, touch, body, extra, page: world,
      step(label, run) { run?.(); line(label); },
      down: (code, more) => send(more?.at, 'keydown', { code, repeat: false, ...more }), up: code => send(null, 'keyup', { code }),
      cell(direction, wait = 1000, held = 0) { now += wait; const el = hud.querySelectorAll('.command-cell').find(each => each.dataset.direction === direction); send(el, 'pointerdown', { button: 0, pointerId: 1 }); now += held; el.dispatchEvent(new Event('click')); },
      weapon(i) { now += 1000; hud.querySelector('.command-weapons').children[i].dispatchEvent(new Event('click')); },
      finger(type, x = 0, y = 0, more = {}) { send(touch, 'pointer' + type, { button: 0, pointerId: 7, clientX: x, clientY: y, timeStamp: now, ...more }); },
      wait(ms) { now += ms; const run = [...timers.values()]; timers.clear(); for (const each of run) each(); },
      music(on) { listShown = on; }, steer(on) { drive = on; }, fit(list) { fitted = ids.filter((_, i) => list.includes(i)); }, ids,
    });
    reset.dispose(); wrote('새 명령', menuFile.command !== command); line('치움'); reset(); reset.dispose(); line('두 번 치움');
    world.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Tab' })); line('치운 뒤의 키');
  } finally {
    performance.now = clock;
    for (const key in fake) if (kept[key]) Object.defineProperty(globalThis, key, kept[key]); else delete globalThis[key];
  }
}

export async function sessions() {
  lines = [];
  await play('키', {}, t => {
    t.step('탭 누름', () => t.down('Tab')); t.step('되풀이', () => t.down('Tab', { repeat: true })); t.step('탭 뗌', () => t.up('Tab'));
    t.step('위', () => t.down('ArrowUp')); t.step('위 되풀이', () => t.down('ArrowUp', { repeat: true })); t.step('위 뗌', () => t.up('ArrowUp'));
    t.step('오른쪽', () => t.down('KeyD')); t.step('0.25초', () => t.wait(250)); t.step('눌린 채', () => t.down('KeyD', { repeat: true })); t.step('뗌', () => t.up('KeyD')); t.step('메뉴 밖의 키', () => { t.down('KeyD'); t.up('KeyD'); });
    t.step('탭 쥐고 위', () => { t.down('Tab'); t.down('KeyW'); t.up('KeyW'); }); t.step('탭 놓음', () => t.up('Tab')); t.step('탭 쥐고 눌려 있던 위', () => { t.down('Tab'); t.down('KeyW', { repeat: true }); t.up('Tab'); });
    t.step('다시 탭', () => t.down('Tab')); t.step('탭으로 닫음', () => { t.up('Tab'); t.down('Tab'); t.up('Tab'); });
    t.step('조종 직접', () => { t.down('Tab'); t.up('Tab'); t.down('KeyS'); t.up('KeyS'); t.down('KeyS'); }); t.step('닫힘', () => t.wait(250));
    t.step('조종 다시', () => { t.up('KeyS'); t.down('Tab'); t.up('Tab'); t.down('KeyS'); }); t.step('Esc', () => t.down('Escape')); t.step('뗌을 놓친 키', () => t.down('KeyS')); t.step('되돌린 뒤 눌린 키', () => { t.down('Tab'); t.up('Tab'); t.down('KeyS'); t.reset(); t.down('KeyS', { repeat: true }); t.up('KeyS'); });
    t.step('시점', () => { t.down('Tab'); t.up('Tab'); t.down('KeyA'); t.up('KeyA'); }); t.step('전면', () => t.down('KeyA')); t.step('시점 없는 칸', () => { t.wait(250); t.up('KeyA'); t.down('Tab'); t.up('Tab'); t.down('KeyA'); t.up('KeyA'); t.down('KeyS'); });
  });
  await play('비켜 두는 키', {}, t => {
    t.step('음악 목록', () => { t.music(true); t.down('Tab'); t.down('Escape'); t.down('KeyH'); t.music(false); }); t.step('Shift 탭', () => t.down('Tab', { shiftKey: true })); t.step('Ctrl 탭', () => t.down('Tab', { ctrlKey: true })); t.step('한글 치는 중', () => t.down('Tab', { isComposing: true }));
    const field = new El('input'); t.step('글칸의 H', () => t.down('KeyH', { at: field })); t.step('H', () => t.down('KeyH')); t.step('H 되풀이', () => t.down('KeyH', { repeat: true }));
    t.step('무장고', () => { t.body.setAttribute('data-armory', ''); t.down('Tab'); t.body.removeAttribute('data-armory'); });
    const debrief = new El('div'); debrief.setAttribute('data-modal', ''); t.step('결산 판', () => { t.extra.set('battle-debrief', debrief); t.down('Escape'); t.down('Tab'); t.extra.clear(); });
    t.step('멈춤 화면이 부른 결산 판', () => { t.send(t.halt, 'click'); t.extra.set('battle-debrief', debrief); t.send(debrief, 'pointerdown', { button: 0 }); t.down('Escape'); t.extra.clear(); }); t.step('판을 닫은 뒤 Esc', () => t.down('Escape'));
    for (const id of ['battle-navigation', 'map-sound']) t.step(id, () => { t.extra.set(id, { open: true }); t.down('Tab'); t.extra.clear(); }); t.step('숨은 화면', () => { t.find('#battle-hint-command'); });
  });
  await play('실험실', { lab: true }, t => { t.step('탭', () => t.down('Tab')); t.step('Esc', () => t.down('Escape')); t.step('멈춤 단추', () => t.send(t.halt, 'click')); t.step('Esc 로 닫음', () => t.down('Escape')); });
  await play('멈춤', {}, t => {
    t.step('Esc', () => t.down('Escape')); t.step('나가기 셋', () => { t.wait(1000); for (const button of t.find('.command-exits').children) button.dispatchEvent(new Event('click')); }); t.step('소리', () => t.find('.command-sound').dispatchEvent(new Event('click'))); t.step('무장고', () => t.find('.command-armory').dispatchEvent(new Event('click'))); t.step('조종이 바뀐 뒤 말 바꿈', () => { t.steer(true); t.command.close(); t.down('Escape'); t.steer(false); t.page.dispatchEvent(new Event('lq:language')); });
    t.step('창을 떠남', () => t.page.dispatchEvent(new Event('blur'))); t.step('Esc 되풀이', () => t.down('Escape', { repeat: true })); t.step('자동 조종', () => t.cell('up')); t.step('0.25초', () => t.wait(250));
    t.step('단추로 멈춤', () => t.send(t.halt, 'click')); t.step('단추로 계속', () => { t.send(t.halt, 'pointerdown', { button: 0 }); t.send(t.halt, 'click'); }); t.step('멈추고 기록', () => { t.send(t.halt, 'click'); t.cell('left'); }); t.step('0.25초', () => t.wait(250));
    t.step('멈추고 복구', () => { t.send(t.halt, 'click'); t.cell('right'); }); t.step('밖을 누름', () => t.send(null, 'pointerdown', { button: 0 })); t.step('멈추고 밖을 누름', () => { t.send(t.halt, 'click'); t.send(null, 'pointerdown', { button: 0 }); });
  });
  await play('새 문건 알림', {}, t => {
    const press = detail => { t.send(t.notice, 'pointerdown', { button: 0 }); t.send(t.notice, 'click', { detail }); };
    t.step('누름', () => press(1)); t.step('키보드로 누름', () => press(0)); t.step('메뉴를 연 채 누름', () => { t.down('Tab'); t.up('Tab'); press(1); });
  });
  await play('칸', { plans: false }, t => {
    t.step('엶', () => t.command.open()); t.step('회차가 없는 도시의 나가기', () => { t.wait(1000); for (const button of t.find('.command-exits').children) button.dispatchEvent(new Event('click')); }); t.step('목적지', () => t.cell('up')); t.step('두 번 누름', () => t.cell('right', 100)); t.step('앞 화면에서 짚고 늦게 뗌', () => t.cell('right', 200, 900)); t.step('홍대', () => t.cell('right')); t.step('0.25초', () => t.wait(250)); t.step('사격', () => { t.command.openAt('right'); }); t.step('지상', () => t.cell('right')); t.step('떠남', () => t.page.dispatchEvent(new Event('blur')));
    t.step('포탑별', () => { t.command.openAt('right'); t.cell('down'); }); t.step('오른쪽', () => t.command.direction('right')); t.step('왼쪽 둘', () => { t.command.direction('left'); t.command.direction('left'); }); t.step('아래', () => { t.command.direction('down'); t.command.direction('right'); }); t.step('위 둘', () => { t.command.direction('up'); t.command.direction('up'); t.command.direction('right'); }); t.step('무기 누름', () => t.weapon(2)); t.step('메뉴 안 누름', () => t.send(t.find('.command-weapons'), 'pointerdown', { button: 0 })); t.step('소리 판 누름', () => { const sheet = new El('div'); sheet.id = 'map-sound'; t.send(sheet, 'pointerdown', { button: 0 }); });
    t.step('다른 무장', () => { t.command.close(); t.fit([1, 3]); t.command.openAt('right'); t.cell('down'); }); t.step('말 바꿈', () => t.page.dispatchEvent(new Event('lq:language')));
  });
  await play('손가락', { armory: false }, t => {
    t.step('짚음', () => t.finger('down')); t.step('둘째 손가락', () => t.finger('down', 0, 0, { pointerId: 8 })); t.step('탭과 함께', () => t.down('Tab')); t.step('위로 밂', () => t.finger('move', 0, -60)); t.step('오른쪽으로 밂', () => t.finger('move', 70, -60)); t.step('뗌', () => t.finger('up', 70, -60)); t.step('0.25초', () => t.wait(250));
    t.step('밀어서 포탑별', () => { t.finger('down'); t.finger('move', 60, 0); t.finger('move', 60, 60); }); t.step('더 밂', () => { t.finger('move', 0, 60); t.finger('up'); t.command.close(); });
    t.step('누르고 뗌', () => { t.finger('down'); t.finger('up'); }); t.step('다시 눌러 닫음', () => { t.finger('down'); t.finger('up'); }); t.step('밀다 끊김', () => { t.finger('down'); t.finger('move', 0, 60); t.finger('cancel'); }); t.step('한 번 밀고 뗌', () => { t.finger('down'); t.finger('move', -60, 0); t.finger('up'); });
    t.step('다른 단추', () => t.finger('down', 0, 0, { button: 2 })); t.step('쥔 채 떠남', () => { t.finger('down'); t.page.dispatchEvent(new Event('blur')); }); t.step('쥔 채 되돌림', () => { t.finger('down'); t.reset(); }); t.step('멈춤에서 떠남', () => { t.down('Escape'); t.page.dispatchEvent(new Event('blur')); }); t.step('쥔 채 치움', () => { t.command.close(); t.finger('down'); });
  });
  return lines.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
