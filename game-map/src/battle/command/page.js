// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 명령 메뉴의 화면 요소: 제목, 소리·언어·무장고 단추, 네 방향의 칸.
import { chooseMeter, meterChanges, meterChosen } from '../../../../game-mode/src/ui/frame-meter.js';
import { openSoundSettings } from '../../shared/sound-settings.js';
import { languageKeys, say } from '../../shared/copy/index.js';
import { icon } from '../../shared/icons.js';
import { directions } from './model.js';

export function commandPage({ records, armory, signal }) {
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
  const tongue = languageKeys('command-language', signal, records);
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
  return { menu, center, sound, fps, bay, foot };
}

/** 네 방향의 칸을 메뉴에 붙인다. `pick(방향)` 은 칸을 누른 것이다. */
export function directionCells(menu, pick, signal) {
  const cells = {};
  for (const direction of directions) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'command-cell'; cell.dataset.direction = direction;
    cell.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>' + icon('goal') + '<b></b><small></small>';
    cell.addEventListener('click', () => pick(direction), { signal });
    cells[direction] = cell;
    menu.append(cell);
  }
  return cells;
}
