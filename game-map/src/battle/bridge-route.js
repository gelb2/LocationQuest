// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { containsAt } from '../mapped/polygon-coverage.js';
import { underDeck } from './deck-gap.js';

// 도로망은 평면이고 한강 진입로의 상판은 공용 지도가 가진 연속 단면이다.
// 평행한 차선 사이에 놓인 길 점을 그대로 따라가면 다리 아래로 지나간다.
// 긴 직선 위에도 주행점을 둔다. 차도 양쪽 끝이 맞아도 중간에서 다리를 벗어날 수 있다.
export function sampleLeg(path) {
  if (path.length < 2) return path;
  const points = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1], [u, v] = path[i];
    const n = Math.ceil(Math.hypot(u - x, v - z) / 32);
    for (let j = 1; j < n; j++) points.push([x + (u - x) * j / n, z + (v - z) * j / n]);
    points.push(path[i]);
  }
  return points;
}

/** 달리는 상판이 한 걸음 사이에 달라지는 높이. 비탈 12%에서 앞 궤도까지의 4.45m가 0.53m다. */
const sameDeck = .6;
/** 차체 밑의 상판을 고를 때 물을 높이. 높이 `deckY` 의 상판을 달리고 있으면 그 상판이 이어지는 동안 더 높은 상판을 보지 않는다.
 * 2m 안의 가장 높은 상판을 고르면 옆을 겹쳐 지나는 고가로 올라탔다가 고가가 갈라지는 곳에서 떨어진다. 상판이 끊기면 `free` 에서 다시 고른다. */
export function deckReach(field, p, deckY, free = p.y) {
  const low = deckY + sameDeck - underDeck;
  return Math.abs(p.y - deckY) < 1.2 && field.deckAt(p.x, p.z, low) && field.deckTop > deckY - sameDeck ? low : free;
}

// 다리와 고가의 가장자리에 걸친 한 접점이 물 밑이나 아래 차로의 높이를 읽어도 전차 가운데가 선 상판 `span` 을 기준으로 높이와 기울기를 잰다.
// 가운데가 상판을 벗어나거나 상판이 무너지면 `span` 이 없어 읽은 높이 그대로다.
export function supportedHeight(span, x, z, sample, seat) {
  if (!span || sample >= seat - 1.2) return sample;
  return span.topAt ? span.topAt(x, z) : span.deckY;
}

/** 외곽선에서 길이 방향 `dir` 의 `sign` 쪽으로 `at` 까지만 남긴다. */
function cropped(ring, [ux, uz], at, sign) {
  const kept = [], far = ([x, z]) => (x * ux + z * uz - at) * sign;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = far(ring[j]), b = far(ring[i]);
    if (a * b < 0) { const t = a / (a - b); kept.push([ring[j][0] + (ring[i][0] - ring[j][0]) * t, ring[j][1] + (ring[i][1] - ring[j][1]) * t]); }
    if (b <= 0) kept.push(ring[i]);
  }
  return kept;
}
/** 무너진 다리 칸에서 전차가 지나지 못하는 구간의 외곽선. 상판은 물가의 길 위까지 덮여 있어, 무너져도 땅이 받치는 끝은 지나간다. 지나지 못할 곳이 없으면 null 이다. */
export function sunkRing(b, { land, water }) {
  const [ux, uz] = b.dir;
  let low = Infinity, high = -Infinity, left = Infinity, right = -Infinity;
  for (const [x, z] of b.ring) {
    const along = x * ux + z * uz, off = z * ux - x * uz;
    low = Math.min(low, along); high = Math.max(high, along); left = Math.min(left, off); right = Math.max(right, off);
  }
  let from = Infinity, to = -Infinity;
  const across = Math.max(2, Math.ceil((right - left) / 4));
  for (let along = low + .5; along < high; along++) for (let i = 0; i <= across; i++) {
    const off = left + (right - left) * i / across, x = along * ux - off * uz, z = along * uz + off * ux;
    if (!containsAt(b, x, z) || !(water(x, z) === 1 || (b.topAt ? b.topAt(x, z) : b.deckY) - land(x, z) > underDeck)) continue;
    from = Math.min(from, along); to = Math.max(to, along);
  }
  if (from > to) return null;
  // 물가 1m까지는 궤도가 걸친다.
  return cropped(cropped(b.ring, b.dir, to + 1, 1), b.dir, from - 1, -1);
}

const edges = new Float64Array(64);
// 진행 방향의 수직선을 공용 지도의 교량 외곽과 교차시켜 실제 폭 안에서 중심을 찾는다.
// 상·하행이 갈라진 다리는 외곽 하나에 갈래가 둘이다. 합친 폭의 가운데는 갈래 사이의 물이므로 길에 가장 가까운 갈래만 잰다.
function acrossDeck(span, x, z, dx, dz) {
  if (!span.deck || Math.abs(dx * span.dir[0] + dz * span.dir[1]) < .9) return;
  let count = 0;
  for (let i = 1; i < span.ring.length && count < edges.length; i++) {
    const [ax, az] = span.ring[i - 1], [bx, bz] = span.ring[i];
    const a = (ax - x) * dx + (az - z) * dz, b = (bx - x) * dx + (bz - z) * dz;
    if ((a < 0) === (b < 0)) continue;
    const t = a / (a - b), side = (ax + (bx - ax) * t - x) * dz - (az + (bz - az) * t - z) * dx;
    let at = count++;
    for (; at && edges[at - 1] > side; at--) edges[at] = edges[at - 1];
    edges[at] = side;
  }
  let middle, nearest = Infinity;
  for (let i = 0; i + 1 < count; i += 2) {
    const low = edges[i], high = edges[i + 1], away = Math.max(low, -high, 0);
    if (high - low < 5 || high - low > 65 || away >= nearest) continue;
    nearest = away;
    middle = (low + high) / 2;
  }
  if (middle === undefined) return;
  return [x + dz * middle, z - dx * middle];
}

function overRiver(path, cursor, field) {
  let [x, z] = path[cursor], distance = 0, sample = 0;
  for (let i = cursor + 1; i < path.length && distance < 300; i++) {
    const [a, b] = path[i], length = Math.hypot(a - x, b - z);
    if (!length) continue;
    for (; sample <= distance + length && sample <= 300; sample += 24) {
      const fraction = (sample - distance) / length;
      const u = x + (a - x) * fraction, v = z + (b - z) * fraction;
      if (field.hanAt(u, v)) return true;
    }
    distance += length;
    x = a; z = b;
  }
  return false;
}

/** 점에서 외곽선까지의 거리. */
function insideBy(ring, x, z) {
  let least = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], dx = ring[i][0] - ax, dz = ring[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return least;
}
const foot = [0, 0];
/** (x, z) 를 덮는 고가 가운데 `test(높이, 가운데 선까지의 거리, 고가의 방향)` 을 지나는 것이 있는지. 있으면 `foot` 에 가운데 선 위의 자리를 적는다. */
function underViaduct(field, x, z, test) {
  for (const span of field.cellOf(x, z)) {
    if (!span.isDeck || !span.rows || span.bridge?.strip?.rail || span.state !== 'intact') continue;
    for (let i = 1; i < span.rows.length; i++) {
      const a = span.rows[i - 1], b = span.rows[i], ax = (a.l[0] + a.r[0]) / 2, az = (a.l[1] + a.r[1]) / 2;
      const vx = (b.l[0] + b.r[0]) / 2 - ax, vz = (b.l[1] + b.r[1]) / 2 - az, size = Math.hypot(vx, vz), t = ((x - ax) * vx + (z - az) * vz) / (size * size);
      if (!(size > .1 && t >= -.01 && t <= 1.01)) continue;
      const off = Math.abs((x - ax) * vz - (z - az) * vx) / size;
      if (off <= Math.hypot(a.l[0] - a.r[0], a.l[1] - a.r[1]) / 2 && test(a.y + (b.y - a.y) * t, off, vx / size, vz / size)) { foot[0] = ax + vx * t; foot[1] = az + vz * t; return true; }
    }
  }
  return false;
}
export function bridgePoint(path, cursor, vehicle, field) {
  if (cursor + 1 >= path.length) return;
  const [x, z] = path[cursor], [u, v] = path[cursor + 1];
  const length = Math.hypot(u - x, v - z);
  if (length < .5 || !(field.hanAt(vehicle.x, vehicle.z) || overRiver(path, cursor, field))) return;
  const dx = (u - x) / length, dz = (v - z) / length;
  // 길이 고가의 가운데 선을 따라가는지. 성수대교 북쪽의 이음은 굽은 언주로 고가의 가운데에서 3.3m까지 벗어난다.
  const follows = () => underViaduct(field, x, z, (y, off, ux, uz) => off < 4 && Math.abs(dx * ux + dz * uz) > .99 && Math.abs(y - vehicle.y) <= 2 + Math.hypot(x - vehicle.x, z - vehicle.z) * .09);
  // 큰 다리의 상판 안에 든 점은 그 상판에 둔다. 가장자리에서 5m 안이면 상판의 가운데 쪽으로 옮긴다.
  // 옆에 붙은 연결로로 옮기면 상판과 연결로 사이의 틈 앞에서 선다.
  for (const span of field.cellOf(x, z)) {
    if (!span.isDeck || !span.lasting || span.rows || span.state !== 'intact' || Math.abs(span.deckY - vehicle.y) > 2 + Math.hypot(x - vehicle.x, z - vehicle.z) * .09 || !containsAt(span, x, z)) continue;
    const inside = insideBy(span.ring, x, z);
    if (inside >= 5) return;
    // 길이 다리 위에 겹친 고가의 가운데 선을 따라가면 그 고가의 길이다. 다리로 옮기면 고가 옆으로 벗어나 떨어진다.
    if (follows()) break;
    const p = acrossDeck(span, x, z, dx, dz);
    if (!p) continue;
    // 상판의 가운데나 그 옆 6m(전차 몸통)를 고가가 덮고 있으면 고가로 올라타거나 부딪친다. 가장자리에서 5.5m 안쪽까지만 옮긴다.
    const covered = [0, -6, 6].some(side => underViaduct(field, p[0] + dz * side, p[1] - dx * side, y => y > span.deckY - 1 && y < span.deckY + 10));
    const shift = Math.hypot(p[0] - x, p[1] - z), part = Math.min(1, (covered ? 5.5 - inside : 18) / (shift || 1));
    return [x + (p[0] - x) * part, z + (p[1] - z) * part];
  }
  // 고가를 따라가는 점은 지금 밟은 다리로 당기지 않는다. 당기면 고가가 위로 갈라져 길을 잃는다.
  if (follows()) return [foot[0], foot[1]];
  const on = field.deckAt?.(vehicle.x, vehicle.z, vehicle.y);
  const inspected = new Set();
  let best, score = Infinity;
  function consider(span, px, pz, height, cosine) {
    const shift = Math.hypot(px - x, pz - z);
    if (shift > 18 || Math.abs(dx * (px - x) + dz * (pz - z)) > 4) return;
    const rise = Math.abs(height - vehicle.y);
    if (rise > 2 + Math.hypot(px - vehicle.x, pz - vehicle.z) * .09) return;
    const stays = on && (on.bridge === span.bridge || (on.bridge?.strip && on.bridge.strip.id === span.bridge?.strip?.id));
    const cost = shift + rise + (1 - cosine) * 100 - (stays ? 9 : 0);
    if (cost < score) { score = cost; best = [px, pz]; }
  }
  for (const side of [0, -14, 14]) {
    for (const span of field.cellOf(x + dz * side, z - dx * side)) {
      if (!span.isDeck || !span.lasting || span.bridge?.strip?.rail || span.state !== 'intact' || inspected.has(span)) continue; // 고가 선로는 전차의 길이 아니다
      inspected.add(span);
      if (!span.rows) {
        const p = acrossDeck(span, x, z, dx, dz);
        if (p) consider(span, p[0], p[1], span.deckY, 1);
        continue;
      }
      for (let i = 1; i < span.rows.length; i++) {
        const a = span.rows[i - 1], b = span.rows[i];
        const ax = (a.l[0] + a.r[0]) / 2, az = (a.l[1] + a.r[1]) / 2;
        const vx = (b.l[0] + b.r[0]) / 2 - ax, vz = (b.l[1] + b.r[1]) / 2 - az;
        const size = Math.hypot(vx, vz);
        if (size < .1) continue;
        const cosine = Math.abs(dx * vx + dz * vz) / size;
        if (cosine < .96) continue; // 가로지르는 고가와 나들목의 다른 갈래
        const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (size * size)));
        consider(span, ax + vx * t, az + vz * t, a.y + (b.y - a.y) * t, cosine);
      }
    }
  }
  return best;
}

/** 지나온 길. 같은 자리에서 두 번 막히면 이 길로 되돌아간다. 점은 로딩 때 만든 것을 돌려 쓴다. */
export function drivenTrail(apart = 5, most = 16) {
  const spots = Array.from({ length: most }, () => [0, 0]), back = [];
  let count = 0, end = 0, stuckX = Infinity, stuckZ = Infinity;
  return {
    mark(x, z) {
      const last = spots[(end + most - 1) % most], moved = count ? Math.hypot(x - last[0], z - last[1]) : Infinity;
      if (moved < apart) return;
      // 배치하거나 다시 출발하면 앞의 길과 이어지지 않는다.
      if (moved > apart * 4) count = 0;
      const spot = spots[end];
      spot[0] = x; spot[1] = z;
      end = (end + 1) % most;
      count = Math.min(most, count + 1);
    },
    /** 앞서 막힌 자리에서 12m 안이면 되돌아갈 점을 가까운 것부터 준다. 처음 막힌 자리면 없고, 다시 막혔는데 자취가 짧으면 빈 목록이다. */
    retreat(x, z) {
      const again = Math.hypot(x - stuckX, z - stuckZ) < 12;
      stuckX = x; stuckZ = z;
      if (!again) return undefined;
      back.length = 0;
      if (count < 4) return back;
      for (let i = 1; i <= count; i++) back.push(spots[(end - i + most * 2) % most]);
      count = 0;
      stuckX = stuckZ = Infinity;
      return back;
    },
  };
}

const ways = new Float64Array(24);
/** 되돌아갈 자취가 없을 때 물러날 쪽. `run(yaw)` 는 그쪽으로 물에 빠지지 않고 가는 거리다. 양옆 15도까지 멀리 트인 쪽을 고르고, 비슷하면 가려던 쪽에 가까운 것을 고른다. */
export function clearWay(run, yaw, least = 8) {
  let best = 0, way = null;
  for (let i = 0; i < 24; i++) ways[i] = run(yaw + i * Math.PI / 12);
  for (let i = 0; i < 24; i++) {
    const turn = i * Math.PI / 12, metres = Math.min(ways[i], ways[(i + 23) % 24], ways[(i + 1) % 24]);
    if (metres < least) continue;
    const score = metres + 6 * Math.cos(turn);
    if (way === null || score > best) { best = score; way = yaw + turn; }
  }
  return way;
}

export function avoidBlock(bans, x, z, shore) {
  const near = bans.findIndex(([a, b]) => Math.hypot(x - a, z - b) < 12);
  const radius = near === -1 ? 6 : Math.min(42, bans.splice(near, 1)[0][2] * 2);
  bans.push([x, z, shore ? Math.max(24, radius) : radius]);
  if (bans.length > 4) bans.shift();
}

/** 물이나 장애물 앞에서 들를 길목. 차체보다 `point` 에 가까운 곳만 고른다. 더 먼 길목을 고르면 같은 자리를 오간다. */
export function nearerNode({ at, cost }, point, vehicle) {
  let closest = Math.min(32, Math.hypot(vehicle.x - point[0], vehicle.z - point[1])), best = -1;
  for (let i = 0; i < cost.length; i++) {
    if (cost[i] > 180 || cost[i] < 12) continue;
    const d = Math.hypot(at[i * 3] - point[0], at[i * 3 + 1] - point[1]);
    if (d < closest) { best = i; closest = d; }
  }
  return best;
}
