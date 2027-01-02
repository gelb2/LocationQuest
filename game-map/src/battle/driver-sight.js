// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
// 차가 보는 둘레: 가까운 차, 막아선 전차와 잔해, 끊긴 다리, 분리대와 담. 길 앞의 간격과 한 자리의 위험을 답한다.
import { apartFloors } from '../../../game-mode/src/enemies/floors.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { headX, headZ } from './driver-car.js';
import { along } from './driver-lanes.js';
import { rules } from './driving.js';
import { clearedKey } from './ground.js';

const { abs, floor, hypot, max, min } = Math;

export function driverSight() {
  let blocks = [];
  const cell = 8, cells = new Map(), keyOf = (x, z) => floor(x / cell) * 65536 + floor(z / cell);
  function chart(list) {
    for (const group of cells.values()) group.length = 0;
    for (const c of list) { const key = keyOf(c.x, c.z); let group = cells.get(key); if (!group) cells.set(key, group = []); group.push(c); }
  }
  function* carsNear(x, z, reach) {
    for (let u = floor((x - reach) / cell); u <= floor((x + reach) / cell); u++) for (let v = floor((z - reach) / cell); v <= floor((z + reach) / cell); v++) { const group = cells.get(u * 65536 + v); if (group) yield* group; }
  }
  /** 끊긴 다리와 아직 남은 잔해. */
  function ruined(x, z) {
    for (const b of field.cellOf(x, z)) {
      if (b.state === 'intact') continue;
      if (b.isDeck ? field.gap(b, x, z) < 1.5 : b.rubbleMesh && field.gap(b, x, z) < .6 && !b.cleared?.has(clearedKey(x, z))) return true;
    }
    return false;
  }
  // 중앙분리대·울타리·담. 조각마다 8m 칸에 선분을 나눠 담는다.
  const barred = new Map();
  function fence(tile) {
    const [ox, oz] = tile.offset, keys = [];
    for (const { role, path } of tile.data.street.fences) {
      if (role === 'weir' || !path) continue;
      for (let i = 1; i < path.length; i++) {
        const line = [path[i - 1][0] + ox, path[i - 1][1] + oz, path[i][0] + ox, path[i][1] + oz], n = Math.ceil(hypot(line[2] - line[0], line[3] - line[1]) / 3), seen = new Set();
        for (let k = 0; k <= n; k++) for (const [u, v] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) seen.add(keyOf(line[0] + (line[2] - line[0]) * k / max(1, n) + u, line[1] + (line[3] - line[1]) * k / max(1, n) + v));
        for (const key of seen) { if (!barred.has(key)) barred.set(key, []); barred.get(key).push(line); keys.push([key, line]); }
      }
    }
    return () => { for (const [key, line] of keys) { const list = barred.get(key), at = list.indexOf(line); if (at >= 0) list.splice(at, 1); if (!list.length) barred.delete(key); } };
  }
  /** (ax, az) 에서 (bx, bz) 로 가면 담에 걸리는지. 끝이 담에서 1m 안이어도 걸린 것이다. */
  function shut(ax, az, bx, bz) {
    const ux = bx - ax, uz = bz - az, n = Math.ceil(hypot(ux, uz) / 5);
    for (let k = 0; k <= n; k++) for (const [px, pz, qx, qz] of barred.get(keyOf(ax + ux * k / n, az + uz * k / n)) ?? []) {
      const vx = qx - px, vz = qz - pz, cross = ux * vz - uz * vx, t = ((px - ax) * vz - (pz - az) * vx) / cross, w = ((px - ax) * uz - (pz - az) * ux) / cross;
      if (t >= 0 && t <= 1 && w >= 0 && w <= 1) return true;
      const near = max(0, min(1, ((bx - px) * vx + (bz - pz) * vz) / (vx * vx + vz * vz || 1)));
      if (hypot(bx - px - vx * near, bz - pz - vz * near) < 1) return true;
    }
    return false;
  }
  const ahead = { gap: Infinity, v: 0, block: false, at: undefined };
  /** 길 앞 45m 에서 처음 만나는 것까지의 간격. */
  function look(c) {
    ahead.gap = Infinity; ahead.v = 0; ahead.block = false;
    const hx = headX(c), hz = headZ(c);
    let part = c.part;
    for (let d = 3; d <= rules.sight && c.s + d < c.lane.length + 3; d += 2.5) {
      const [x, z, , hint] = along(c.lane, c.s + d, part);
      part = hint;
      for (const { x: bx, z: bz, r, stand } of blocks) if (hypot(x - bx, z - bz) < r) { ahead.gap = d - 2.3 - (stand - r); ahead.v = 0; ahead.block = true; ahead.at = [bx, bz]; return ahead; }
      for (const o of carsNear(x, z, 3.4)) {
        if (o === c) continue;
        const ohx = headX(o), ohz = headZ(o), dx = x - o.x, dz = z - o.z;
        if (abs(dx * ohx + dz * ohz) > 2.9 || abs(dx * ohz - dz * ohx) > 1.75) continue;
        const same = hx * ohx + hz * ohz;
        // 엇갈리는 길에서는 이름이 앞선 차가 먼저 지나간다.
        if (abs(same) < .75 && o.v > .6 && c.name < o.name) continue;
        if (c.pass > 0 && abs(same) < .75) continue;
        ahead.gap = d - 2.3 - 1.2; ahead.v = max(0, o.v * o.gear * same); ahead.at = [o.x, o.z];
        ahead.block = o.state !== 'drive';
        return ahead;
      }
      if (ruined(x, z)) { ahead.gap = d - 4; ahead.block = true; ahead.at = [x, z]; return ahead; }
    }
    return ahead;
  }
  /** 이 자리에 서면 얼마나 위험한가(0~1). */
  function danger(c, x, z) {
    if (!field.ready2(x, z) || field.water(x, z) === 1 && !field.deckAt(x, z)) return 1;
    for (const b of field.cellOf(x, z)) if (!b.isDeck && !b.over && b.state === 'intact' && field.gap(b, x, z) < 1.2) return 1;
    if (ruined(x, z)) return 1;
    let worst = 0;
    if (c.state !== 'charge') { const d = hypot(x - tankRoot.position.x, z - tankRoot.position.z); worst = d < 10 ? 1 : d < 17 ? (17 - d) / 9 : 0; }
    for (const { x: bx, z: bz, body } of blocks) if (body) { const d = hypot(x - bx, z - bz); if (d < body) return 1; if (d < body + 2) worst = max(worst, .5); }
    for (const o of carsNear(x, z, 4)) if (o !== c) { const d = hypot(x - o.x, z - o.z); if (d < 3) worst = max(worst, .9); else if (d < 4.2) worst = max(worst, .4); }
    return worst;
  }
  return {
    fence, shut, look, danger,
    /** 이번 걸음에 달리는 차와 길을 막은 것을 적는다. */
    watch(cars, standing) { chart(cars); blocks = standing; },
    /** 적이나 호위전차에 밟혔는지. */
    trodden: c => blocks.some(b => b.enemy && hypot(b.x - c.x, b.z - c.z) < 2.9 && !apartFloors(b.y, c.y)),
  };
}
