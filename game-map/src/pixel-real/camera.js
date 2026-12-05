import { pixelProjection, steps, stepFor } from './projection.js';

const near = steps.indexOf(1.2), close = steps.indexOf(.6);

/** Where the picture looks. It moves by whole steps, so a pixel keeps its size at every zoom. */
export function pixelCamera(canvas, bounds, ground = () => 0, shown = bounds) {
  const [x0, z0, x1, z1] = bounds, center = [(shown[0] + shown[2]) / 2, (shown[1] + shown[3]) / 2];
  let focus = center, step;
  const at = () => step ?? stepFor(shown, canvas.width, canvas.height);
  return {
    snapshot() {
      const metres = steps[at()], project = pixelProjection(metres), [x, y] = project(...focus, ground(...focus));
      const left = x - canvas.width / 2, top = y - canvas.height / 2;
      return { canvas, metres, left, top, project: (px, pz, py = 0) => { const [sx, sy] = project(px, pz, py); return [sx - left, sy - top]; } };
    },
    /** Moves by picture pixels. */
    pan(dx, dy) {
      const metres = steps[at()];
      focus = [Math.max(x0, Math.min(x1, focus[0] - dx * metres)), Math.max(z0, Math.min(z1, focus[1] - dy * metres))];
    },
    focus(place) { focus = place.point; step = Math.max(at(), near); },
    zoom(factor) { step = Math.max(0, Math.min(steps.length - 1, at() + Math.sign(factor - 1))); },
    reset() { focus = center; step = undefined; },
    detailView() { step = Math.max(at(), close); },
  };
}
