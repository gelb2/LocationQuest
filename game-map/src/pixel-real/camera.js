import { pixelProjection, rise, steps, stepFor } from './projection.js';

const near = steps.indexOf(1.2), close = steps.indexOf(.6);

export function openingPlaces(city, region, places) {
  if (city.id !== 'seoul' || !region.featured) return [];
  return places.filter(place => place.point && Object.hasOwn(region.featured, place.ref));
}

/** Where the picture looks. It moves by whole steps, so a pixel keeps its size at every zoom.
 * On the whole city `known` reads the ground of the land that has arrived, or undefined. There a drag keeps the height it began at,
 * so hills and land that arrives later do not push the picture up and down under the finger. */
export function pixelCamera(canvas, bounds, ground = () => 0, shown = bounds, featured = [], known) {
  const [x0, z0, x1, z1] = bounds;
  const middle = values => (Math.min(...values) + Math.max(...values)) / 2;
  const regionCenter = [(shown[0] + shown[2]) / 2, (shown[1] + shown[3]) / 2];
  const centerOf = places => [0, 1].map(axis => middle(places.map(place => place.point[axis])));
  let center = regionCenter;
  let focus, step;
  function at() {
    if (step !== undefined) return step;
    const first = stepFor(shown, canvas.width, canvas.height);
    if (!featured.length) return first;
    const project = pixelProjection(1);
    const scale = canvas.clientWidth / canvas.width || 1;
    // A narrow screen that cannot hold every place holds as many as it can from the head of the list.
    for (let count = featured.length; count > 0; count--) for (let zoom = first; zoom >= 0; zoom--) {
      const metres = steps[zoom], places = featured.slice(0, count), placesCenter = centerOf(places);
      for (const candidate of [regionCenter, regionCenter.map((value, axis) => (value + placesCenter[axis]) / 2), placesCenter]) {
        const [cx, cy] = project(...candidate, ground(...candidate));
        const fits = places.every(place => {
          const [x, y] = project(...place.point, place.baseY);
          // Leave room for the pin and its name, plus rounding at the canvas edge.
          const halfName = (place.title.length * 6 + 14) / scale;
          return Math.abs(x - cx) / metres + halfName <= canvas.width / 2
            && (cy - y) / metres + 24 + 24 / scale <= canvas.height / 2
            && (y - cy) / metres + 8 <= canvas.height / 2;
        });
        if (fits) { center = candidate; return zoom; }
      }
    }
    center = centerOf(featured.slice(0, 1));
    return 0;
  }
  let level, settled;
  /** The height the picture is centred at. A new target takes the height of its own ground, once that has arrived. */
  function levelOf(target) {
    if (!known) return ground(...target);
    const key = target.join();
    if (settled !== key) {
      const y = known(...target);
      level = y ?? ground(...target);
      if (y !== undefined) settled = key;
    }
    return level;
  }
  return {
    /** The ground in the middle of the picture. */
    looking() {
      if (!known) return focus ?? center;
      at();
      const target = focus ?? center, [x, z] = target, north = z - levelOf(target) * rise;
      let y = level;
      for (let pass = 0; pass < 16; pass++) y = (y + ground(x, north + y * rise)) / 2;
      return [x, Math.max(z0, Math.min(z1, north + y * rise))];
    },
    snapshot() {
      const metres = steps[at()], target = focus ?? center, height = levelOf(target), project = pixelProjection(metres), [x, y] = project(...target, height);
      const left = x - canvas.width / 2, top = y - canvas.height / 2;
      return { canvas, metres, left, top, level: height, project: (px, pz, py = 0) => { const [sx, sy] = project(px, pz, py); return [sx - left, sy - top]; } };
    },
    /** Moves by picture pixels. */
    pan(dx, dy) {
      const metres = steps[at()];
      const [x, z] = focus ?? center;
      if (known) levelOf([x, z]);
      focus = [Math.max(x0, Math.min(x1, x - dx * metres)), Math.max(z0, Math.min(z1, z - dy * metres))];
      settled = focus.join();
    },
    focus(place) { focus = place.point; settled = undefined; step = Math.max(at(), near); },
    zoom(factor) { step = Math.max(0, Math.min(steps.length - 1, at() + Math.sign(factor - 1))); },
    reset() { focus = settled = undefined; step = undefined; },
    detailView() { step = Math.max(at(), close); },
  };
}
