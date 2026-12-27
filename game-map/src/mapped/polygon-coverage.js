// 강과 큰 도로의 외곽은 꼭짓점이 수천 개다. 같은 외곽을 다시 물으면 변을 남북으로 나눈 띠에 담아, 점의 띠에 걸친 변만 센다.
const manyCorners = 128, bandsOf = new WeakMap();

function bandsFor(ring) {
  const known = bandsOf.get(ring);
  if (known?.corners === ring.length) {
    if (!known.starts && ++known.asked > 3) fillBands(known, ring);
    return known.starts && known;
  }
  bandsOf.set(ring, { corners: ring.length, asked: 1 });
}

function fillBands(bands, ring) {
  let north = Infinity, south = -Infinity;
  for (let i = 0; i < ring.length; i++) { north = Math.min(north, ring[i][1]); south = Math.max(south, ring[i][1]); }
  const count = Math.min(1024, ring.length >> 2), step = (south - north) / count || 1, starts = new Uint32Array(count + 1);
  const band = z => Math.min(count - 1, Math.floor((z - north) / step));
  const each = visit => {
    for (let i = 1; i < ring.length; i++) {
      const p = ring[i - 1][1], q = ring[i][1], last = band(Math.max(p, q));
      for (let at = band(Math.min(p, q)); at <= last; at++) visit(at, i);
    }
  };
  each(at => { starts[at + 1]++; });
  for (let i = 0; i < count; i++) starts[i + 1] += starts[i];
  const edges = new Uint32Array(starts[count]), next = starts.slice(0, count);
  each((at, i) => { edges[next[at]++] = i; });
  Object.assign(bands, { north, south, band, starts, edges });
}

function insideBands(x, z, ring, { north, south, band, starts, edges }) {
  if (!(z >= north && z <= south)) return false;
  let inside = false;
  const at = band(z);
  for (let k = starts[at]; k < starts[at + 1]; k++) {
    const a = ring[edges[k] - 1], b = ring[edges[k]], az = a[1], bz = b[1];
    if ((az > z) !== (bz > z) && x < a[0] + (b[0] - a[0]) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

function insideRing(x, z, ring) {
  const bands = ring.length > manyCorners && bandsFor(ring);
  if (bands) return insideBands(x, z, ring, bands);
  let inside = false;
  for (let i = 1, a = ring[0]; i < ring.length; i++) {
    const b = ring[i], az = a[1], bz = b[1];
    if ((az > z) !== (bz > z) && x < a[0] + (b[0] - a[0]) * (z - az) / (bz - az)) inside = !inside;
    a = b;
  }
  return inside;
}

export const containsPoint = (shape, point) => containsAt(shape, point[0], point[1]);

/** `containsPoint` 와 같다. 점을 배열로 만들지 않고 묻는다. */
export function containsAt({ ring, holes }, x, z) {
  if (!insideRing(x, z, ring)) return false;
  for (let i = 0; i < holes.length; i++) if (insideRing(x, z, holes[i])) return false;
  return true;
}
