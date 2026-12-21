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

const ownsSlot = tile => tile.slot.tile === tile && !tile.controller.signal.aborted && tile.state !== 'gone';

/** A short retry keeps its place in the fetch limit, including during the opening view.
 * After that, release the fetch capacity until the tile is both wanted and due again. */
export async function fetchTileInputs(tile, { layers, settings, first, wait }) {
  if (!ownsSlot(tile)) return;
  tile.state = 'fetching';
  let bytes;
  for (let again = false; ownsSlot(tile); again = true) {
    try {
      if (!bytes) ({ bytes } = await (!again && first ? first : layers(tile)));
      if (!ownsSlot(tile)) return;
      const entries = await settings.tileSettings(tile.id);
      if (ownsSlot(tile)) return { bytes, entries };
      return;
    } catch (error) {
      if (!ownsSlot(tile)) return;
      // A late sibling of a failed layer must not write into the new attempt's cache.
      if (!bytes && tile.packedLayers) tile.packedLayers = new Map();
      if (again) {
        tile.retryDelay = Math.min(8000, (tile.retryDelay ?? 250) * 2);
        tile.retryAt = performance.now() + tile.retryDelay;
        tile.state = 'failed';
        throw error;
      }
      await wait(tile.controller.signal);
    }
  }
}

/** New and retried tiles share one budget. A retry already owns a slot. */
export function streamRequests(tiles, wanted, limit, open, retry, now = performance.now()) {
  let flying = 0;
  for (const tile of tiles.values()) if (tile.state === 'fetching') flying++;
  for (const id of wanted) {
    if (flying >= limit) break;
    const tile = tiles.get(id);
    if (tile) {
      if (tile.state !== 'failed' || !(now >= tile.retryAt) || !ownsSlot(tile)) continue;
      retry(tile);
      flying++;
    } else if (open(id)) flying++;
  }
}

// Split at grid lines. A road can enter and leave a corner between two samples.
function crossings(cuts, from, to, origin, size) {
  const low = Math.min(from, to), high = Math.max(from, to);
  const first = Math.floor((low - origin) / size) + 1;
  for (let line = origin + first * size; line < high; line += size) {
    cuts.push((line - from) / (to - from));
  }
}

/** The next squares along the actual road, including bends and long segments between vertices. */
export function routeTiles(frame, path, cursor) {
  if (!path?.[cursor]) return [];
  let [x, z] = path[cursor], remaining = frame.size * 1.5;
  let current = frame.at(x, z);
  const result = new Set([current]);
  const half = frame.size / 2, [mx, mz] = frame.middle?.(current) ?? [half, half];
  for (let i = cursor + 1; i < path.length && remaining > 0 && result.size < 4; i++) {
    const [u, v] = path[i], dx = u - x, dz = v - z, length = Math.hypot(dx, dz);
    if (!length) continue;
    const run = Math.min(remaining, length);
    const endX = run === length ? u : x + dx * (run / length), endZ = run === length ? v : z + dz * (run / length);
    const next = frame.at(endX, endZ);
    if (current !== next) {
      const cuts = [0, 1];
      crossings(cuts, x, endX, mx - half, frame.size);
      crossings(cuts, z, endZ, mz - half, frame.size);
      cuts.sort((a, b) => a - b);
      for (let j = 1; j < cuts.length && result.size < 4; j++) {
        if (cuts[j] === cuts[j - 1]) continue;
        const t = (cuts[j - 1] + cuts[j]) / 2;
        result.add(frame.at(x + (endX - x) * t, z + (endZ - z) * t));
      }
      if (result.size < 4) result.add(next);
      current = next;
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
