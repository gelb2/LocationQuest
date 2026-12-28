// 정본: [주행 입력](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 만들어 보낸 키 사건에는 브라우저의 기본 동작이 없다. 게임이 쓰지 않은 키만 여기서 대신한다(hardware-keys.js).
const stops = 'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable=false]), [tabindex]';
const slides = { ArrowUp: 'stepUp', ArrowRight: 'stepUp', ArrowDown: 'stepDown', ArrowLeft: 'stepDown' };

const reachable = element => element.tabIndex >= 0 && !element.matches(':disabled') && !element.closest('[hidden], [inert]')
  && element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';

export function keyDefaults(document) {
  const modal = target => target.closest?.('dialog:modal') ?? [...document.querySelectorAll('dialog:modal')].at(-1);

  /** 열린 창이나 기록 안에서, 없으면 페이지에서 다음 자리로 초점을 옮긴다. */
  function move(target, back) {
    const root = modal(target) ?? document.querySelector('#argos-archive:not([hidden])') ?? document;
    const all = [...root.querySelectorAll(stops)].filter(reachable), at = all.indexOf(target);
    if (!all.length) return false;
    // 초점이 목록 밖에 있으면 문서에서 그 앞이나 뒤에 있는 것부터다(2 는 앞, 4 는 뒤).
    const next = at >= 0 ? at + (back ? -1 : 1)
      : back ? all.findLastIndex(each => target.compareDocumentPosition(each) & 2) : Math.max(0, all.findIndex(each => target.compareDocumentPosition(each) & 4));
    all[(next + all.length) % all.length].focus({ focusVisible: true });
    return true;
  }
  function slide(range, step) {
    const before = range.value;
    range[step]();
    if (range.value !== before) for (const type of ['input', 'change']) range.dispatchEvent(new Event(type, { bubbles: true }));
    return true;
  }
  return {
    /** 누를 때의 동작. 했으면 참이다. 쥔 채 되풀이되는 것은 초점과 막대뿐이다. */
    down(code, target, { shift = false, repeat = false } = {}) {
      if (code === 'Tab') return move(target, shift);
      if (slides[code]) return Boolean(target.matches?.('input[type=range]')) && slide(target, slides[code]);
      if (repeat) return false;
      if (code === 'Enter') {
        const control = target.closest?.('button, a[href], summary');
        control?.click();
        return Boolean(control);
      }
      const dialog = code === 'Escape' && modal(target);
      if (!dialog) return false;
      if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
      return true;
    },
    /** 브라우저처럼 스페이스는 뗄 때 단추를 누른다. */
    up(code, target) { if (code === 'Space') target.closest?.('button, summary')?.click(); },
  };
}
