// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 메뉴의 단계를 화면에 적는다.
import { useHint } from '../hints.js';
import { iconRef, optionIcon } from '../../shared/icons.js';
import { placeName, say } from '../../shared/copy/index.js';
import { directions, weaponStage } from './model.js';

/** `left()` 는 고른 뒤 닫는 일, `pause(false)` 는 멈춘 전투를 잇는 일이다. */
export function commandPainter({ hud, page: { menu, center, sound, fps, bay, foot }, cells, weapons, halt, button, armory, records, pause, left }) {
  const { body } = document, haltName = halt.querySelector('b');
  let flash, redraw;
  function head(stage) {
    const paused = menu.hasAttribute('data-paused'), held = paused && stage === 2, stopped = paused && stage !== 0;
    hud.toggleAttribute('data-command', stage !== 0);
    hud.toggleAttribute('data-paused', stopped);
    body.toggleAttribute('data-commanding', stage !== 0);
    button.setAttribute('aria-expanded', String(stage !== 0));
    menu.hidden = stage === 0;
    sound.hidden = stage !== 1 && !held;
    foot.hidden = fps.hidden = !held;
    bay.hidden = !armory;
    center.hidden = stage === 1;
    menu.classList.toggle('weapon-mode', stage === weaponStage);
    weapons.list.hidden = stage !== weaponStage;
    button.classList.toggle('active', stage !== 0);
    haltName.textContent = say(haltName.dataset.say = halt.dataset.sayLabel = stopped ? '계속' : '멈춤');
    halt.setAttribute('aria-label', haltName.textContent);
    halt.toggleAttribute('data-stopped', stopped);
    return held;
  }
  function fill(stage, options, current, selected) {
    for (const direction of directions) {
      const cell = cells[direction], option = stage === 1 ? options.get(direction) : options[direction];
      cell.hidden = !option || Boolean(option.available && !option.available());
      if (cell.hidden) continue;
      cell.classList.toggle('active', stage === 3 ? selected === direction : stage === 2 && current === option.value);
      // 만든 코스의 이름은 길 수 있어 칸 안에서 줄을 바꾼다. 그림은 저장소의 길과 같다.
      if (option.own) cell.dataset.own = ''; else if (cell.dataset.own !== undefined) delete cell.dataset.own;
      cell.toggleAttribute('data-records', Boolean(option.records));
      cell.querySelector('use').setAttribute('href', option.own && stage !== 1 ? iconRef('route') : optionIcon(option.label));
      cell.querySelector('b').textContent = placeName(option.label);
      cell.querySelector('small').textContent = placeName(stage === 1 ? option.value() : option.detail ?? '');
    }
  }
  function paint(stage, options, title, current, selected) {
    redraw = () => paint(stage, options, title, current, selected);
    clearTimeout(flash);
    const held = head(stage);
    if (!stage) {
      menu.removeAttribute('data-paused');
      pause(false);
      return;
    }
    if (stage === 3 || stage === weaponStage) useHint('battle-hint-command', records);
    if (stage === weaponStage) { weapons.show(); return; }
    center.textContent = say(held ? '멈춤' : title);
    fill(stage, options, current, selected);
    if (stage === 3) flash = setTimeout(left, 250);
  }
  return { paint, again() { redraw?.(); } };
}
