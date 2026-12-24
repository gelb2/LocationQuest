// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
export const idleDelay = 3000;
export function shouldHide(elapsed, manual, pressed, hover, open, focus) {
  return elapsed >= idleDelay && !manual && !pressed && !hover && !open && !focus;
}

const battleControls = '#fire-pad button, #battle-breach button, .music-key, .music-player, #timeline, #mode-switch';
export function mountIdle({
  hud = document.getElementById('battle-hud'), attribute = 'data-battle-idle', controls = battleControls,
  zones = controls + ', #stick-zone, #lab.open, [data-battle-lab] .hud-top', open: otherOpen = () => false,
} = {}) {
  const body = document.body;
  const controller = new AbortController(), { signal } = controller;
  const keys = new Set(), pointers = new Set(), swallowed = new Map();
  let last, timer, manual = false, hover = false, hidden = false, ready = false;
  const over = node => node?.closest?.(zones);
  const open = () => otherOpen() || hud.hasAttribute('data-command') || body.hasAttribute('data-battle-lab')
    || Boolean(document.querySelector('.music-player:not([hidden]) .music-list:not([hidden])'));
  function check() {
    timer = undefined;
    if (!ready) return;
    const elapsed = performance.now() - last;
    if (elapsed < idleDelay) {
      timer = setTimeout(check, idleDelay - elapsed);
    } else if (shouldHide(elapsed, manual, keys.size || pointers.size, hover, open(), Boolean(over(document.activeElement)))) {
      body.setAttribute(attribute, '');
      hidden = true;
    }
  }
  function wake() {
    if (!ready) return;
    last = performance.now();
    if (hidden) { hidden = false; body.removeAttribute(attribute); }
    timer ??= setTimeout(check, idleDelay);
  }
  function changed() { if (timer === undefined && !hidden) wake(); }
  const observer = new MutationObserver(changed);
  observer.observe(body, { attributes: true, attributeFilter: ['data-battle-lab', 'data-battle', 'data-boot'] });
  observer.observe(hud, { attributes: true, attributeFilter: ['data-command', 'hidden'] });
  observer.observe(document.querySelector('.stage'), { subtree: true, attributes: true, attributeFilter: ['hidden'] });

  // 탐색과 전투가 같은 창을 쓴다. 숨긴 조작판에는 다른 화면의 키나 포인터를 남기지 않는다.
  const listen = (type, handle, capture = true) => addEventListener(type, event => {
    if (ready) handle(event);
  }, { capture, signal });
  listen('pointerdown', event => {
    swallowed.delete(event.pointerId);
    const control = event.target.closest?.(controls);
    // 영상 칸이 있는 플레이어는 숨지 않아 첫 누름을 삼키지 않는다.
    if (hidden && event.pointerType === 'touch' && control && control.dataset?.video === undefined && !control.classList.contains('target-ready')) {
      swallowed.set(event.pointerId, control);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    pointers.add(event.pointerId);
    wake();
  });
  listen('click', event => {
    if (!event.detail) return;
    const control = swallowed.get(event.pointerId);
    if (control?.contains(event.target)) {
      swallowed.delete(event.pointerId);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });
  for (const type of ['pointerup', 'pointercancel']) listen(type, event => {
    pointers.delete(event.pointerId);
    if (type === 'pointercancel') swallowed.delete(event.pointerId);
    wake();
  });
  listen('pointerover', event => {
    if (event.pointerType === 'touch') return;
    hover = Boolean(over(event.target));
    if (hover) wake();
  });
  listen('pointerout', event => {
    if (event.pointerType === 'touch' || !hover || over(event.relatedTarget)) return;
    hover = false; wake();
  });
  listen('keydown', event => { keys.add(event.code); wake(); });
  listen('keyup', event => { keys.delete(event.code); wake(); });
  for (const type of ['pointermove', 'wheel', 'focusin', 'focusout']) addEventListener(type, wake, { capture: true, passive: true, signal });
  listen('blur', () => { hover = false; pointers.clear(); keys.clear(); swallowed.clear(); wake(); }, false);
  function stop() {
    ready = false;
    clearTimeout(timer);
    timer = undefined;
    hover = hidden = false;
    keys.clear(); pointers.clear(); swallowed.clear();
    body.removeAttribute(attribute);
  }
  return {
    wake,
    start() { if (!signal.aborted) { ready = true; wake(); } },
    stop,
    dispose() {
      if (signal.aborted) return;
      controller.abort();
      observer.disconnect();
      stop();
    },
    manual(on) { if (manual !== on) { manual = on; wake(); } },
  };
}
