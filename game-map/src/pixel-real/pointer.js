const step = 1.3;
/** 3D 지도의 핀(world-real/markers.js)과 같은 누름이다. 누른 자리에서 8px, 0.6초 안에 떼면 고른다. */
const tapSlop = 8, tapTime = 600;

/** Drags with one finger, picks with a tap, and zooms by whole steps with two fingers or the wheel.
 * A drag starts past the slop of a tap and then takes the whole way from where the finger landed.
 * `zoom` is told where: the cursor, or the middle of the two fingers. */
export function pixelPointer(canvas, pan, pick, zoom = () => {}) {
  const fingers = new Map(), controller = new AbortController();
  let drag = null, spread = 0, wheel = 0;
  const on = (type, handler, options) => canvas.addEventListener(type, handler, { signal: controller.signal, ...options });
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  on('pointerdown', event => {
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    drag = fingers.size === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, main: !event.button, at: performance.now() } : null;
    if (fingers.size === 2) spread = gap();
  });
  on('pointermove', event => {
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) {
      const ratio = gap() / spread;
      if (ratio > step || ratio < 1 / step) {
        const [a, b] = [...fingers.values()];
        zoom(ratio, (a.x + b.x) / 2, (a.y + b.y) / 2);
        spread = gap();
      }
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) <= tapSlop) return;
    Object.assign(drag, { x: event.clientX, y: event.clientY, moved: true });
    pan(dx, dy);
  });
  on('pointerup', event => {
    fingers.delete(event.pointerId);
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && drag.main && performance.now() - drag.at <= tapTime) pick(event.clientX, event.clientY);
    drag = null;
  });
  on('pointercancel', event => { fingers.delete(event.pointerId); drag = null; });
  on('wheel', event => {
    event.preventDefault();
    wheel += event.deltaY;
    if (Math.abs(wheel) < 60) return;
    zoom(wheel < 0 ? step : 1 / step, event.clientX, event.clientY);
    wheel = 0;
  }, { passive: false });
  return () => controller.abort();
}
