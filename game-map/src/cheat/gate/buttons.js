// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
// 화면의 단추를 손가락으로 누르듯 누른다. 그 자리에서 맨 위에 보이는 요소에 짚고 떼는 사건을 보내고, 눌러서 바뀌었는지 본다.
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:buttons');
const finger = { pointerId: 7104, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true, cancelable: true };
const find = selector => document.querySelector(selector);
const called = node => node ? node.localName + (node.id ? '#' + node.id : node.getAttribute?.('class') ? '.' + node.getAttribute('class').split(' ')[0] : '') : '화면 밖';

function touch(node, button, clientX, clientY) {
  const at = { ...finger, clientX, clientY };
  // 만든 사건은 브라우저가 아는 손가락이 아니라서 붙잡으면 오류가 난다. 누르는 동안만 붙잡기를 비운다.
  button.setPointerCapture = () => {};
  try {
    node.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }));
    node.dispatchEvent(new PointerEvent('pointerup', { ...at, buttons: 0 }));
    node.dispatchEvent(new PointerEvent('click', { ...at, buttons: 0, detail: 1 }));
  } finally { delete button.setPointerCapture; }
}

/** 지금 손가락으로 누를 수 없는 까닭. 누를 수 있으면 '' 이다. */
export function blocked(button) {
  if (!button) return '단추 없음';
  if (button.disabled) return '꺼진 단추';
  const { left, top, width, height } = button.getBoundingClientRect();
  if (!(width > 0 && height > 0)) return '보이지 않는 단추';
  const over = document.elementFromPoint(left + width / 2, top + height / 2);
  return button.contains(over) ? '' : '가려진 단추(' + called(over) + ')';
}

/** 단추의 가운데를 누른다. `changed()` 는 눌러서 바뀌었는지다. 되면 '' 이고, 안 되면 까닭이다. */
export function press(button, changed) {
  // HUD 를 빼고 재는 구간에는 보이는 단추가 없다. 스킬이 함께 빠지지 않게 바로 부른다.
  if (button && find('#battle-hud')?.style.visibility === 'hidden') { button.click(); return changed() ? '' : '눌러도 그대로'; }
  const why = blocked(button);
  if (why) return why;
  const { left, top, width, height } = button.getBoundingClientRect(), x = left + width / 2, y = top + height / 2, resting = document.body.hasAttribute('data-battle-idle');
  touch(document.elementFromPoint(x, y), button, x, y);
  // 3초 동안 만지지 않아 숨은 단추는 첫 누름에 나타나기만 한다.
  if (resting && !changed()) touch(document.elementFromPoint(x, y) ?? button, button, x, y);
  return changed() ? '' : '눌러도 그대로';
}

/** 여닫는 화면. `open` 과 `shut` 은 누를 단추, `on` 은 열려 있는지다. */
const doors = {
  tools: { open: '#battle-breach .breach-tool', on: () => find('#battle-strikes')?.hidden === false },
  music: { open: '.stage > .music-key', on: () => find('.music-player')?.hidden === false },
  // 고친 길이 없으면 `출발` 은 창만 닫는다(navigation-maps/draft.js).
  map: { open: '#battle-map > button', shut: '#battle-navigation footer > button:last-child', on: () => Boolean(find('#battle-navigation')?.open) },
  pause: { open: '#battle-pause', on: () => Boolean(find('#battle-command')?.hasAttribute('data-paused')) },
  archive: { open: '#battle-command .command-cell[data-direction=left]', shut: '#argos-archive header > button', on: () => find('#argos-archive')?.hidden === false },
};

export function openButtons() {
  /** 화면을 열거나 닫는 단추를 누른다. 되면 '' 이고, 안 되면 까닭이다. */
  function turnDoor(id, wanted) {
    const { open, shut = open, on } = doors[id];
    if (on() === wanted) return wanted ? '이미 열려 있음' : '이미 닫혀 있음';
    return press(find(wanted ? open : shut), () => on() === wanted);
  }
  return {
    turnDoor, doorOpen: id => doors[id].on(),
    /** 멈추거나 덮은 화면을 모두 닫는다. 눌러서 닫히지 않으면 바로 부르고, 그래도 남으면 오류를 낸다. 멈춘 전투에는 걸음이 오지 않는다. */
    shutDoors() {
      for (const id of ['archive', 'map', 'pause']) {
        const { open, shut = open, on } = doors[id];
        if (!on()) continue;
        if (turnDoor(id, false)) find(shut)?.click();
        if (on()) throw new Error('닫히지 않은 화면 ' + id);
      }
    },
    /** 표적 단추를 누르면 바뀔 적이 있는지. */
    get otherTarget() { return Boolean(field.targetLock?.canSwitch); },
    get target() { return late.mainTarget; },
    /** 표적 단추를 누른다. 표적은 다음 걸음에 바뀐다. */
    nextTarget() {
      let heard = false;
      const listen = () => { heard = true; };
      addEventListener('lq:next-target', listen);
      try { return press(find('#fire-pad [data-touch=target]'), () => heard); } finally { removeEventListener('lq:next-target', listen); }
    },
    /** 건카메라가 적을 비추고 있는지. 주소에 debug 가 있을 때만 안다(gun-camera/trace.js). */
    get gunCamera() { return Boolean(field.gun?.shown); },
  };
}
