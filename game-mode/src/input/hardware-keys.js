// 정본: [주행 입력](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 앱이 `lq:key` 로 알리는 외장 키를 보통의 키 사건으로 바꾼다. 게임은 브라우저와 앱의 키를 같은 코드로 듣는다.
//   detail: { code, down } 은 누름과 뗌, { cancel: true } 는 모두 놓음이다(ios/native/Keyboard.mm).
// 웹 화면이 같은 키를 스스로 알리는 때도 있다. 누름마다 어느 길로 왔는지 적어 두고, 뒤에 온 짝은 흘려보낸다.

/** 앱에서 받는 키와 그 `key` 값. 나머지는 버린다. */
const names = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyQ: 'q', KeyR: 'r', KeyH: 'h',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Tab: 'Tab', Escape: 'Escape', Enter: 'Enter', Space: ' ',
  Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', ShiftLeft: 'Shift', ShiftRight: 'Shift',
};
/** 글자를 적거나 제 키를 쓰는 칸. 여기에 초점이 있으면 웹 화면이 받은 키만 쓴다. */
const typing = 'textarea, select, iframe, [contenteditable]:not([contenteditable=false]), input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit])';
// 두 길로 온 같은 누름으로 볼 시간, 쥔 키가 되풀이되기까지와 그 뒤의 간격(ms).
const twin = 500, wait = 500, pace = 90;

/** `page` 의 다른 키 처리보다 먼저 불러야 짝을 걸러 낸다. */
export function hardwareKeys(page, document) {
  // 누름 하나는 { at, by(먼저 온 길), from(온 길들), ended, prevented, target } 이다. `held` 는 길마다 지금 쥔 누름이다.
  const presses = new Map(), held = { page: new Map(), app: new Map() };
  let telling = false, timer;
  const focused = () => document.activeElement ?? document.body;

  function tell(type, code, target, repeat = false) {
    telling = true;
    try {
      return target.dispatchEvent(new KeyboardEvent(type, {
        code, key: names[code], repeat, shiftKey: held.app.has('ShiftLeft') || held.app.has('ShiftRight'),
        bubbles: true, cancelable: true, composed: true,
      }));
    } finally { telling = false; }
  }
  /** 누름을 적는다. 다른 길로 먼저 온 짝이 있으면 거기에 잇고 `fresh` 를 끈다. */
  function join(code, from) {
    const now = performance.now(), before = held[from].get(code);
    // 같은 길에서 새로 눌렀으면 앞서 떼는 신호를 놓친 것이다.
    if (before) before.ended = true;
    const recent = (presses.get(code) ?? []).filter(each => !each.ended || now - each.at < twin);
    let press = recent.find(each => !each.from.includes(from));
    const fresh = !press;
    if (fresh) recent.push(press = { at: now, by: from, from: [], ended: false, prevented: false, target: undefined });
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

  /** 만든 키 사건에는 브라우저의 기본 동작이 없다. 초점이 있는 단추를 누르고 창을 닫는 것만 대신한다. */
  function act(code, target) {
    if (code === 'Enter') {
      const control = target.closest?.('button, a[href], summary');
      control?.click();
      return Boolean(control);
    }
    if (code !== 'Escape') return false;
    const dialog = target.closest?.('dialog:modal') ?? [...document.querySelectorAll('dialog:modal')].at(-1);
    if (!dialog) return false;
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
    return true;
  }
  /** 쥔 키를 되풀이한다. 웹 화면도 그 키를 알리면 그쪽의 되풀이를 쓴다. */
  function again(code, press, after) {
    timer = setTimeout(() => {
      const target = focused();
      if (press.ended || press.from.includes('page') || target.matches?.(typing)) return;
      tell('keydown', code, target, true);
      again(code, press, pace);
    }, after);
  }
  function appDown(code) {
    const target = focused();
    if (target.matches?.(typing)) return;
    const { press, fresh } = join(code, 'app');
    if (!fresh) return;
    press.target = target;
    press.prevented = !tell('keydown', code, target) || act(code, target);
    if (names[code] === 'Shift') return;
    clearTimeout(timer);
    again(code, press, wait);
  }
  function appUp(code) {
    const press = held.app.get(code);
    held.app.delete(code);
    if (!press || press.ended) return;
    press.ended = true;
    const target = focused(), open = tell('keyup', code, target);
    // 브라우저처럼 스페이스는 뗄 때 단추를 누른다.
    if (code === 'Space' && open && press.by === 'app' && !press.prevented && target === press.target) target.closest?.('button, summary')?.click();
  }
  /** 쥔 키를 모두 놓는다. 창을 벗어난 것은 듣는 쪽이 스스로 알고, 앱의 취소는 `keyup` 으로 알린다. */
  function letGo(say) {
    clearTimeout(timer);
    for (const [code, list] of presses) for (const press of list) {
      if (press.ended) continue;
      press.ended = true;
      if (say) tell('keyup', code, focused());
    }
    held.page.clear();
    held.app.clear();
  }

  page.addEventListener('keydown', pageDown, true);
  page.addEventListener('keyup', pageUp, true);
  page.addEventListener('blur', () => letGo(false));
  page.addEventListener('lq:key', ({ detail }) => {
    if (detail?.cancel === true) letGo(true);
    else if (Object.hasOwn(names, detail?.code) && typeof detail.down === 'boolean') (detail.down ? appDown : appUp)(detail.code);
  });
}
