// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 지도를 끌고 벌리고 누르는 손짓.

/** `tap(a, b, finger)` 는 끌지 않고 뗀 자리와 손가락으로 눌렀는지다. */
export function mapGestures({ canvas, view, touched, tap }) {
  const pointer = new Map();
  let panned = false;
  canvas.addEventListener('wheel', event => {
    event.preventDefault(); touched();
    view.zoom(Math.exp(-event.deltaY * (event.ctrlKey ? .01 : .002)), event.offsetX, event.offsetY);
  }, { passive: false });
  canvas.onpointerdown = event => {
    if (event.button !== 0) return;
    if (!pointer.size) panned = false;
    if (pointer.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    pointer.set(event.pointerId, [event.offsetX, event.offsetY]);
  };
  canvas.onpointermove = event => {
    const previous = pointer.get(event.pointerId);
    if (!previous) return;
    const [a, b] = previous, dx = event.offsetX - a, dy = event.offsetY - b;
    if (!panned && pointer.size === 1 && Math.hypot(dx, dy) < 5) return;
    panned = true;
    if (pointer.size === 2) {
      const other = [...pointer.values()].find(value => value !== previous);
      const distance = Math.hypot(a - other[0], b - other[1]);
      if (distance > 2) view.zoom(Math.hypot(event.offsetX - other[0], event.offsetY - other[1]) / distance, (a + other[0]) / 2, (b + other[1]) / 2);
    } else view.move(dx, dy);
    pointer.set(event.pointerId, [event.offsetX, event.offsetY]);
  };
  canvas.onpointercancel = event => pointer.delete(event.pointerId);
  canvas.onpointerup = event => {
    if (pointer.delete(event.pointerId) && !panned) tap(event.offsetX, event.offsetY, event.pointerType === 'touch');
  };
}
