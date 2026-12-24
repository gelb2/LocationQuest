// 정본: [민간 차량](../../../game-mode/README.md#민간-차량)
// 민간 차량의 운전. 길 선에 탄 차는 앞차와의 간격으로 속도를 정하고(IDM), 길에서 풀린 차는 방향마다 위험과 관심을 적어 고른다(컨텍스트 스티어링). 우회로는 A* 로 찾는다.
// 1/30초 고정 간격으로 셈하고 난수는 차 번호와 씨앗에서만 뽑아, 같은 씨앗이면 같은 자리에 선다.
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { hooks } from './hooks.js';
import { clearedKey } from './ground.js';
import { findPath, idm, randomOf, rightSide, rules, wrap } from './driving.js';

const { PI, abs, atan2, cos, exp, floor, hypot, max, min, sin, tan } = Math;

export function wireDrivers() {
  const crews = new Map(), gone = hooks.lostCars, wrecks = [], smoking = [];
  const { seed } = field;
  let shocks = [], tick = 0, left = 0, searched = -1, tankSpeed = [0, 0], tankWas, blocks = [];
  const between = (c, [low, high]) => low + c.random() * (high - low);

  /** 길 위의 자리. `c.part` 는 지난번에 찾은 마디다. */
  const spot = [0, 0, 0, 0];
  function along(lane, s, hint) {
    const { marks, points } = lane;
    s = max(0, min(lane.length, s));
    let i = hint;
    while (i < marks.length - 1 && marks[i] < s) i++;
    while (i > 1 && marks[i - 1] > s) i--;
    const [p, q] = [points[i - 1], points[i]], t = (s - marks[i - 1]) / (marks[i] - marks[i - 1] || 1);
    spot[0] = p[0] + (q[0] - p[0]) * t; spot[1] = p[1] + (q[1] - p[1]) * t; spot[2] = p[2] + (q[2] - p[2]) * t; spot[3] = i;
    return spot;
  }
  /** 길에서 가장 가까운 자리까지의 거리와 그 자리. */
  function nearest(lane, x, z) {
    let best = [Infinity, 0];
    for (let i = 1; i < lane.points.length; i++) {
      const [ax, az] = lane.points[i - 1], dx = lane.points[i][0] - ax, dz = lane.points[i][1] - az, t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best[0]) best = [d, lane.marks[i - 1] + (lane.marks[i] - lane.marks[i - 1]) * t];
    }
    return best;
  }

  // 전투가 화면에 있는 동안만 운전한다. 투입할 때마다 번호가 하나 오르고, 탐색에서는 지도가 시각으로 차를 옮긴다.
  let shift = 0;
  /** 조각 하나의 차들. 지도의 차(world-real/traffic.js)가 `seconds` 에 있던 자리에서 이어받는다. 씨앗을 고정한 검사는 늘 같은 자리에서 시작한다. */
  function muster({ tile, lanes, routes, cars, kindOf, seconds }) {
    const at = field.seeded ? 0 : seconds;
    return cars.map((car, i) => {
      const name = tile.id + ':' + i, c = { name, tile, kind: kindOf(i), color: car.color, lane: lanes[routes.indexOf(car.route)], s: (car.start + at * car.speed) % car.route.length, want: car.speed, v: car.speed, part: 1, random: randomOf(name, seed), state: 'drive', timer: 0, jam: 0, seen: Infinity, seenV: 0, pass: 0, off: [0, 0, 0], x: 0, z: 0, y: 0, yaw: 0, pitch: 0, steer: 0, gear: 1, gone: gone.get(tile.id)?.has(i), index: i };
      ride(c, 0); c.was = [c.x, c.y, c.z, c.yaw, c.pitch];
      return c;
    });
  }
  const drive = (tile, seconds = 0) => {
    const crew = crewOf(tile);
    crew.seconds = seconds;
    if (crew.shift !== shift) { crew.shift = shift; crew.list = muster(crew); }
    return crew;
  };
  const crewOf = tile => { const known = crews.get(tile.id); return known?.cars === tile.traffic.cars ? known : hire(tile); };
  /** 조각의 길과 울타리를 읽어 둔다. 차는 투입한 뒤 처음 물을 때 태운다. */
  function hire(tile) {
    const { routes, cars, kindOf } = tile.traffic;
    crews.get(tile.id)?.unfence();
    const [ox, oz] = tile.offset, lanes = routes.map(({ points, marks, length }) => ({ points: points.map(p => [p.x + ox, p.z + oz, p.y]), marks, length }));
    lanes.forEach((lane, i) => { lane.back = lanes[i ^ 1]; });
    const crew = { tile, lanes, routes, cars, kindOf, seconds: 0, shift: 0, list: [], unfence: fence(tile) };
    crews.set(tile.id, crew);
    /** 두 걸음 사이의 자리. 사라진 차는 거짓이다. */
    crew.pose = (i, model) => {
      const c = crew.list[i], t = left / rules.step;
      if (c.gone) return false;
      const [x, y, z, yaw, pitch] = c.was;
      model.position.set(x + (c.x - x) * t - ox, y + (c.y - y) * t, z + (c.z - z) * t - oz);
      model.rotation.set(0, yaw + wrap(c.yaw - yaw) * t, pitch + (c.pitch - pitch) * t, 'YZX');
      return true;
    };
    return crew;
  }
  /** 이 차는 다시 나오지 않는다. 조각을 떠났다 돌아와도 같다. */
  function lose(c) { c.gone = true; if (!gone.has(c.tile.id)) gone.set(c.tile.id, new Set()); gone.get(c.tile.id).add(c.index); }

  // 차의 머리 방향은 지도의 차 모형처럼 +x 쪽이 앞이고, 앞은 (cos yaw, -sin yaw) 다.
  const headX = c => cos(c.yaw), headZ = c => -sin(c.yaw);

  // ── 둘레에 무엇이 있나 ──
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

  // ── 움직임 ──
  /** 선에 탄 차를 길 위에 놓는다. 선으로 돌아온 직후의 어긋남은 서서히 없앤다. */
  function ride(c, dt) {
    const [x, z, y, hint] = along(c.lane, c.s, c.part);
    c.part = hint;
    const [ax, az, ay] = along(c.lane, min(c.lane.length, c.s + 1.6), hint), fade = exp(-dt * 1.6);
    c.off[0] *= fade; c.off[1] *= fade; c.off[2] *= fade;
    if (hypot(ax - x, az - z) > .1) { c.yaw = -atan2(az - z, ax - x) + c.off[2]; c.pitch = atan2(ay - y, hypot(ax - x, az - z)); }
    c.x = x + c.off[0]; c.z = z + c.off[1]; c.y = y;
  }
  /** 풀린 차: 앞뒤 바퀴가 있는 차로 움직이고 땅 높이를 따른다. */
  function roll(c, dt, turn, speed) {
    const pull = speed > abs(c.v) ? 5.5 : 9;
    c.steer += max(-2.6 * dt, min(2.6 * dt, turn - c.steer));
    c.v += max(-pull * dt, min(pull * dt, speed - c.v));
    const move = c.v * c.gear * dt;
    c.yaw = wrap(c.yaw + move * tan(c.steer) / rules.axle);
    c.x += headX(c) * move; c.z += headZ(c) * move;
    const h = d => field.height(c.x + headX(c) * d, c.z + headZ(c) * d, c.y + .5), front = h(1.4), rear = h(-1.4), ease = 1 - exp(-dt * 12);
    c.y += ((front + rear) / 2 + .03 - c.y) * ease;
    c.pitch += (atan2(front - rear, 2.8) - c.pitch) * ease;
  }
  const slots = [];
  for (const gear of [1, -1]) for (const turn of [0, PI / 6, -PI / 6, PI / 3, -PI / 3]) slots.push({ gear, turn });
  /** 앞뒤로 갈 수 있는 방향 열 가지의 위험과 관심을 적고, 가장 덜 위험한 것 가운데 관심이 큰 쪽을 고른다. `to` 는 가고 싶은 방향(yaw)이고, `rear` 가 참이면 그쪽으로 뒷걸음한다. */
  function choose(c, to, only, rear) {
    const err = wrap(to - c.yaw - (rear ? PI : 0));
    let best, score = -Infinity;
    for (const slot of slots) {
      const { gear, turn } = slot;
      if (only && gear !== only) continue;
      let wish;
      if (rear) wish = cos(err + turn);
      else if (abs(err) < 1.75) wish = gear > 0 ? cos(err - turn) : only ? cos(turn) : -.4;
      else wish = only && gear < 0 ? cos(wrap(err - PI) - turn) : (turn * err * gear > 0 ? .4 + abs(turn) * .3 : -.2); // 돌아서는 동안: 앞으로는 그쪽으로, 뒤로는 반대로 꺾는다
      if (gear === c.gear) wish += .22;
      const mid = c.yaw + turn * .5 * gear, end = c.yaw + turn * gear, first = 3.4 * gear, then = 3 * gear;
      const x = c.x + cos(mid) * first, z = c.z - sin(mid) * first;
      const x2 = x + cos(end) * then, z2 = z - sin(end) * then, risk = shut(c.x, c.z, x, z) ? 1 : max(danger(c, x, z), .85 * (shut(x, z, x2, z2) ? 1 : danger(c, x2, z2)));
      const value = wish - Math.round(risk * 4) * 2.5;
      if (value > score) { score = value; best = slot; c.risk = risk; }
    }
    c.slot = best;
    // 고른 칸이 목표와 가장 가까운 칸이면 목표 각을 그대로 쓴다.
    c.turnTo = rear ? (abs(err + best.turn) < PI / 11 ? -err : best.turn) : best.gear > 0 && abs(err) < 1.75 && abs(err - best.turn) < PI / 11 ? err : best.turn;
  }
  function steerOn(c, dt, speed) {
    const { gear } = c.slot, sharp = min(1, abs(c.turnTo) / 1.05);
    if (gear !== c.gear) { if (c.v > .25) { roll(c, dt, c.steer, 0); return; } c.gear = gear; c.shifts = (c.shifts ?? 0) + 1; }
    roll(c, dt, max(-rules.turn, min(rules.turn, c.turnTo * 1.1)) * 1, c.risk > .85 ? 0 : speed * (1 - .55 * sharp) * (1 - .5 * c.risk) * (gear < 0 ? .6 : 1));
  }

  // ── 상태 ──
  function go(c, state, timer = 0) { c.state = state; c.timer = timer; c.jam = 0; c.think = 0; }
  function alarm(c, x, z) {
    c.fright = [x, z];
    if (c.state === 'charge') return;
    if (c.state !== 'panic') {
      const rammers = active.filter(o => o.state === 'charge').length;
      if (c.random() < rules.charge && rammers < rules.chargers && hypot(c.x - tankRoot.position.x, c.z - tankRoot.position.z) < 110) { go(c, 'charge', rules.chargeFor); return; }
      go(c, 'panic'); c.whimFor = 0;
    }
    c.timer = between(c, rules.calm);
  }
  const laneWay = (lane, s) => { const [ax, az] = along(lane, s, 1), [bx, bz] = along(lane, s + 2, 1); return [bz - az, bx - ax]; };
  /** 막힌 곳을 빼고 길을 찾는다. 다른 길이 없으면 반대 차로로 돌아간다. */
  function detour(c) {
    if (searched === tick) return;
    searched = tick;
    const net = field.networks?.civil, { x, z } = tankRoot.position, [, near] = nearest(c.lane, c.x, c.z);
    // 분리대가 있는 길에서는 트인 자리까지 온 길을 뒷걸음한 뒤에 돈다.
    if (!c.backed && c.lane.back && abs(wrap(c.yaw + atan2(...laneWay(c.lane, near)))) < .7) {
      let d = 0;
      for (; d < 150 && near - d > 6; d += 4) { const [px, pz] = along(c.lane, near - d, c.part), [qx, qz] = along(c.lane.back, c.lane.back.length * (1 - (near - d) / c.lane.length), 1); if (!shut(px, pz, qx, qz)) break; }
      if (d > 8) { c.path = []; for (let k = 4; k <= d + 6 && near - k > 3; k += 4) c.path.push(along(c.lane, near - k, 1).slice(0, 2)); if (c.path.length) { c.backed = true; c.back = true; c.to = c.lane; c.way = '뒷걸음'; c.at = 0; c.shifts = 0; c.moved = [c.x, c.z, 0]; go(c, 'detour'); return; } }
    }
    c.back = c.backed = false;
    const bans = [[x, z, 24], ...wrecks.filter(w => hypot(w.x - c.x, w.z - c.z) < 160).map(w => [w.x, w.z, 3]), ...(c.stopAt && hypot(c.stopAt[0] - c.x, c.stopAt[1] - c.z) < 60 ? [[...c.stopAt, 5]] : [])];
    const goal = min(c.lane.length - 4, near + 85);
    let points;
    if (net && !c.plain && goal > near + 25) { const [gx, gz] = along(c.lane, goal, 1); points = findPath(net, [c.x, c.z], [gx, gz], bans, 900); }
    const long = points?.reduce((sum, p, i) => i ? sum + hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0, 0);
    if (points && long < 900) { c.path = rightSide(points); c.path.push(along(c.lane, goal, 1).slice(0, 2), along(c.lane, goal + 8, 1).slice(0, 2)); c.to = c.lane; c.way = 'A*'; }
    else if (c.lane.back) {
      const back = c.lane.back, [, at] = nearest(back, c.x, c.z);
      c.path = []; c.to = back; c.way = '되돌아감';
      for (let d = 7; d <= 60; d += 4) c.path.push(along(back, at + d, 1).slice(0, 2));
    } else { go(c, 'halt', 4); return; }
    c.at = 0; c.shifts = 0; c.moved = [c.x, c.z, 0];
    go(c, 'detour');
  }
  /** 가려는 길 위에 바르게 올라섰으면 선에 탄다. */
  function settle(c, lane) {
    const [away, s] = nearest(lane, c.x, c.z);
    if (away > 1.7 || s > lane.length - 3 || c.gear < 0) return false;
    const keep = [c.x, c.z, c.yaw], from = c.lane;
    c.lane = lane; c.part = 1; c.s = s; c.off = [0, 0, 0];
    const tilt = c.pitch, y = c.y;
    ride(c, 0);
    const bend = wrap(keep[2] - c.yaw), off = [keep[0] - c.x, keep[1] - c.z, bend];
    [c.x, c.z, c.yaw] = keep; c.pitch = tilt; c.y = y;
    if (abs(bend) > .55) { c.lane = from; return false; }
    c.off = off; go(c, 'drive'); c.path = undefined; c.stopAt = undefined; c.plain = false;
    return true;
  }
  const acts = {
    drive(c, dt, close) {
      if (c.pass > 0) c.pass -= dt;
      if (close && (tick + c.index) % (c.away < rules.near ? 2 : 4) === 0) { const seen = look(c); c.seen = seen.gap; c.seenV = seen.v; c.blocked = seen.block; c.stopAt = seen.block ? seen.at : c.stopAt; c.crossed = !seen.block && seen.gap < Infinity; }
      else if (!close) { c.seen = Infinity; c.blocked = false; }
      else if (c.seen < Infinity) c.seen -= (c.v - c.seenV) * dt;
      c.v = max(0, c.v + idm(c.v, c.want, c.seen, c.v - c.seenV) * dt);
      if (c.seen < .4) c.v = 0;
      c.s += c.v * dt;
      if (c.s >= c.lane.length) { c.s = 0; c.part = 1; ride(c, dt); c.was = undefined; return; }
      ride(c, dt);
      c.jam = c.v < .3 ? c.jam + dt : 0;
      if (c.jam > .2 && c.blocked) go(c, 'halt', between(c, rules.wait));
      else if (c.jam > 6 && c.crossed) { c.pass = 3; c.jam = 0; }
    },
    halt(c, dt) {
      c.v = 0;
      ride(c, dt);
      c.timer -= dt;
      if ((tick + c.index) % 8 === 0) { const seen = look(c); if (!seen.block || seen.gap > 9) { go(c, 'drive'); c.seen = seen.gap; c.seenV = seen.v; c.blocked = false; return; } c.stopAt = [...seen.at]; }
      if (c.timer <= 0) detour(c);
    },
    detour(c, dt) {
      const { path } = c;
      while (c.at < path.length - 1 && hypot(path[c.at][0] - c.x, path[c.at][1] - c.z) < 5.5) c.at++;
      // 앞선 마디를 건너뛰어도 길이 이어지면 가까운 마디로 옮긴다.
      for (let k = c.at + 1; k < min(path.length, c.at + 4); k++) if (hypot(path[k][0] - c.x, path[k][1] - c.z) < hypot(path[c.at][0] - c.x, path[c.at][1] - c.z)) c.at = k;
      const [gx, gz] = path[c.at];
      if ((c.think -= dt) <= 0) { c.think = .1; choose(c, -atan2(gz - c.z, gx - c.x), c.back ? -1 : undefined, c.back); }
      steerOn(c, dt, 6.2);
      c.timer += dt;
      if (c.back && c.at >= path.length - 1 && hypot(gx - c.x, gz - c.z) < 5) { detour(c); return; }
      if (!c.back && tick % 5 === c.index % 5 && c.timer > 1 && settle(c, c.to)) return;
      if (hypot(c.x - c.moved[0], c.z - c.moved[1]) > 2) c.moved = [c.x, c.z, c.timer];
      // 14초 동안 길에 올라서지 못하면 온 길로 돌아간다.
      if (!c.back && c.timer > 14 && c.at < 4) { c.plain = !c.plain; c.lane = c.to; c.backed = true; detour(c); return; }
      // 6초 동안 2m 를 못 가거나 길 끝을 지나치면 다시 찾는다.
      if (c.timer - c.moved[2] > 6 || c.at === path.length - 1 && hypot(gx - c.x, gz - c.z) < 4) { c.lane = c.to; c.backed = c.back; detour(c); }
    },
    panic(c, dt) {
      c.timer -= dt;
      const tx = c.x - tankRoot.position.x, tz = c.z - tankRoot.position.z, close = hypot(tx, tz);
      if (close < rules.scared) c.timer = max(c.timer, 2);
      if ((c.whimFor -= dt) <= 0) {
        c.whimFor = between(c, rules.whim);
        const pick = c.random(), flee = c.fright ? -atan2(c.z - c.fright[1], c.x - c.fright[0]) : c.yaw;
        c.whim = pick < .18 ? 'brake' : pick < .38 ? 'back' : pick < .68 ? 'cross' : 'side';
        // 겁에 질려 고른 방향에는 도망갈 쪽이 절반 섞인다.
        const wish = c.whim === 'cross' ? c.yaw + .7 + c.random() * 1.5 : c.whim === 'side' ? c.yaw - .5 - c.random() * .4 : c.yaw;
        c.aim = c.random() < .5 ? flee : wish; c.pace = 5.5 + c.random() * 5;
      }
      if ((c.think -= dt) <= 0) { c.think = .1; if (close < 16) choose(c, -atan2(tz, tx)); else choose(c, c.whim === 'back' ? c.yaw + (c.aim > c.yaw ? .3 : -.3) : c.aim, c.whim === 'back' ? -1 : c.whim === 'brake' ? c.gear : undefined); }
      steerOn(c, dt, close < 16 ? 9 : c.whim === 'brake' ? 0 : c.pace);
      if (c.timer <= 0) { if (!settle(c, c.lane) && !(c.lane.back && settle(c, c.lane.back))) detour(c); }
    },
    charge(c, dt) {
      c.timer -= dt;
      const { x, z } = tankRoot.position, lead = min(1.4, hypot(x - c.x, z - c.z) / rules.chargeSpeed), gx = x + tankSpeed[0] * lead, gz = z + tankSpeed[1] * lead;
      if ((c.think -= dt) <= 0) { c.think = .066; choose(c, -atan2(gz - c.z, gx - c.x)); }
      const straight = hypot(x - c.x, z - c.z) < 12 && !shut(c.x, c.z, x, z);
      if (straight) { c.risk = 0; if (c.gear > 0) c.turnTo = wrap(-atan2(gz - c.z, gx - c.x) - c.yaw); }
      steerOn(c, dt, rules.chargeSpeed);
      if (field.under(c.x + headX(c) * 1.7, c.z + headZ(c) * 1.7, .5)) { burst(c, true); return; }
      if (c.timer <= 0) { go(c, 'panic'); c.whimFor = 0; c.timer = between(c, rules.calm); c.fright = [x, z]; }
    },
    fall(c, dt) {
      c.drop += 9.8 * dt; c.y -= c.drop * dt; c.pitch -= .5 * dt;
      if (c.y > field.height(c.x, c.z)) return;
      if (field.water(c.x, c.z) === 1) { lose(c); for (let i = 0; i < 6; i++) field.puff(c.x, c.y + .5, c.z, (c.random() - .5) * 5, 3 + c.random() * 3, (c.random() - .5) * 5, .8, 3.5, 1.1, .4, .7); } else burst(c, false);
    },
  };
  /** 남은 차체를 적는다. 차체의 수는 정해져 있어 오래된 것부터 다시 쓴다. 그 자리의 옛 기록은 뺀다. */
  function leave(wreck) {
    const at = wrecks.findIndex(({ mesh }) => mesh === wreck.mesh);
    if (at >= 0) wrecks.splice(at, 1);
    wrecks.push(wreck);
  }
  /** 터지고 불탄 차체가 남는다. */
  function burst(c, hit) {
    lose(c);
    const mesh = field.flattenCar(c, { burnt: true, hit });
    leave({ x: c.x, z: c.z, mesh, burnt: true, car: { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, kind: c.kind } });
    smoking.push({ x: c.x, y: c.y, z: c.z, until: field.clock + 14, next: 0 });
  }
  function crushed(c, mine) { lose(c); leave({ x: c.x, z: c.z, mesh: field.flattenCar(c, { mine }) }); }

  // ── 걸음 ──
  let active = [];
  function advance() {
    tick++;
    const { x: tx, z: tz } = tankRoot.position, dt = rules.step, all = [];
    tankSpeed = tankWas ? [(tx - tankWas[0]) / dt, (tz - tankWas[1]) / dt] : [0, 0];
    if (hypot(...tankSpeed) > 40) tankSpeed = [0, 0];
    tankWas = [tx, tz];
    for (const crew of crews.values()) if (crew.shift === shift) for (const c of crew.list) if (!c.gone) { c.away = hypot(c.x - tx, c.z - tz); if (c.away < 700) all.push(c); }
    active = all.filter(c => c.away < rules.far || c.state !== 'drive');
    chart(active);
    blocks = [{ x: tx, z: tz, r: 9, stand: rules.tankStand }];
    for (const e of enemies) if (e.kind !== 'air' && e.root.parent && e.root.visible) blocks.push({ x: e.root.position.x, z: e.root.position.z, r: 5, stand: rules.enemyStand, body: 5.5, enemy: e.alive });
    if (field.squad) for (const u of field.squad.units) if (u.live) blocks.push({ x: u.root.position.x, z: u.root.position.z, r: 5, stand: rules.enemyStand, body: 5.5, enemy: true });
    for (const w of wrecks) if (hypot(w.x - tx, w.z - tz) < 320) blocks.push({ x: w.x, z: w.z, r: 2.6, stand: 5, body: 2.8 });
    const loud = shocks; shocks = [];
    for (const c of all) {
      c.was = [c.x, c.y, c.z, c.yaw, c.pitch];
      const close = c.away < rules.far || c.state !== 'drive';
      if (close && c.state !== 'fall') {
        if (c.away < 9 && field.under(c.x, c.z, 1.1)) { if (c.state === 'charge') burst(c, true); else crushed(c, true); continue; }
        if (blocks.some(b => b.enemy && hypot(b.x - c.x, b.z - c.z) < 2.9)) { crushed(c, false); continue; }
        const blow = loud.find(s => s.scale >= .9 && hypot(s.x - c.x, s.z - c.z) < 5);
        if (blow) { burst(c, false); continue; }
        const scare = loud.find(s => hypot(s.x - c.x, s.z - c.z) < rules.shock);
        if (scare) alarm(c, scare.x, scare.z);
        else if (c.away < rules.scared && c.state !== 'panic') alarm(c, tx, tz);
        for (const b of field.cellOf(c.x, c.z)) if (b.isDeck && b.state !== 'intact' && c.y > b.deckY - 2.5 && field.gap(b, c.x, c.z) === 0) { c.drop = 0; go(c, 'fall'); break; }
      }
      acts[c.state](c, dt, close);
      c.was ??= [c.x, c.y, c.z, c.yaw, c.pitch];
    }
    for (const w of wrecks) if (w.burnt && w.mesh && hypot(w.x - tx, w.z - tz) < 9 && field.under(w.x, w.z, .6)) { w.burnt = false; field.pressWreck(w.mesh, w.car); }
    for (let i = smoking.length - 1; i >= 0; i--) {
      const s = smoking[i];
      if (field.clock > s.until) { smoking.splice(i, 1); continue; }
      if (field.clock > s.next) { s.next = field.clock + .16; field.puff(s.x, s.y + .9, s.z, .3, 1.7, .2, .8, 3.4, 2.2, .5, .06); if (field.clock < s.until - 8) field.puff(s.x, s.y + .8, s.z, 0, 1.6, 0, 1.1, .3, .5, .8, 1, true); }
    }
  }
  const cost = { last: 0, most: 0, sum: 0, n: 0 };
  Object.assign(field, {
    /** 폭발과 붕괴를 차들에 알린다. */
    shock(x, z, scale) { if (scale >= .5) shocks.push({ x, z, scale }); },
    updateDrivers(dt) {
      const began = performance.now();
      left += dt;
      while (left >= rules.step) { left -= rules.step; advance(); }
      cost.last = performance.now() - began; cost.most = max(cost.most, cost.last); cost.sum += cost.last; cost.n++;
    },
    /** 투입할 때 부른다. 조각마다 지금 보이는 자리에서 이어받는다. */
    startDrivers() { hooks.drive = drive; shift++; shocks.length = 0; left = 0; tankWas = undefined; },
    /** 탐색으로 나갈 때 부른다. */
    restDrivers() { hooks.drive = undefined; },
    /** 조각의 차가 섰다. 투입하는 순간 몰리지 않게 길과 울타리를 미리 읽어 둔다. */
    joinDrivers(tile) { crewOf(tile); },
    closeDrivers(tile) { crews.get(tile.id)?.unfence(); crews.delete(tile.id); },
    restoreDrivers() { gone.clear(); wrecks.length = smoking.length = 0; shocks = []; tick = 0; left = 0; tankWas = undefined; for (const crew of crews.values()) if (crew.shift === shift) crew.list = muster(crew); },
    drivers: { cost, rules, all: () => [...crews.values()].flatMap(({ list }) => list), active: () => active, go, alarm, wrecks, searched: () => searched },
  });
}
