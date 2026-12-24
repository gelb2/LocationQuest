// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
import { useHint } from './hints.js';
import { openSoundSettings } from '../mapped/sound-settings.js';
import { languageKeys, placeName, say } from './copy/index.js';
import { icon, optionIcon } from './icons.js';
import { chooseMeter, meterChanges, meterChosen } from '../../../game-mode/src/ui/frame-meter.js';
import { WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { strokes, tapGuard } from './command-input.js';

const directions = ['up', 'right', 'down', 'left'];
const arrows = {
  ArrowUp: 'up', KeyW: 'up', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
};
const weaponNames = Object.fromEntries(Object.values(WEAPON_CATALOG).map(w => [w.id, w.name]));
const weaponStage = 4;

export function makeCommand(draw = () => {}, moveWeapon = () => {}) {
  const entries = new Map();
  let stage = 0, entry, pressed = false, gestured = false;
  function close() {
    stage = 0; entry = undefined; pressed = gestured = false;
    draw(stage);
  }
  return {
    add(direction, item) { entries.set(direction, item); },
    get stage() { return stage; },
    open() {
      if (stage) return;
      stage = 1;
      draw(stage, entries, '명령');
    },
    close,
    openAt(direction) { close(); this.open(); this.direction(direction); },
    press() {
      if (stage) close();
      else { this.open(); pressed = true; }
    },
    release() {
      if (pressed && gestured && stage < 3) close();
      pressed = gestured = false;
    },
    direction(direction, repeat = false) {
      if (repeat) return;
      if (pressed) gestured = true;
      if (stage === 1) {
        entry = entries.get(direction);
        if (!entry) return;
        stage = 2;
        draw(stage, entry.choices, entry.label, entry.value());
      } else if (stage === 2) {
        const choice = entry.choices[direction];
        if (!choice || choice.available && !choice.available()) return;
        // 멈춤 화면 안에서 여는 화면(열람 기록)은 메뉴를 그대로 둔다.
        if (choice.stays?.()) { choice.run(); return; }
        stage = choice.list ? weaponStage : 3;
        choice.run?.();
        draw(stage, entry.choices, entry.label, choice.value, direction);
      } else if (stage === weaponStage) {
        moveWeapon(direction);
      }
    },
  };
}

// 창을 다시 만들면 이전 명령의 경로·콜백을 새 조작판에 넘기지 않는다.
let activeCommand = makeCommand();
export { activeCommand as command };

export function mountCommand(field, { setTargetMode, targetMode, cycleTargetMode, weaponTargetModes, countedWeapons, ROE_META }, restore, pause, navigation, archive, armory) {
  const controller = new AbortController(), { signal } = controller;
  const { presets, set, plans } = navigation;
  const hud = document.getElementById('battle-hud'), body = document.body;
  const menu = document.createElement('div');
  menu.id = 'battle-command'; menu.hidden = true;
  const center = document.createElement('span');
  center.className = 'command-title';
  const named = text => {
    const name = document.createElement('span');
    name.dataset.say = text; name.textContent = say(text);
    return name;
  };
  const sound = document.createElement('button');
  sound.type = 'button'; sound.className = 'command-sound'; sound.innerHTML = icon('sound'); sound.append(named('소리')); sound.hidden = true;
  sound.setAttribute('aria-haspopup', 'dialog');
  sound.addEventListener('click', openSoundSettings, { signal });
  const tongue = languageKeys('command-language', signal, field.records);
  const bay = document.createElement('button');
  bay.type = 'button'; bay.className = 'command-armory'; bay.innerHTML = icon('armory'); bay.append(named('무장고')); bay.hidden = true;
  bay.setAttribute('aria-haspopup', 'dialog');
  bay.addEventListener('click', () => armory?.(), { signal });
  const foot = document.createElement('div');
  foot.className = 'command-foot'; foot.hidden = true;
  const fps = document.createElement('button'), fpsState = document.createElement('b');
  fps.type = 'button'; fps.className = 'command-sound command-fps'; fps.hidden = true; fps.append(named('FPS 표시'), fpsState);
  const markFps = () => {
    const on = meterChosen();
    fpsState.textContent = say(fpsState.dataset.say = on ? '켬' : '끔');
    fps.setAttribute('aria-pressed', String(on));
  };
  fps.addEventListener('click', () => chooseMeter(!meterChosen()), { signal });
  meterChanges.addEventListener('change', markFps, { signal });
  markFps();
  foot.append(tongue, bay);
  menu.append(center, sound, fps, foot);
  // 앞 화면과 다음 화면의 칸이 같은 자리에 있다. 칸을 눌러 화면이 바뀌면 두 번 누른 둘째 누름을 흘려보낸다.
  const taps = tapGuard();
  menu.addEventListener('pointerdown', taps.press, { capture: true, signal });
  const tapped = run => () => {
    if (!taps.accepts()) return;
    const { stage } = command;
    run();
    if (command.stage !== stage) taps.changed();
  };
  const cells = {};
  for (const direction of directions) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'command-cell'; cell.dataset.direction = direction;
    cell.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>' + icon('goal') + '<b></b><small></small>';
    cell.addEventListener('click', tapped(() => command.direction(direction)), { signal });
    cells[direction] = cell;
    menu.append(cell);
  }
  const list = document.createElement('div');
  list.className = 'command-weapons'; list.hidden = true;
  let row = 0;
  const weapons = Object.entries(weaponNames).map(([key, name], index) => {
    const element = document.createElement('button'), label = document.createElement('span'), value = document.createElement('b');
    element.type = 'button';
    label.dataset.say = name; label.textContent = say(name);
    element.innerHTML = icon('all');
    element.append(label, value);
    element.addEventListener('click', tapped(() => {
      selectWeapon(index);
      changeWeapon(1);
    }), { signal });
    list.append(element);
    return { key, element, value, mark: element.querySelector('use') };
  });
  function showWeapon({ key, value, mark }) {
    const { label, color } = ROE_META[weaponTargetModes[key]];
    value.textContent = say(label);
    value.style.color = color;
    mark.setAttribute('href', optionIcon(label));
  }
  function selectWeapon(index) {
    weapons[row].element.classList.remove('active');
    row = index;
    weapons[row].element.classList.add('active');
    weapons[row].element.scrollIntoView?.({ block: 'nearest' });
  }
  function changeWeapon(step) {
    cycleTargetMode(weapons[row].key, step);
    showWeapon(weapons[row]);
  }
  const moveWeapon = direction => {
    if (direction === 'left' || direction === 'right') changeWeapon(direction === 'right' ? 1 : -1);
    else {
      // 끼우지 않은 부포의 줄은 건너뛴다.
      let next = row;
      do next = (next + weapons.length + (direction === 'down' ? 1 : -1)) % weapons.length; while (weapons[next].element.hidden);
      selectWeapon(next);
    }
  };
  menu.append(list);
  hud.append(menu);
  // 늘 보이는 멈춤 단추는 전투 화면 틀(hud.js)에 있다.
  const halt = document.getElementById('battle-pause'), haltName = halt.querySelector('b');
  const button = document.querySelector('[data-touch=command]');
  let flash, redraw;
  const paint = (stage, options, title, current, selected) => {
    redraw = () => paint(stage, options, title, current, selected);
    clearTimeout(flash);
    hud.toggleAttribute('data-command', stage !== 0);
    hud.toggleAttribute('data-paused', stage !== 0 && menu.hasAttribute('data-paused'));
    body.toggleAttribute('data-commanding', stage !== 0);
    button.setAttribute('aria-expanded', String(stage !== 0));
    menu.hidden = stage === 0;
    const held = menu.hasAttribute('data-paused') && stage === 2;
    sound.hidden = stage !== 1 && !held;
    foot.hidden = fps.hidden = !held;
    bay.hidden = !armory;
    center.hidden = stage === 1;
    menu.classList.toggle('weapon-mode', stage === weaponStage);
    list.hidden = stage !== weaponStage;
    button.classList.toggle('active', stage !== 0);
    const stopped = menu.hasAttribute('data-paused') && stage !== 0;
    haltName.textContent = say(haltName.dataset.say = halt.dataset.sayLabel = stopped ? '계속' : '멈춤');
    halt.setAttribute('aria-label', haltName.textContent);
    halt.toggleAttribute('data-stopped', stopped);
    if (!stage) {
      menu.removeAttribute('data-paused');
      pause(false);
      return;
    }
    if (stage === 3 || stage === weaponStage) useHint('battle-hint-command', field.records);
    if (stage === weaponStage) {
      const counted = countedWeapons();
      for (const { key, element } of weapons) element.hidden = !counted.includes(key);
      selectWeapon(0);
      weapons.forEach(showWeapon);
      return;
    }
    center.textContent = say(held ? '멈춤' : title);
    for (const direction of directions) {
      const cell = cells[direction], option = stage === 1 ? options.get(direction) : options[direction];
      cell.hidden = !option || Boolean(option.available && !option.available());
      if (cell.hidden) continue;
      cell.classList.toggle('active', stage === 3 ? selected === direction : stage === 2 && current === option.value);
      cell.querySelector('use').setAttribute('href', optionIcon(option.label));
      cell.querySelector('b').textContent = placeName(option.label);
      cell.querySelector('small').textContent = placeName(stage === 1 ? option.value() : option.detail ?? '');
    }
    if (stage === 3) flash = setTimeout(command.close, 250);
  };
  const command = makeCommand(paint, moveWeapon);
  const choice = (label, value, run) => ({ label, value, run });
  const fires = { up: 'both', right: 'ground', left: 'air' };
  const fireLabels = { both: '전부', ground: '지상', air: '공중', mixed: '무기별' };
  command.add('up', {
    label: '목적지', value: () => plans ? plans.find(plan => plan.id === navigation.activePlan)?.label ?? '신림동' : field.navigation.stops.at(-1)?.name ?? '',
    choices: plans ? {
      ...Object.fromEntries(plans.map((plan, i) => [directions[i], choice(plan.label, plan.label, () => navigation.follow(plan))])),
      left: choice('큰 지도', '큰 지도', navigation.open),
    } : Object.fromEntries(directions.map((direction, i) => [direction, choice(presets[i].name, presets[i].name, () => set([presets[i]]))])),
  });
  command.add('right', {
    label: '사격', value: () => fireLabels[targetMode()],
    choices: {
      ...Object.fromEntries(Object.entries(fires).map(([dir, mode]) => [dir, choice(fireLabels[mode], fireLabels[mode], () => setTargetMode(mode))])),
      down: { label: '무기별', value: '무기별', list: true },
    },
  });
  command.add('down', {
    label: '조종', value: () => field.driveLocked() ? '직접' : '자동',
    choices: {
      up: choice('자동', '자동', () => field.lockDrive(false)),
      down: choice('직접', '직접', () => field.lockDrive(true)),
      right: choice('도시 복구', '', restore),
      left: {
        label: '열람 기록', stays: () => menu.hasAttribute('data-paused'),
        run() { if (!menu.hasAttribute('data-paused')) pause(false); archive(); },
      },
    },
  });
  const cameraChoices = { up: ['초고도', 'aerial'], left: ['전면', 'hero'], right: ['포수', 'gunner'] };
  command.add('left', {
    label: '시점', value: () => Object.values(cameraChoices).find(([, id]) => document.querySelector(`[data-cam=${id}]`).classList.contains('active'))?.[0] ?? '',
    choices: Object.fromEntries(Object.entries(cameraChoices).map(([dir, [label, id]]) => [
      dir, choice(label, label, () => document.querySelector(`[data-cam=${id}]`).click()),
    ])),
  });

  // 멈춘 채 언어를 바꾸면 그 자리에서 다시 적는다.
  addEventListener('lq:language', () => { if (command.stage) redraw?.(); }, { signal });
  function hold() {
    command.close();
    menu.setAttribute('data-paused', '');
    command.open(); command.direction('down');
    pause(true);
    sound.focus({ preventScroll: true });
  }
  halt.addEventListener('click', () => {
    if (menu.hasAttribute('data-paused')) command.close();
    else hold();
  }, { signal });

  let tab = false, finger = null;
  const stroke = strokes();
  const captured = new Set();
  const nativeTab = () => document.body.hasAttribute('data-battle-lab') || document.querySelector('#battle-navigation[open], .music-player:not([hidden]) .music-list:not([hidden])');
  addEventListener('keydown', event => {
    const { code, repeat } = event;
    if (hud.hidden || document.body.hasAttribute('data-armory')) return; // 무장고는 제 키를 쓴다
    // 새로 누른 신호가 왔으면 앞서 떼는 신호를 놓친 것이다. 계속 가로채면 그 키로 전차를 몰 수 없다.
    if (!repeat) captured.delete(code);
    if (captured.has(code)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (document.getElementById('battle-navigation')?.open || document.getElementById('map-sound')?.open) return;
    // 고르기를 기다리는 결산 판은 멈춤 메뉴를 열지 않고 Esc 로도 닫히지 않는다.
    if (document.getElementById('battle-debrief')?.hasAttribute('data-modal')) {
      if (code === 'Escape') event.preventDefault();
      return;
    }
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    if (code === 'KeyH' && !command.stage && !nativeTab() && !event.target.closest?.('input,textarea,select,[contenteditable]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!repeat) archive();
      return;
    }
    // 멈춤 화면에서 연 기록은 제 키로 닫고 멈춤 화면으로 돌아온다.
    if (command.stage && hud.hasAttribute('data-archive')) return;
    if (code === 'Escape' && (command.stage || !nativeTab())) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (repeat) return;
      if (command.stage) command.close();
      else hold();
      return;
    }
    if (code === 'Tab') {
      if (!command.stage && (nativeTab() || event.shiftKey || event.target.id === 'mode-switch')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!repeat && finger === null) {
        tab = true;
        command.press();
        if (command.stage === 1) sound.focus({ preventScroll: true });
      }
    } else if (command.stage && arrows[code]) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!repeat) captured.add(code);
      command.direction(arrows[code], repeat);
    }
  }, { capture: true, signal });
  addEventListener('pointerdown', event => {
    if (command.stage && !hud.hasAttribute('data-archive') && !document.body.hasAttribute('data-armory') && !menu.contains(event.target) && !button.contains(event.target) && !halt.contains(event.target) && !event.target.closest?.('#map-sound')) command.close();
  }, { capture: true, signal });
  addEventListener('keyup', event => {
    if (captured.delete(event.code)) event.stopImmediatePropagation();
    if (event.code === 'Tab' && tab) { tab = false; command.release(); }
  }, { capture: true, signal });
  function reset() {
    if (signal.aborted) return;
    const id = finger;
    tab = false; finger = null; captured.clear();
    command.close();
    if (id !== null && button.hasPointerCapture(id)) button.releasePointerCapture(id);
  }
  // 다른 앱이나 음악 액자로 초점이 옮겨 가도 멈춘 전투는 멈춘 채 둔다.
  addEventListener('blur', () => {
    if (!menu.hasAttribute('data-paused')) reset();
    else { tab = false; captured.clear(); }
  }, { signal });
  button.addEventListener('pointerdown', event => {
    if (finger !== null || tab || event.button !== 0) return;
    event.preventDefault();
    finger = event.pointerId;
    stroke.start(event.clientX, event.clientY, event.timeStamp);
    button.setPointerCapture(finger);
    command.press();
  }, { signal });
  button.addEventListener('pointermove', event => {
    if (event.pointerId !== finger || command.stage > 2) return;
    const direction = stroke.move(event.clientX, event.clientY, event.timeStamp);
    if (direction) command.direction(direction);
  }, { signal });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, event => {
    if (finger !== event.pointerId) return;
    finger = null;
    if (type === 'pointerup') command.release();
    else command.close();
  }, { signal });
  activeCommand = command;
  reset.dispose = () => {
    if (signal.aborted) return;
    try { reset(); }
    finally {
      controller.abort();
      menu.remove();
      if (activeCommand === command) activeCommand = makeCommand();
    }
  };
  return reset;
}
