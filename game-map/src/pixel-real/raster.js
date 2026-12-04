/** Fills rings given in pixels, row by row. `span` receives the row and the first and last pixel of each run. */
export function fill(rings, width, height, span) {
  let top = height, bottom = 0;
  for (const ring of rings) for (const [, y] of ring) {
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  for (let row = Math.max(0, Math.floor(top)); row < Math.min(height, Math.ceil(bottom) + 1); row++) {
    const cuts = [], middle = row + .5;
    for (const ring of rings) for (let index = 1; index < ring.length; index++) {
      const a = ring[index - 1], b = ring[index];
      if (a[1] > middle !== b[1] > middle) cuts.push(a[0] + (b[0] - a[0]) * (middle - a[1]) / (b[1] - a[1]));
    }
    cuts.sort((a, b) => a - b);
    for (let index = 1; index < cuts.length; index += 2) {
      const from = Math.max(0, Math.ceil(cuts[index - 1] - .5)), to = Math.min(width, Math.ceil(cuts[index] - .5));
      if (to > from) span(row, from, to);
    }
  }
}

/** Visits every pixel of a path given in pixels, with the distance from its start. */
export function trace(path, visit) {
  let run = 0;
  for (let index = 1; index < path.length; index++) {
    const [ax, ay] = path[index - 1], dx = path[index][0] - ax, dy = path[index][1] - ay, count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))) || 1, length = Math.hypot(dx, dy);
    for (let step = 0; step < count; step++) visit(Math.floor(ax + dx * step / count), Math.floor(ay + dy * step / count), run + length * step / count);
    run += length;
  }
}
