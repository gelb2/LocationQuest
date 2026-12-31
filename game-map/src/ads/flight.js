// 정본: [광고비행기의 비행](../../../SKY-ADS-CANON.md#광고비행기의-비행)
// 광고비행기의 비행. 기체를 점 하나로 보고, 기울인 만큼만 방향이 바뀐다. THREE 없는 계산이라 node 시험에서도 돈다.
// 방향각: 앞쪽 = (−sin yaw, 0, −cos yaw). 기울기는 왼쪽으로 돌 때(방향각이 늘 때) 양수다.
export const gravity = 9.81;
const degree = Math.PI / 180;

/**
 * 매체의 값(m·초·라디안). `range`: 카메라 앞에서 지나가는 거리, `runs`: 한 번 떠서 지나가는 횟수, `clear`·`least`: 지붕과 땅에서 띄우는 높이, `ahead`·`look`: 앞길을 미리 보는 시간과 간격.
 * `range`는 가로 화면 1190×710·755×297·746×420(세로 시야각 47°)에서 광고가 화면의 1.5%를 넘게 정했다. 가장 납작한 755×297에서 정면으로 현수막 2.2%, 비행선 2.1%다.
 * 비행선은 방향타로 돌아 몸이 기울지 않는다(`level`). `bank`는 한 바퀴 반지름 150m에 맞는 값이다.
 */
export const craft = Object.freeze({
  transport: Object.freeze({ speed: 28, bank: 15 * degree, roll: 8 * degree, range: 110, runs: 2, clear: 25, least: 60, climb: 8, sink: 3, ahead: 48, look: .4, level: false }),
  // 농업기 Piper PA-25 Pawnee. 현수막이 기체보다 20m 아래에 처져 지붕에서 그만큼 더 띄운다.
  duster: Object.freeze({ speed: 22, bank: 15 * degree, roll: 12 * degree, range: 110, runs: 2, clear: 35, least: 65, climb: 5, sink: 3, ahead: 80, look: .5, level: false }),
  airship: Object.freeze({ speed: 12, bank: Math.atan(144 / (gravity * 150)), roll: 1.5 * degree, range: 120, runs: 1, clear: 30, least: 60, climb: 3, sink: 2, ahead: 120, look: .8, level: true }),
});
/** 견인줄 76m(250피트)와 현수막의 무게(kg)·항력 계수·면적(㎡). */
export const tow = Object.freeze({ line: 76, weight: 84, drag: .02, area: 523 });
const adHeightRatio = .8;
const adGap = 5;

export function adFlightAltitude(surfaceY, previousY, minimumY = surfaceY) {
  return Math.max(minimumY, surfaceY + (previousY - surfaceY) * adHeightRatio);
}

/** 기존 처짐도 같은 비율로 낮춘다. 수평 비행에서 줄 길이는 수평 거리와 처짐을 이은 76m다. */
export function adTowGeometry({ speed }) {
  const previousSlope = tow.weight * gravity / (.5 * 1.225 * speed * speed * tow.area * tow.drag);
  const drop = adFlightAltitude(0, tow.line * previousSlope);
  const span = Math.sqrt(tow.line ** 2 - drop ** 2);
  const bridle = span * (1 - 6 / tow.line);
  return { span, drop, bridle, slope: drop / span };
}

export function adFlightFloor(spec, surfaceY, roofY, clearance) {
  const previousY = Math.max(surfaceY + spec.least, roofY + spec.clear);
  return adFlightAltitude(surfaceY, previousY, Math.max(surfaceY, roofY) + clearance);
}

export function adFlightClearance(spec, { below, halfWidth }, bannerHeight = 0) {
  const bank = spec.level ? 0 : spec.bank;
  const body = below + halfWidth * Math.sin(bank);
  const banner = bannerHeight ? adTowGeometry(spec).drop + bannerHeight / 2 : 0;
  // 높이를 Float32 배열에 적을 때 아래로 반올림되더라도 5m를 확보한다.
  return Math.max(body, banner) + adGap + .001;
}

/** 기울기 `bank`로 돌 때의 반지름. */
export const turnRadius = ({ speed, bank }) => speed * speed / (gravity * Math.tan(bank));

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (value, goal, step) => value + Math.max(-step, Math.min(step, goal - value));

/** 한 걸음: 지나갈 선을 보고 기울여 돌고 앞으로 간다. 높이는 다루지 않아 앞길을 미리 셀 때도 쓴다. */
function steer(at, spec, dt) {
  const { px, pz, dx, dz, fx, fz, reach } = at.line, radius = turnRadius(spec) * 1.15, back = at.phase === 'back';
  const sx = back ? -dx : dx, sz = back ? -dz : dz, ox = back ? px + fx * 2 * radius : px, oz = back ? pz + fz * 2 * radius : pz;
  const gone = (at.x - ox) * sx + (at.z - oz) * sz, look = gone + spec.speed * 4;
  if (gone > reach) {
    if (back) { at.phase = 'run'; at.run++; }
    else if (at.run < spec.runs) at.phase = 'back';
    else at.phase = 'leave';
  }
  let error = wrap(Math.atan2(-(ox + sx * look - at.x), -(oz + sz * look - at.z)) - at.yaw);
  if (at.phase === 'leave') error = 0;
  // 거의 반대쪽을 볼 때는 늘 카메라에서 먼 쪽으로 돌아 나가고, 돌아올 때도 같은 쪽으로 돈다.
  if (Math.abs(error) > 1.9) error = Math.abs(error) * (dx * fz - dz * fx < 0 ? 1 : -1);
  at.bank = toward(at.bank, Math.max(-spec.bank, Math.min(spec.bank, error)), spec.roll * dt);
  at.yaw = wrap(at.yaw + gravity * Math.tan(at.bank) / spec.speed * dt);
  at.x -= Math.sin(at.yaw) * spec.speed * dt; at.z -= Math.cos(at.yaw) * spec.speed * dt;
}

/**
 * 지켜야 할 높이를 24m 칸마다 기억한다. 짚는 점을 부를 때마다 칸 안에서 옮겨, 여러 번 보는 동안 좁은 건물과 모서리까지 찾는다.
 * 칸은 128×128(3km 네모)이고 멀어진 칸 자리를 새 칸이 쓴다.
 */
export function heightMemory(floor, cell = 24, side = 128) {
  const high = new Float32Array(side * side), holds = new Float64Array(side * side).fill(NaN);
  let count = 0;
  const slot = (x, z) => {
    const i = Math.floor(x / cell), j = Math.floor(z / cell), at = (i & side - 1) + (j & side - 1) * side, name = i * 65536 + j;
    if (holds[at] !== name) { holds[at] = name; high[at] = -Infinity; }
    return at;
  };
  return (x, z) => {
    count = (count + 1) % 4096;
    const sx = x + ((count * .7548776662 + .5) % 1 - .5) * cell, sz = z + ((count * .5698402910 + .5) % 1 - .5) * cell, height = floor(sx, sz), at = slot(sx, sz);
    if (height > high[at]) high[at] = height;
    return Math.max(height, high[slot(x, z)]);
  };
}

/** 높이를 정할 때 보는 길 양옆(m). 앞으로 보는 시간은 매체의 `ahead`(초), 간격은 `look`이다. 멀수록 넓게, 끝에서는 `widen`m 더 본다. 실제 길이 미리 센 길에서 조금 벗어나도 옆 건물이 갑자기 들어오지 않는다. */
const beside = 22, widen = 20;
const ghost = { x: 0, z: 0, yaw: 0, bank: 0, phase: 'run', run: 0, line: null }, past = new Float32Array(3);
/**
 * 지붕과 땅을 피하는 데 지금 필요한 높이. 앞으로 날 길을 미리 세어, 높은 건물까지 남은 시간에 오를 수 있는 만큼을 뺀다.
 * 지나온 길 위에는 현수막이 아직 있으므로 `trailing`m 뒤까지는 다 넘는 높이를 지킨다. `floor(x, z)`: 그 자리에서 지켜야 할 높이.
 */
export function neededHeight(flight, floor, trailing, leading = 0) {
  const { spec } = flight, rate = spec.climb * .6;
  let need = -Infinity;
  const look = (x, z, yaw, spare, wide = beside) => { const ox = Math.cos(yaw) * wide, oz = -Math.sin(yaw) * wide; for (let k = -1; k <= 1; k += .5) need = Math.max(need, floor(x + ox * k, z + oz * k) - spare); };
  for (const key in ghost) ghost[key] = flight[key];
  look(ghost.x, ghost.z, ghost.yaw, 0);
  for (let t = spec.look; t <= spec.ahead; t += spec.look) {
    steer(ghost, spec, spec.look);
    // 기수를 드는 데 걸리는 시간을 뺀다.
    look(ghost.x, ghost.z, ghost.yaw, Math.max(0, t - 5 - leading / spec.speed) * rate, beside + t / spec.ahead * widen);
  }
  for (let s = 12; s < trailing; s += 12) { flight.behind(s, past, 0); look(past[0], past[2], flight.yaw, 0); }
  if (trailing > 0) { flight.behind(trailing, past, 0); look(past[0], past[2], flight.yaw, 0); }
  return need;
}

/** 지도가 새로 읽은 장애물도 실제 기체와 지나온 견인 경로의 높이와 대조한다. */
export function hasAdFlightRoom(flight, [x, y, z], hull, tower, tail = 0, bannerSize = []) {
  const { spec, yaw, pitch } = flight, sin = Math.sin(yaw), cos = Math.cos(yaw);
  const rollDrop = spec.level ? 0 : hull.halfWidth * Math.abs(Math.sin(flight.bank)), pitchY = Math.sin(pitch);
  const view = (px, pz, below, width) => {
    const dx = cos * width, dz = -sin * width, limit = below - adGap;
    return tower(px, pz) <= limit && tower(px + dx, pz + dz) <= limit && tower(px - dx, pz - dz) <= limit;
  };
  const run = s => view(x - sin * s, z - cos * s, y + s * pitchY - hull.below - rollDrop, hull.halfWidth);
  if (!run(0)) return false;
  const count = Math.ceil((hull.nose + hull.tail) / 12);
  for (let i = 0; i <= count; i++) if (!run(-hull.tail + i * (hull.tail + hull.nose) / count)) return false;
  if (!tail) return true;

  const [width, height] = bannerSize, { span, slope, bridle } = flight.tow, wave = spec.speed * .021;
  const clearAt = s => {
    flight.behind(tail + s, past, 0);
    const bottom = past[1] - Math.min(s, span) * slope - (s >= bridle ? height / 2 : 0);
    return view(past[0], past[2], bottom, wave);
  };
  // 6m 이하 간격으로 천과 줄을 보며 천의 앞대와 뒤끝은 빠짐없이 짚는다.
  if (!clearAt(span)) return false;
  const end = span + width, steps = Math.ceil(end / 6);
  for (let i = 0; i <= steps; i++) if (!clearAt(end * i / steps)) return false;
  return true;
}

/** 띄울 때 견주는 거리(지나가는 거리의 배수). 낮게 눕힌 전투 카메라에는 가까운 선이 화면 위로 벗어나므로 먼 선까지 본다. 끝(336m)은 전투의 안개가 짙어지기 전이다. */
const farther = [1, .8, 1.2, 1.4, 2, 2.8];
/** 고른 선을 띄우기 전에 다시 훑는 횟수. */
const sweeps = 8;
/**
 * 지나갈 선을 골라 띄운다. 정한 거리와 그 둘레의 거리를 차례로, 좌우 두 방향씩 견줘, 지붕을 넘는 높이가 화면 안에 드는 첫 선을 쓴다. 없으면 가장 낮게 올려다보는 선이다.
 * 한 번 부를 때 선 하나만 견준다. 띄웠으면 true, 더 견줘야 하면 false다. `turn`: 0부터 센 부른 차례.
 * `from`: 카메라 자리와 수평 앞쪽 { x, y, z, fx, fz }. `heightAt(range, top)`: 그 거리에서 광고가 화면에 드는 높이(`top`이면 가장 높은 값). `reachAt(range)`: 화면 밖까지의 거리.
 */
export function launchAcross(flight, turn, from, heightAt, reachAt, floor, trailing, leading = 0) {
  if (!turn) { flight.steepest = Infinity; flight.sweep = 0; }
  const chosen = flight.sweep > 0 || turn >= farther.length * 2;
  const range = chosen ? flight.range : flight.spec.range * farther[turn >> 1], way = chosen ? flight.way : turn % 2 ? -1 : 1, wanted = heightAt(range, false);
  flight.launch(across(from, range, way, reachAt(range)), wanted);
  const height = Math.max(wanted, neededHeight(flight, floor, trailing, leading));
  if (chosen) {
    if (++flight.sweep <= sweeps) return false;
    flight.launch(flight.line, height);
    return true;
  }
  const seen = height <= heightAt(range, true), steep = (height - from.y) / range;
  if (seen || steep < flight.steepest) { flight.steepest = steep; flight.range = range; flight.way = way; }
  if (seen) flight.sweep = 1;
  return false;
}
/** 돌아가는 길에 다음 선을 지금 카메라 앞으로 옮긴다. 새 길의 건물을 제때 넘지 못하면 그대로 둔다. 지킬 높이를 돌려준다. */
export function aimAgain(flight, from, reachAt, floor, trailing, leading = 0) {
  const { line } = flight, need = neededHeight(flight, floor, trailing, leading);
  if (flight.phase !== 'back' || !from) return need;
  Object.assign(before, line);
  flight.aim(across(from, flight.range, flight.way, reachAt(flight.range)));
  const next = neededHeight(flight, floor, trailing, leading);
  if (next <= Math.max(flight.y, need)) return next;
  flight.aim(before);
  return need;
}
const before = {};
const drawn = { px: 0, pz: 0, dx: 1, dz: 0, fx: 0, fz: -1, reach: 0 };
/** 카메라 앞 `range`m를 가로지르는 선. `way`가 1이면 화면 왼쪽에서 오른쪽, −1이면 반대다. */
export function across({ x, z, fx, fz }, range, way, reach) {
  drawn.fx = fx; drawn.fz = fz; drawn.dx = -fz * way; drawn.dz = fx * way;
  drawn.px = x + fx * range; drawn.pz = z + fz * range; drawn.reach = reach;
  return drawn;
}

/** 광고비행기 하나의 상태. 지나온 자리를 고리 배열에 적어 줄과 현수막이 그 길을 따라간다. */
export function makeFlight(spec, trail = 512, step = 1 / 60) {
  const path = new Float32Array(trail * 3);
  let head = 0, left = 0;
  const flight = {
    spec, tow: adTowGeometry(spec), x: 0, y: 0, z: 0, yaw: 0, bank: 0, pitch: 0, goalY: 0, phase: 'out', run: 0, range: spec.range, way: 1, steepest: 0, sweep: 0,
    // 지나갈 선: 카메라 앞의 점(px, pz)을 (dx, dz) 쪽으로 지난다. (fx, fz)는 카메라에서 먼 쪽이고 돌아가는 길이 그쪽에 있다.
    line: { px: 0, pz: 0, dx: 1, dz: 0, fx: 0, fz: -1, reach: 200 },
    /** 화면 밖에서 시작한다. */
    launch(line, y) {
      Object.assign(flight.line, line);
      const { px, pz, dx, dz, reach } = flight.line;
      flight.x = px - dx * reach; flight.z = pz - dz * reach; flight.y = flight.goalY = y;
      flight.yaw = Math.atan2(-dx, -dz); flight.bank = flight.pitch = 0;
      flight.phase = 'run'; flight.run = 1; left = 0;
      // 지나온 길을 곧은 선으로 채운다.
      for (let i = 0; i < trail; i++) { const back = i * spec.speed * step, at = (head - i + trail) % trail * 3; path[at] = flight.x - dx * back; path[at + 1] = y; path[at + 2] = flight.z - dz * back; }
    },
    /** 선을 따라 얼마나 갔는가(m). 지나갈 점이 0이다. */
    along() { const { px, pz, dx, dz } = flight.line; return (flight.x - px) * dx + (flight.z - pz) * dz; },
    /** 다음에 지나갈 선을 새로 정한다. 카메라가 움직였을 때 돌아가는 길에서 부른다. */
    aim(line) { Object.assign(flight.line, line); },
    step(dt) { for (left += Math.min(dt, .1); left >= step; left -= step) advance(); },
    /** 그릴 자리. 걸음과 걸음 사이의 남은 시간만큼 앞으로 옮겨 화면 주기가 달라도 떨리지 않는다. */
    shown(out) {
      const ahead = spec.speed * left;
      out[0] = flight.x - Math.sin(flight.yaw) * ahead; out[1] = flight.y + Math.tan(flight.pitch) * ahead; out[2] = flight.z - Math.cos(flight.yaw) * ahead;
    },
    /** 그린 자리에서 `s`m 뒤, 지나온 길 위의 자리를 `out`의 `at`부터 쓴다. */
    behind(s, out, at) {
      const back = Math.max(0, Math.min(trail - 2, s / (spec.speed * step) - left / step)), whole = Math.floor(back), part = back - whole;
      const a = (head - whole + trail) % trail * 3, b = (head - whole - 1 + trail) % trail * 3;
      for (let k = 0; k < 3; k++) out[at + k] = path[a + k] + (path[b + k] - path[a + k]) * part;
    },
  };
  function advance() {
    steer(flight, spec, step);
    const rise = Math.max(-spec.sink, Math.min(spec.climb, (flight.goalY - flight.y) * 1.2));
    flight.pitch = toward(flight.pitch, Math.atan(rise / spec.speed), .1 * step);
    flight.y += Math.tan(flight.pitch) * spec.speed * step;
    head = (head + 1) % trail;
    path[head * 3] = flight.x; path[head * 3 + 1] = flight.y; path[head * 3 + 2] = flight.z;
  }
  return flight;
}
