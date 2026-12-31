// 정본: [주행 입력](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 앱이 `lq:key` 로 알리는 외장 키를 보통의 키 사건으로 바꾼다. 게임은 브라우저와 앱의 키를 같은 코드로 듣는다.
//   detail: { code, down } 은 누름과 뗌, { cancel: true } 는 모두 놓음이다(ios/native/Keyboard.mm).
// 웹 화면이 같은 키를 스스로 알리는 때도 있다. 누름마다 어느 길로 왔는지 적어 두고, 뒤에 온 짝은 흘려보낸다.
import { keyDefaults } from './key-defaults.js';
import { typing } from '../../../game-map/src/shared/typing.js';

/** 앱에서 받는 키와 그 `key` 값. 나머지는 버린다. */
const names = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyQ: 'q', KeyR: 'r', KeyH: 'h',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Tab: 'Tab', Escape: 'Escape', Enter: 'Enter', Space: ' ',
  Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5', ShiftLeft: 'Shift', ShiftRight: 'Shift',
};
// 누른 뒤 짝을 기다리는 시간, 초점을 잃은 뒤 이미 떠난 짝만 기다리는 시간, 쥔 키가 되풀이되기까지와 그 뒤의 간격(ms).
const twin = 500, settle = 120, wait = 500, pace = 90;

/** `page` 의 다른 키 처리보다 먼저 불러야 짝을 걸러 낸다. */
export function hardwareKeys(page, document) {
  // 누름 하나는 { until(짝을 받는 때까지), by(먼저 온 길), from(온 길들), ended, prevented, target } 이다. `held` 는 길마다 지금 쥔 누름이다.
  const presses = new Map(), held = { page: new Map(), app: new Map() }, defaults = keyDefaults(document);
  let telling = false, timer;
  const focused = () => document.activeElement ?? document.body;
  const shift = () => held.app.has('ShiftLeft') || held.app.has('ShiftRight');

  function tell(type, code, target, repeat = false) {
    telling = true;
    try {
      return target.dispatchEvent(new KeyboardEvent(type, {
        code, key: names[code], repeat, shiftKey: shift(),
        bubbles: true, cancelable: true, composed: true,
      }));
    } finally { telling = false; }
  }
  /** 누름을 적는다. 다른 길로 먼저 온 짝이 있으면 거기에 잇고 `fresh` 를 끈다. */
  function join(code, from) {
    const now = performance.now(), before = held[from].get(code), all = presses.get(code) ?? [];
    // 같은 길에서 새로 눌렀으면 앞서 떼는 신호를 놓친 것이다.
    if (before) before.ended = true;
    const recent = all.filter(each => now < each.until);
    let press = recent.find(each => !each.from.includes(from));
    const fresh = !press;
    if (fresh) {
      // 다른 길에서 뗀 신호를 놓친 누름도 여기서 끝낸다. 남겨 두면 다음 누름을 그 짝으로 잘못 본다.
      for (const each of all) each.ended = true;
      recent.push(press = { until: now + twin, by: from, from: [], ended: false, prevented: false, target: undefined });
    }
    press.from.push(from);
    presses.set(code, recent);
    held[from].set(code, press);
    return { press, fresh };
  }

  // 웹 화면이 스스로 알린 키. 짝이 아니면 손대지 않는다.
  function pageDown(event) {
    const { code } = event;
    if (telling || !Object.hasOwn(names, code) || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    let press, copy;
    if (event.repeat) {
      const live = held.app.get(code);
      // 앱이 알린 누름을 쥔 동안 웹 화면이 키를 받기 시작했다.
      if (live && !held.page.has(code)) { live.from.push('page'); held.page.set(code, live); }
      press = held.page.get(code);
      copy = press?.ended;
    } else {
      const joined = join(code, 'page');
      press = joined.press;
      copy = !joined.fresh;
    }
    if (!copy) return;
    event.stopImmediatePropagation();
    if (press.prevented) event.preventDefault();
  }
  function pageUp(event) {
    if (telling) return;
    // macOS 는 Cmd 를 누른 동안 뗀 키를 알리지 않는다.
    if (event.key === 'Meta') {
      for (const press of held.page.values()) if (!press.from.includes('app')) press.ended = true;
      held.page.clear();
    }
    const press = held.page.get(event.code);
    if (!press) return;
    held.page.delete(event.code);
    if (!press.ended) { press.ended = true; return; }
    event.stopImmediatePropagation();
    // 앱의 누름으로 이미 단추를 눌렀다. 브라우저가 한 번 더 누르지 않게 한다.
    if (press.by === 'app') event.preventDefault();
  }

  /** 쥔 키를 되풀이한다. 웹 화면도 그 키를 알리면 그쪽의 되풀이를 쓴다. */
  function again(code, press, after) {
    timer = setTimeout(() => {
      const target = focused();
      if (press.ended || press.from.includes('page') || typing(target)) return;
      if (tell('keydown', code, target, true)) defaults.down(code, target, { shift: shift(), repeat: true });
      if (!press.ended) again(code, press, pace);
    }, after);
  }
  function appDown(code) {
    const target = focused();
    if (typing(target)) return;
    const { press, fresh } = join(code, 'app');
    if (!fresh) return;
    press.target = target;
    // 게임이 쓰지 않은 키만 기본 동작을 대신한다. 대신했으면 뒤에 오는 짝의 기본 동작은 막는다.
    press.prevented = !tell('keydown', code, target) || defaults.down(code, target, { shift: shift() });
    if (names[code] === 'Shift' || press.ended) return;
    clearTimeout(timer);
    again(code, press, wait);
  }
  function appUp(code) {
    const press = held.app.get(code);
    held.app.delete(code);
    if (!press || press.ended) return;
    press.ended = true;
    const target = focused(), open = tell('keyup', code, target);
    if (open && press.by === 'app' && !press.prevented && target === press.target) defaults.up(code, target);
  }
  /**
   * 쥔 키를 모두 놓는다. `say` 는 놓은 것을 `keyup` 으로 알린다. 창을 벗어난 것은 듣는 쪽이 스스로 안다.
   * 앱의 취소(`forget`)는 짝도 버린다. 다시 이은 키보드의 첫 누름이 끊기기 전의 짝으로 묻히지 않는다.
   */
  function letGo({ say = false, forget = false } = {}) {
    clearTimeout(timer);
    const until = performance.now() + settle, at = focused(), target = typing(at) ? document.body : at;
    for (const [code, list] of presses) for (const press of list) {
      press.until = Math.min(press.until, until);
      if (press.ended) continue;
      press.ended = true;
      if (say) tell('keyup', code, target);
    }
    held.page.clear();
    held.app.clear();
    if (forget) presses.clear();
  }

  page.addEventListener('keydown', pageDown, true);
  page.addEventListener('keyup', pageUp, true);
  page.addEventListener('blur', () => letGo());
  page.addEventListener('visibilitychange', () => { if (document.hidden) letGo({ say: true }); });
  page.addEventListener('focusin', event => { if (typing(event.target)) letGo({ say: true }); });
  page.addEventListener('lq:key', ({ detail }) => {
    if (detail?.cancel === true) letGo({ say: true, forget: true });
    else if (Object.hasOwn(names, detail?.code) && typeof detail.down === 'boolean') (detail.down ? appDown : appUp)(detail.code);
  });
}
