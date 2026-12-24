// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 큰 지도의 손짓: 밀기, 두 손가락으로 벌리기, 굴리기, 핀 끌기, 길게 누르기, 찍기. 무엇을 바꿀지는 부른 쪽이 정한다.
import { boxOf } from '../../../../game-mode/src/landscape.js';

/** `grab(a, b)` 는 잡은 핀의 번호(-1은 없음), `fixed(i)` 는 옮길 수 없는 핀인가, `held(i)` 는 길게 누름, `carry(i, a, b)` 는 끌어다 놓음, `tap(a, b)` 는 찍음이다. */
export function mapGestures(canvas, view, { pinned, grab, fixed, held, carry, tap, paint }) {
  const pointers = new Map();
  let handX = 0, handY = 0, hover = false, moved, removed = false, dragged = -1, dragPointer, hold;
  function locate(event) {
    const box = boxOf(canvas);
    handX = event.clientX - box.left; handY = event.clientY - box.top;
    hover = handX >= 0 && handX <= view.width && handY >= 0 && handY <= view.height;
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    view.zoomAt(Math.exp(-event.deltaY * .002), event.offsetX, event.offsetY); paint();
  }, { passive: false });
  canvas.addEventListener('pointerleave', () => { hover = false; });
  canvas.addEventListener('contextmenu', event => { if (pinned) event.preventDefault(); });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !view.ready || pointers.size >= 2) return;
    locate(event); canvas.setPointerCapture(event.pointerId);
    moved = pointers.size > 0; removed = false;
    clearTimeout(hold); dragged = pinned && !moved ? grab(handX, handY) : -1;
    if (dragged >= 0 && !fixed(dragged)) {
      dragPointer = event.pointerId;
      hold = setTimeout(() => {
        const pin = dragged;
        dragged = -1; removed = true; held(pin);
      }, 550);
    }
    pointers.set(event.pointerId, [event.clientX, event.clientY, event.clientX, event.clientY]);
  });
  canvas.addEventListener('pointermove', event => {
    locate(event);
    const current = pointers.get(event.pointerId);
    if (!current) return;
    const [a, b, firstX, firstY] = current, dx = event.clientX - a, dy = event.clientY - b;
    if (Math.hypot(event.clientX - firstX, event.clientY - firstY) > 5) moved = true;
    if (!moved || removed) return;
    hover = false; clearTimeout(hold);
    if (dragged >= 0) { if (!fixed(dragged)) paint(); return; }
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(point => point !== current);
      const previous = Math.hypot(a - other[0], b - other[1]);
      const left = event.clientX - event.offsetX, top = event.clientY - event.offsetY;
      if (previous > 2) view.zoomAt(Math.hypot(event.clientX - other[0], event.clientY - other[1]) / previous, (a + other[0]) / 2 - left, (b + other[1]) / 2 - top);
    }
    view.pan(dx, dy, pointers.size);
    current[0] += dx; current[1] += dy;
    paint();
  });
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    clearTimeout(hold);
    if (pointers.size) return;
    const from = dragged; dragged = -1;
    if (removed || event.type !== 'pointerup') { paint(); return; }
    locate(event);
    if (!hover) { paint(); return; }
    if (from >= 0) { if (moved && dragPointer === event.pointerId && !fixed(from)) carry(from, handX, handY); }
    else if (!moved) tap(handX, handY);
  }
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  return {
    get x() { return handX; }, get y() { return handY; }, get hover() { return hover; },
    /** 끌고 있는 핀의 번호. 없으면 -1이다. */
    get carried() { return moved ? dragged : -1; },
    opened() { hover = false; },
    /** 창이 닫히면 쥔 것을 모두 놓는다. */
    letGo() { pointers.clear(); clearTimeout(hold); dragged = -1; hover = false; },
    dispose() { clearTimeout(hold); },
  };
}
