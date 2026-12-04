import { mapFit, pixelProjection, unprojectDrag } from './projection.js';

export function pixelCamera(canvas, bounds, ground = () => 0) {
  const [x0, z0, x1, z1] = bounds;
  const center = [(x0 + x1) / 2, (z0 + z1) / 2];
  let focus = center;
  let zoom = 1;
  const scale = () => mapFit(bounds, canvas.width, canvas.height) * zoom;
  return {
    snapshot() {
      // High ground is kept in the middle of the picture.
      return { canvas, scale: scale(), project: pixelProjection(canvas.width, canvas.height, focus, scale(), Math.max(0, ground(...focus) - 12)) };
    },
    pan(dx, dy) {
      const ratio = canvas.width / canvas.clientWidth;
      const [x, z] = unprojectDrag(dx * ratio, dy * ratio, scale());
      focus = [Math.max(x0, Math.min(x1, focus[0] - x)), Math.max(z0, Math.min(z1, focus[1] - z))];
    },
    focus(place) { focus = place.point; zoom = Math.max(zoom, 2.25); },
    zoom(factor) { zoom = Math.min(8, Math.max(.65, zoom * factor)); },
    reset() { focus = center; zoom = 1; },
    detailView() { zoom = Math.max(zoom, 3); },
  };
}
