// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
/** Retain the landing site and the nearby view. Reuse a hidden, distant slot first. */
export function flightSpare(tiles, target, landing, preparing, pinned) {
  let spare, best = -Infinity;
  for (const tile of tiles) {
    if (tile.id === landing || tile.id === preparing || pinned(tile)) continue;
    const distance = Math.hypot(tile.offset[0] - target.x, tile.offset[1] - target.z);
    // A newly requested tile can be outside this frame. Prefer one that already had its turn.
    const score = distance + (tile.state === 'failed' ? 1e6 : tile.flightWarmed && !tile.group.visible ? 1e5 : 0);
    if (score > best) { best = score; spare = tile; }
  }
  return spare;
}

/** The next squares along the actual road, including bends and long segments between vertices. */
export function routeTiles(frame, path, cursor) {
  if (!path?.[cursor]) return [];
  let [x, z] = path[cursor], remaining = frame.size * 1.5;
  const result = new Set([frame.at(x, z)]);
  for (let i = cursor + 1; i < path.length && remaining > 0 && result.size < 4; i++) {
    const [u, v] = path[i], dx = u - x, dz = v - z, length = Math.hypot(dx, dz);
    if (!length) continue;
    const run = Math.min(remaining, length), steps = Math.ceil(run / (frame.size / 8));
    for (let step = 1; step <= steps && result.size < 4; step++) {
      const portion = step === steps && run === length ? 1 : step / steps * (run / length);
      result.add(frame.at(x + dx * portion, z + dz * portion));
    }
    remaining -= run;
    x = u;
    z = v;
  }
  return [...result];
}

// Lower values go first. Finish the shared map under the viewer and on the next road before distant work.
export function streamOrder(tile, klass, target, priority, current, route) {
  const distance = Math.hypot(tile.offset[0] - target.x, tile.offset[1] - target.z);
  let value = distance + klass * 4000;
  if (klass < 2) {
    if (tile.id === priority) value -= 24000;
    else if (tile.id === current) value -= 18000;
    else {
      const index = route.indexOf(tile.id);
      if (index >= 0) value -= 12000 - index * 1200;
    }
  }
  return value;
}

/** When drawing takes most of a frame, reserve short, bounded slices for the next street.
 * A single generator step per slice can otherwise take half a minute to cross a dense block. */
export function roadDeadline(now, until, waiting, approaching) {
  if (!approaching || waiting < 2 || until > now) return until;
  return now + 1.25;
}
