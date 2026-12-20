// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
const directions = ['up', 'right', 'down', 'left'];
const arrows = {
  ArrowUp: 'up', KeyW: 'up', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
};

export function makeCommand(draw = () => {}) {
  const entries = new Map();
  let stage = 0, entry;
  function close() {
    stage = 0; entry = undefined;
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
    release() { if (stage === 1 || stage === 2) close(); },
    direction(direction, repeat = false) {
      if (repeat) return;
      if (stage === 1) {
        entry = entries.get(direction);
        if (!entry) return;
        stage = 2;
        draw(stage, entry.choices, entry.label, entry.value());
      } else if (stage === 2) {
        const choice = entry.choices[direction];
        if (!choice) return;
        stage = 3;
        choice.run();
        draw(stage, entry.choices, entry.label, choice.value, direction);
      }
    },
  };
}

let paint = () => {};
export const command = makeCommand((...args) => paint(...args));

export function mountCommand(field, setTargetMode, targetMode, navigation) {
  const { presets, set, plans } = navigation;
  const hud = document.getElementById('battle-hud');
  const menu = document.createElement('div');
  menu.id = 'battle-command'; menu.hidden = true;
  const center = document.createElement('span');
  center.className = 'command-title';
  menu.append(center);
  const cells = {};
  for (const direction of directions) {
    const cell = document.createElement('div');
    cell.className = 'command-cell'; cell.dataset.direction = direction;
    cell.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg><b></b><small></small>';
    cells[direction] = cell;
    menu.append(cell);
  }
  hud.append(menu);
  const button = document.querySelector('[data-touch=command]');
  const hints = document.getElementById('battle-hints');
  let flash;
  paint = (stage, options, title, current, selected) => {
    clearTimeout(flash);
    hud.toggleAttribute('data-command', stage !== 0);
    menu.hidden = stage === 0;
    button.classList.toggle('active', stage !== 0);
    if (!stage) return;
    hints.hidden = true;
    center.textContent = title;
    for (const direction of directions) {
      const cell = cells[direction], option = stage === 1 ? options.get(direction) : options[direction];
      cell.hidden = !option;
      if (!option) continue;
      cell.classList.toggle('active', stage === 3 ? selected === direction : stage === 2 && current === option.value);
      cell.querySelector('b').textContent = option.label;
      cell.querySelector('small').textContent = stage === 1 ? option.value() : option.detail ?? '';
    }
    if (stage === 3) flash = setTimeout(command.close, 250);
  };
  const choice = (label, value, run) => ({ label, value, run });
  const fires = { up: 'both', right: 'ground', left: 'air' };
  const fireLabels = { both: '전부', ground: '지상', air: '공중' };
  command.add('up', {
    label: '목적지', value: () => plans ? plans.find(plan => plan.id === navigation.activePlan)?.label ?? '신림동' : field.navigation.stops.at(-1)?.name ?? '',
    choices: plans ? {
      ...Object.fromEntries(plans.map((plan, i) => [directions[i], choice(plan.label, plan.label, () => navigation.follow(plan))])),
      left: choice('큰 지도', '큰 지도', navigation.open),
    } : Object.fromEntries(directions.map((direction, i) => [direction, choice(presets[i].name, presets[i].name, () => set([presets[i]]))])),
  });
  command.add('right', {
    label: '사격', value: () => fireLabels[targetMode()],
    choices: Object.fromEntries(Object.entries(fires).map(([dir, mode]) => [dir, choice(fireLabels[mode], fireLabels[mode], () => setTargetMode(mode))])),
  });
  command.add('down', {
    label: '조종', value: () => field.driveLocked() ? '직접' : '자동',
    choices: {
      up: choice('자동', '자동', () => field.lockDrive(false)),
      down: choice('직접', '직접', () => field.lockDrive(true)),
    },
  });
  const cameraChoices = { up: ['초고도', 'aerial'], left: ['전면', 'hero'], right: ['포수', 'gunner'] };
  command.add('left', {
    label: '시점', value: () => Object.values(cameraChoices).find(([, id]) => document.querySelector(`[data-cam=${id}]`).classList.contains('active'))?.[0] ?? '',
    choices: Object.fromEntries(Object.entries(cameraChoices).map(([dir, [label, id]]) => [
      dir, choice(label, label, () => document.querySelector(`[data-cam=${id}]`).click()),
    ])),
  });

  let tab = false, finger = null, x, y;
  const captured = new Set();
  const nativeTab = () => document.body.hasAttribute('data-battle-lab') || document.querySelector('#battle-navigation[open], .music-player:not([hidden]) .music-list:not([hidden])');
  addEventListener('keydown', event => {
    const { code, repeat } = event;
    if (captured.has(code)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (document.getElementById('battle-navigation')?.open) return;
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    if (code === 'Tab') {
      if (nativeTab()) return;
      event.preventDefault();
      if (!repeat && finger === null) { tab = true; command.open(); }
    } else if (tab && arrows[code]) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!repeat) captured.add(code);
      command.direction(arrows[code], repeat);
    }
  }, true);
  addEventListener('keyup', event => {
    if (captured.delete(event.code)) event.stopImmediatePropagation();
    if (event.code === 'Tab' && tab) { tab = false; command.release(); }
  }, true);
  addEventListener('blur', () => { tab = false; finger = null; captured.clear(); command.close(); });
  button.addEventListener('pointerdown', event => {
    if (finger !== null || tab || event.button !== 0) return;
    event.preventDefault();
    finger = event.pointerId; x = event.clientX; y = event.clientY;
    button.setPointerCapture(finger);
    command.open();
  });
  button.addEventListener('pointermove', event => {
    if (event.pointerId !== finger || command.stage > 2) return;
    const dx = event.clientX - x, dy = event.clientY - y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) <= 48) return;
    x = event.clientX; y = event.clientY;
    command.direction(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, event => {
    if (finger === event.pointerId) { finger = null; command.release(); }
  });
}
