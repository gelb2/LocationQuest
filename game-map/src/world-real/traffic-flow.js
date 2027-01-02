// 정본: [신호와 차량](../../../design/GRAPHICS-RENDERING-CANON.md#신호와-차량)
// 탐색의 교통. 차는 제 길 위의 앞차를 길이 달라도 따르고, 빨간불 앞과 먼저 든 차가 있는 교차 구간 앞에 선다.
// 다른 차체와 겹치는 자리로는 움직이지 않는다.
// THREE 를 쓰지 않는다. 자리는 길을 따라 잰 거리(`car.s`, m)와 속도(`car.v`, m/s)다. 매 장 새로 만드는 값은 없다.
import { following, idm } from '../mapped/car-following.js';
import { amber, axisOf, green, signalAt } from '../mapped/signal-clock.js';

/** 차 길이와 폭의 절반(m). 버스의 길이는 bus-model.js 를 따른다. */
const carHalf = 2.3, busHalf = 5.8, carSide = .9, busSide = 1.2;
/** 한 번에 나아가는 시간의 가장 큰 값(초)과 한 걸음(초). */
const most = 2, step = .1;
/** 교차 구간: 두 길이 마주 오며 `meeting`, 합쳐지며 `merging`, 엇갈리며 `crossing` m 안으로 붙는 곳이다. 같은 길에서 이보다 가까운 구간은 하나로 합친다. */
const meeting = 3, merging = 3, crossing = 3.4, joined = 20, sample = 2, levels = 3;
/** 두 길의 방향이 이 값(코사인)보다 나란하면 같은 쪽으로 함께 가는 길이다. 앞차를 따라갈 뿐 구간을 잠그지 않는다. */
const along = .7;
/** 빨간불에 선 시간을 빼고 이 시간(초) 동안 `budge` m 도 못 간 차는 길에서 빼서 길의 처음에 다시 세운다. */
const patience = 50, budge = 3;
/** 같은 길의 두 자리가 길을 따라 이 거리(m)보다 멀면 되돌아온 길이다. 가장 긴 차(버스)보다 길다. */
const folded = 14;
/** 앞을 살피는 거리의 끝(m). */
const sight = 48;
/** 정지선: 길에서 이 거리(m) 안의 신호등. 같은 교차로의 신호는 이 간격(m) 안이다. */
const reach = 16, together = 35, before = 3;
/** 교차 구간 앞에서 기다리는 차의 앞 범퍼가 구간에서 떨어지는 거리(m). 더 붙으면 모서리가 옆 길에 걸쳐 구간에 든 차를 막는다. */
const short = 1.5;
/** 빨간불 때문에 선 줄로 보는 가장 긴 차 수. 서로를 앞차로 보는 고리는 이 수를 넘겨 풀린다. */
const queue = 40;

/** 길의 `sample` m 마다의 자리와 방향. */
function samplesOf({ points, marks, length }) {
  const out = [];
  for (let at = 0, part = 1; at <= length; at += sample) {
    while (part < marks.length - 1 && marks[part] < at) part++;
    const a = points[part - 1], b = points[part], t = (at - marks[part - 1]) / (marks[part] - marks[part - 1] || 1), run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out.push({ at, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / run, dz: (b.z - a.z) / run });
  }
  return out;
}

/** 길마다의 정지선. `at` 은 신호의 자리에서 3m 앞, `axis` 는 그 신호의 축이다. */
function stopsOf({ points, marks }, signals) {
  const found = [];
  for (const { point: [x, z], toRoad } of signals) {
    const length = Math.hypot(...toRoad) || 1;
    let best = reach, at;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z, square = dx * dx + dz * dz;
      if (!square) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / square)), away = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      // 팔이 길과 나란한 신호는 건너는 길의 것이다.
      if (away > best || Math.abs(dx * toRoad[0] + dz * toRoad[1]) >= .5 * Math.sqrt(square) * length) continue;
      best = away; at = marks[i - 1] + (marks[i] - marks[i - 1]) * t;
    }
    if (at !== undefined) found.push({ at, axis: axisOf(toRoad) });
  }
  found.sort((a, b) => a.at - b.at);
  const lines = [];
  let last = -Infinity;
  for (const { at, axis } of found) {
    if (at - last > together) lines.push({ at: at - before, axis });
    last = at;
  }
  return lines;
}

/** 길마다의 교차 구간 `[a, b]` 와 서로 겹치는 구간의 번호. 엇갈리는 곳, 마주 오는 곳, 나란해지기 시작하는 곳만 넣는다. */
function* zonesOf(samples) {
  const cells = new Map();
  const key = (x, z) => Math.floor(x / 4) + ':' + Math.floor(z / 4);
  for (const [route, spots] of samples.entries()) {
    for (const spot of spots) {
      const at = key(spot.x, spot.z);
      if (!cells.has(at)) cells.set(at, []);
      cells.get(at).push([route, spot]);
    }
    yield;
  }
  const flagged = samples.map(() => new Map());
  const flag = (route, n, other, m) => {
    let set = flagged[route].get(n);
    if (!set) flagged[route].set(n, set = []);
    set.push(other, m);
  };
  for (const [route, spots] of samples.entries()) {
    // 바로 앞 자리에서 나란히 가던 길들.
    let beside = new Set();
    for (const [n, spot] of spots.entries()) {
      const now = new Set();
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const [other, there] of cells.get(key(spot.x + i * 4, spot.z + j * 4)) ?? []) {
          const apart = Math.hypot(there.x - spot.x, there.z - spot.z), dot = there.dx * spot.dx + there.dz * spot.dz, together = dot >= along;
          // 제 길이 되돌아와 닿는 곳(머리핀, 고리)도 교차 구간이다. 길을 따라 `folded` m 안은 제 앞뒤다.
          if (other === route && (together || Math.abs(there.at - spot.at) <= folded)) continue;
          if (apart > (dot <= -along ? meeting : together ? merging : crossing) || Math.abs(there.y - spot.y) >= levels) continue;
          if (together) now.add(other);
          if (together && beside.has(other)) continue;
          const m = there.at / sample;
          flag(route, n, other, m);
          flag(other, m, route, n);
        }
      }
      beside = now;
    }
    yield;
  }
  const zones = [], byRoute = [], owner = [];
  for (const [route, spots] of flagged.entries()) {
    byRoute.push([]); owner.push(new Map());
    let zone;
    for (const n of [...spots.keys()].sort((a, b) => a - b)) {
      if (!zone || n * sample - zone.b > joined) {
        zone = { route, a: n * sample, b: n * sample, against: new Set() };
        byRoute[route].push(zones.length);
        zones.push(zone);
      }
      zone.b = n * sample;
      owner[route].set(n, zones.length - 1);
    }
    yield;
  }
  for (const [route, spots] of flagged.entries()) for (const [n, met] of spots) {
    for (let k = 0; k < met.length; k += 2) {
      const mine = owner[route].get(n), theirs = owner[met[k]].get(met[k + 1]);
      zones[mine].against.add(theirs);
      zones[theirs].against.add(mine);
    }
  }
  for (const zone of zones) zone.against = Int32Array.from(zone.against);
  return { zones, byRoute };
}

/** 두 차체가 겹치는가. 자리, 방향, 길이와 폭의 절반. */
function bodies(ax, az, adx, adz, al, aw, bx, bz, bdx, bdz, bl, bw) {
  const dx = bx - ax, dz = bz - az, same = Math.abs(adx * bdx + adz * bdz), turn = Math.abs(adx * bdz - adz * bdx);
  return Math.abs(dx * adx + dz * adz) < al + bl * same + bw * turn && Math.abs(dx * adz - dz * adx) < aw + bl * turn + bw * same
    && Math.abs(dx * bdx + dz * bdz) < bl + al * same + aw * turn && Math.abs(dx * bdz - dz * bdx) < bw + al * turn + aw * same;
}

/** 차체가 놓인 자리. 옮기기, 겹침, 앞차 찾기를 맡는다. 받은 배열은 교통과 함께 쓴다. */
function bodiesOf({ routes, samples, route, half, side, at, speed, out }) {
  const count = route.length;
  /** 차의 자리, 방향, 길의 몇 번째 선분인지. */
  const px = new Float64Array(count), py = new Float64Array(count), pz = new Float64Array(count), ux = new Float64Array(count), uz = new Float64Array(count), part = new Int32Array(count).fill(1);
  /** x 순서로 늘어선 차와 차마다의 차례. 가까운 차만 살핀다. */
  const order = new Int32Array(count).map((_, i) => i), rank = order.slice();

  /** 차 `i` 를 길의 `s` m 자리에 놓았을 때의 자리와 방향을 `px…uz` 에 적는다. */
  function pose(i, s) {
    const { points, marks } = routes[route[i]];
    let k = part[i];
    while (k < marks.length - 1 && marks[k] < s) k++;
    while (k > 1 && marks[k - 1] >= s) k--;
    part[i] = k;
    const a = points[k - 1], b = points[k], t = (s - marks[k - 1]) / (marks[k] - marks[k - 1] || 1), run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    px[i] = a.x + (b.x - a.x) * t; py[i] = a.y + (b.y - a.y) * t; pz[i] = a.z + (b.z - a.z) * t;
    ux[i] = (b.x - a.x) / run; uz[i] = (b.z - a.z) / run;
  }
  /** x 가 바뀐 차를 제 차례로 옮긴다. */
  function sort(i) {
    let k = rank[i];
    while (k > 0 && px[order[k - 1]] > px[i]) { const j = order[k - 1]; order[k] = j; rank[j] = k; k--; }
    while (k < count - 1 && px[order[k + 1]] < px[i]) { const j = order[k + 1]; order[k] = j; rank[j] = k; k++; }
    order[k] = i; rank[i] = k;
  }
  function touches(i, j, spare) {
    return j !== i && !out[j] && Math.abs(py[j] - py[i]) < levels
      && bodies(px[i], pz[i], ux[i], uz[i], half[i] + spare, side[i], px[j], pz[j], ux[j], uz[j], half[j], side[j]);
  }
  /** 지금 놓인 차 `i` 의 앞뒤로 `spare` m 를 더한 차체가 다른 차와 겹치는가. */
  function blocked(i, spare) {
    const far = half[i] + spare + busHalf + busSide;
    for (let k = rank[i] - 1; k >= 0 && px[i] - px[order[k]] < far; k--) if (touches(i, order[k], spare)) return true;
    for (let k = rank[i] + 1; k < count && px[order[k]] - px[i] < far; k++) if (touches(i, order[k], spare)) return true;
    return false;
  }
  /** 차 `i` 를 `s` 에 놓으면 겹치지 않는가. 차는 옮기지 않는다. */
  function clearAt(i, s, spare) {
    const x = px[i], y = py[i], z = pz[i], dx = ux[i], dz = uz[i];
    pose(i, s); sort(i);
    const clear = !blocked(i, spare);
    px[i] = x; py[i] = y; pz[i] = z; ux[i] = dx; uz[i] = dz; sort(i);
    return clear;
  }
  /** 차 `i` 를 `s` 로 옮긴다. 겹치면 옮기지 않고 거짓이다. */
  function move(i, s, spare) {
    if (!clearAt(i, s, spare)) return false;
    pose(i, s); sort(i); at[i] = s;
    return true;
  }

  /** 내 길 위에 놓인 가장 가까운 차체까지의 빈 거리. `found[1]` 은 그 차의 나를 따라오는 빠르기, `found[2]` 는 그 차의 번호다. 길이 달라도 같다. */
  const found = new Float64Array(3);
  function meet(i, j, far) {
    if (j === i || out[j] || Math.abs(px[j] - px[i]) > far + busHalf || Math.abs(pz[j] - pz[i]) > far + busHalf) return;
    const spots = samples[route[i]], last = Math.min(spots.length - 1, Math.ceil((at[i] + far) / sample));
    for (let k = Math.floor(at[i] / sample); k <= last; k++) {
      const spot = spots[k], x = px[j] - spot.x, z = pz[j] - spot.z, on = x * spot.dx + z * spot.dz;
      if (Math.abs(on) > sample / 2 || Math.abs(py[j] - spot.y) >= levels) continue;
      const same = spot.dx * ux[j] + spot.dz * uz[j], turn = Math.abs(spot.dx * uz[j] - spot.dz * ux[j]);
      if (Math.abs(x * spot.dz - z * spot.dx) >= side[i] + side[j] * Math.abs(same) + half[j] * turn) continue;
      const distance = spot.at + on - at[i];
      if (distance <= 0) continue;
      const gap = distance - half[i] - half[j] * Math.abs(same) - side[j] * turn;
      if (gap < found[0]) { found[0] = gap; found[1] = speed[j] * Math.max(0, same); found[2] = j; }
      return;
    }
  }
  function look(i, v) {
    const far = Math.min(sight, 16 + v * following.headway + v * v / (2 * following.brake)), span = far + busHalf;
    found[0] = Infinity; found[1] = 0; found[2] = -1;
    for (let k = rank[i] - 1; k >= 0 && px[i] - px[order[k]] < span; k--) meet(i, order[k], far);
    for (let k = rank[i] + 1; k < count && px[order[k]] - px[i] < span; k++) meet(i, order[k], far);
  }

  return { pose, sort, blocked, clearAt, move, look, found };
}

/** 차 `cars` 를 길 `routes` 위에서 움직인다. `signals` 는 역할이 없는 신호등(`{ point, toRoad }`)이다.
 * 길 밖에서 들어갈 자리를 기다리는 차는 `car.off` 가 참이다. */
export function* trafficFlowSteps({ routes, cars, signals }) {
  const samples = [];
  for (const each of routes) { samples.push(samplesOf(each)); yield; }
  const { zones, byRoute } = yield* zonesOf(samples);
  const stops = [];
  for (const [index, route] of routes.entries()) {
    const lines = stopsOf(route, signals);
    // 교차 구간 안이나 바로 뒤에 선 줄은 구간 앞으로 당긴다. 구간에 든 차는 늘 빠져나갈 수 있다.
    for (const line of lines) {
      for (const id of byRoute[index]) {
        const zone = zones[id];
        if (line.at > zone.a - short && line.at < zone.b + joined) { line.at = zone.a - short; break; }
      }
    }
    stops.push(lines);
    yield;
  }
  const count = cars.length, at = new Float64Array(count), speed = new Float32Array(count), half = new Float32Array(count), side = new Float32Array(count), route = new Int16Array(count);
  const ahead = new Int16Array(count), holds = new Int32Array(count * 4).fill(-1), held = new Int16Array(zones.length);
  /** 길에서 빠진 차, 멈춘 채 잰 거리와 시간. */
  const out = new Uint8Array(count), gone = new Float64Array(count), waited = new Float64Array(count);
  /** 빨간불에 선 차는 1, 그 뒤에 줄 선 차는 앞차보다 1 크다. 나머지는 0이다. */
  const halted = new Uint8Array(count);
  /** 50초를 못 가서 뺀 차의 수. */
  let removed = 0;
  cars.forEach((car, i) => {
    half[i] = car.long ? busHalf : carHalf;
    side[i] = car.long ? busSide : carSide;
    route[i] = routes.indexOf(car.route);
  });
  const { pose, sort, blocked, clearAt, move, look, found } = bodiesOf({ routes, samples, route, half, side, at, speed, out });
  let clock;

  const ring = (value, length) => value < 0 ? value % length + length : value % length;
  /** 앞 범퍼가 구간 `id` 의 들머리를 지난 거리. 길의 절반보다 크면 아직 앞에 있다. */
  const past = (i, id, length) => ring(at[i] + half[i] - zones[id].a, length);
  const inside = (i, id, length) => past(i, id, length) < zones[id].b - zones[id].a + half[i] * 2;

  const holding = (i, id) => holds[i * 4] === id || holds[i * 4 + 1] === id || holds[i * 4 + 2] === id || holds[i * 4 + 3] === id;
  function take(i, id) {
    for (let slot = i * 4; slot < i * 4 + 4; slot++) if (holds[slot] < 0) { holds[slot] = id; held[id]++; return true; }
    return false;
  }
  function drop(slot) {
    if (holds[slot] < 0) return;
    held[holds[slot]]--;
    holds[slot] = -1;
  }
  const dropAll = i => { for (let slot = i * 4; slot < i * 4 + 4; slot++) drop(slot); };
  const free = id => {
    if (held[id]) return false;
    const { against } = zones[id];
    for (let k = 0; k < against.length; k++) if (held[against[k]]) return false;
    return true;
  };
  /** 구간 너머에 이 차가 다 빠져나갈 자리가 있는가. */
  function leaves(i, id, length) {
    const beyond = zones[id].b + half[i] + 1;
    if (beyond >= length) return true;
    return clearAt(i, beyond, 1);
  }

  /** 빨간불에 서야 하는 가장 가까운 정지선까지의 거리. */
  function redAhead(i, seconds, length) {
    const lines = stops[route[i]];
    let nearest = Infinity;
    for (let k = 0; k < lines.length; k++) {
      const light = signalAt(seconds, lines[k].axis);
      if (light === green) continue;
      let far = ring(lines[k].at - half[i] - at[i], length);
      if (far > length - .5) far = 0;
      // 노랑에는 편한 감속으로 설 수 있을 때만, 빨강에는 몸이 버티는 감속으로 설 수 있으면 선다.
      if (far < nearest && far >= speed[i] * speed[i] / (2 * (light === amber ? following.brake : 9)) - .05) nearest = far;
    }
    return nearest;
  }

  /** 길에서 빼서 길의 처음에서 들어갈 자리를 기다리게 한다. */
  function leave(i) {
    dropAll(i);
    out[i] = 1; at[i] = 0; speed[i] = 0; ahead[i] = 0; waited[i] = 0; gone[i] = 0; halted[i] = 0;
    pose(i, 0); sort(i);
  }
  /** 길의 처음이 비었으면 들어선다. */
  function enter(i) {
    const own = byRoute[route[i]];
    for (let n = 0; n < own.length; n++) if (zones[own[n]].a <= half[i] && !free(own[n])) return;
    if (blocked(i, following.gap)) return;
    out[i] = 0;
    for (let n = 0; n < own.length; n++) if (zones[own[n]].a <= half[i]) take(i, own[n]);
  }

  function advance(dt, seconds) {
    for (let i = 0; i < count; i++) {
      if (out[i]) { enter(i); continue; }
      const length = routes[route[i]].length, own = byRoute[route[i]], v = speed[i], want = cars[i].speed;
      for (let slot = i * 4; slot < i * 4 + 4; slot++) {
        const id = holds[slot];
        if (id >= 0 && !inside(i, id, length) && past(i, id, length) < length / 2) drop(slot);
      }
      for (let n = 0; n < own.length; n++) {
        const id = own[ahead[i]];
        if (inside(i, id, length) || past(i, id, length) >= length / 2) break;
        ahead[i] = (ahead[i] + 1) % own.length;
      }
      const light = redAhead(i, seconds, length);
      let barrier = light;
      look(i, v);
      for (let n = 0; n < Math.min(3, own.length); n++) {
        const id = own[(ahead[i] + n) % own.length];
        if (inside(i, id, length)) { if (!holding(i, id)) take(i, id); continue; }
        const far = ring(zones[id].a - short - half[i] - at[i], length);
        if (far >= length / 2) continue;
        // 빨간불에 서거나 구간을 빠져나가기 전에 선 차가 있으면 붙잡지 않는다. 붙잡고 기다리면 서로 막는다.
        const stuck = light <= far || found[1] < 1 && found[0] < far + zones[id].b - zones[id].a + half[i] * 2;
        if (stuck) {
          for (let slot = i * 4; slot < i * 4 + 4; slot++) if (holds[slot] === id) drop(slot);
          if (light > far && far < barrier) barrier = far;
          break;
        }
        if (holding(i, id)) continue;
        if (far > v * v / (2 * following.brake) + 8) break;
        if (free(id) && leaves(i, id, length) && take(i, id)) continue;
        if (far < barrier) barrier = far;
        break;
      }
      const gap = found[0];
      let push = idm(v, want, gap, v - found[1]);
      if (barrier < Infinity) push = Math.min(push, idm(v, want, barrier + following.gap, v));
      const next = Math.max(0, v + push * dt), step = (v + next) / 2 * dt;
      let moved = Math.max(0, Math.min(step, barrier, gap - .5));
      // 옆에서 끼어드는 차체처럼 앞을 살펴 못 본 것도 겹치기 전에 선다.
      if (moved > 0 && at[i] + moved < length && !move(i, at[i] + moved, 0)) moved = 0;
      speed[i] = moved < step - 1e-6 ? moved / dt : next;
      // 길의 끝에 닿은 차는 길의 처음으로 들어온다.
      if (at[i] + moved >= length) { const kept = speed[i]; leave(i); enter(i); if (!out[i]) speed[i] = kept; continue; }
      gone[i] += moved;
      // 빨간불에 선 시간은 세지 않는다. 정지선의 차와 그 뒤에 줄 선 차가 같다.
      const lead = found[2], behind = gap < following.gap + 1 && lead >= 0 && halted[lead] > 0 && halted[lead] < queue;
      halted[i] = light - moved < 1 ? 1 : behind ? halted[lead] + 1 : 0;
      if (!halted[i]) waited[i] += dt;
      if (gone[i] > budge) { gone[i] = 0; waited[i] = 0; } else if (waited[i] > patience) { removed++; leave(i); }
    }
  }

  /** 시각에서 자리를 새로 구한다. 앞서 세운 차나 구간과 겹치면 빈자리가 나올 때까지 뒤로 물려 줄을 세운다. */
  function seed(seconds) {
    holds.fill(-1); held.fill(0); waited.fill(0); gone.fill(0); halted.fill(0); out.fill(1);
    for (let i = 0; i < count; i++) { at[i] = 0; pose(i, 0); sort(i); }
    for (let i = 0; i < count; i++) {
      const length = routes[route[i]].length, own = byRoute[route[i]], first = ring(cars[i].start + seconds * cars[i].speed, length);
      for (let back = 0; back < length; back += 2) {
        const s = ring(first - back, length);
        at[i] = s;
        let clear = true;
        for (let n = 0; n < own.length; n++) {
          if (!inside(i, own[n], length)) continue;
          if (free(own[n]) && take(i, own[n])) continue;
          clear = false;
          break;
        }
        if (clear) { pose(i, s); sort(i); clear = !blocked(i, following.gap); }
        if (!clear) { dropAll(i); continue; }
        out[i] = 0; speed[i] = back ? 0 : cars[i].speed;
        break;
      }
      if (out[i]) leave(i);
    }
    // 푸른불이 아닌 정지선을 앞에 두고 편한 감속으로 설 수 없는 자리에서는 선 채로 시작한다.
    for (let i = 0; i < count; i++) {
      const length = routes[route[i]].length, lines = stops[route[i]], own = byRoute[route[i]];
      for (let k = 0; k < lines.length; k++) {
        if (signalAt(seconds, lines[k].axis) !== green && ring(lines[k].at - half[i] - at[i], length) < speed[i] * speed[i] / (2 * following.brake)) speed[i] = 0;
      }
      let best = Infinity;
      ahead[i] = 0;
      for (let n = 0; n < own.length; n++) {
        const far = inside(i, own[n], length) ? 0 : ring(zones[own[n]].a - at[i] - half[i], length);
        if (far < best) { best = far; ahead[i] = n; }
      }
    }
  }

  function tell() {
    for (let i = 0; i < count; i++) { cars[i].s = at[i]; cars[i].v = speed[i]; cars[i].off = out[i] === 1; }
  }

  return {
    /** 길마다의 정지선과 교차 구간. 시험이 읽는다. */
    stops, zones,
    /** 50초 동안 못 가서 길에서 뺀 차의 누적 수. 시험이 상한을 본다. */
    get removed() { return removed; },
    /** `seconds` 까지 나아간다. 처음이거나 시각이 되돌아가면 시각에서 자리를 새로 구한다. */
    step(seconds) {
      if (clock === undefined || seconds < clock) { seed(seconds); clock = seconds; tell(); return; }
      const passed = Math.min(most, seconds - clock);
      clock = seconds;
      if (passed <= 0) return;
      const parts = Math.ceil(passed / step - 1e-9), dt = passed / parts;
      for (let part = 1; part <= parts; part++) advance(dt, seconds - passed + dt * part);
      tell();
    },
  };
}
