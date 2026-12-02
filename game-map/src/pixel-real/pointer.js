export function pixelPointer(canvas, pan, pick) {
  let drag = null;
  const controller = new AbortController();
  const on = (type, handler) => canvas.addEventListener(type, handler, { signal: controller.signal });
  on('pointerdown', event => {
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 };
    canvas.setPointerCapture(event.pointerId);
  });
  on('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.travel += Math.hypot(dx, dy);
    if (drag.travel >= 4) pan(dx, dy);
  });
  on('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.travel < 4) pick(event.clientX, event.clientY);
    drag = null;
  });
  on('pointercancel', () => { drag = null; });
  return () => controller.abort();
}
