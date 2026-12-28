// 정본: [명령 메뉴](../../../../design/BATTLE-CANON.md#명령-메뉴)
// 명령 메뉴의 키: Tab 을 쥐거나 눌러 열고, 방향키로 고르고, Esc 로 멈추고, H 로 기록을 연다.
import { typing } from '../../../../game-mode/src/input/typing.js';

const arrows = {
  ArrowUp: 'up', KeyW: 'up', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
};
const nativeTab = () => document.body.hasAttribute('data-battle-lab') || document.querySelector('#battle-navigation[open], .music-player:not([hidden]) .music-list:not([hidden])');

/** `dragging()` 은 손가락이 명령 단추를 쥐고 있는가다. */
export function commandKeys({ command, hud, sound, archive, hold, dragging, signal }) {
  let tab = false;
  const captured = new Set();
  addEventListener('keydown', event => {
    const { code, repeat } = event;
    if (hud.hidden || document.body.hasAttribute('data-armory')) return; // 무장고는 제 키를 쓴다
    if (typing(event.target)) return; // 글자를 적는 칸은 Tab 과 Esc 도 제가 쓴다
    // 새로 누른 신호가 왔으면 앞서 떼는 신호를 놓친 것이다. 계속 가로채면 그 키로 전차를 몰 수 없다.
    if (!repeat) captured.delete(code);
    if (captured.has(code)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (document.getElementById('battle-navigation')?.open || document.getElementById('map-sound')?.open) return;
    // 멈춤 화면 위에 뜬 결산 판은 제 단추와 Esc 를 스스로 받는다.
    if (document.getElementById('battle-debrief')?.hasAttribute('data-modal')) return;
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
      if (!command.stage && (nativeTab() || event.shiftKey)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!repeat && !dragging()) {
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
  addEventListener('keyup', event => {
    if (captured.delete(event.code)) event.stopImmediatePropagation();
    if (event.code === 'Tab' && tab) { tab = false; command.release(); }
  }, { capture: true, signal });
  return {
    get holding() { return tab; },
    /** 쥔 키를 모두 놓은 것으로 친다. */
    letGo() { tab = false; captured.clear(); },
  };
}
