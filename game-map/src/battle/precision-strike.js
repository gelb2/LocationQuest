// 정본: [수동 전술 지정 타격](../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 정밀공습의 진행. 직선을 고르고, 그 선 바로 위의 전용 저고도 길로 내려와 기총과 로켓으로 한 줄을 긁은 뒤 솟구쳐 사라진다. 그림은 precision-draw.js 다.
import { Vector3 } from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { precisionHits } from './precision-hit.js';
import { flight, flightPose, gone, riseAt } from './precision-flight.js';
import { band, groundUnit, inBand, linePicker } from './precision-line.js';

/** 시각은 발동한 때부터 잰 초다. 기총이 앞서 긁고 로켓이 같은 줄을 뒤따른다. `lead` 는 로켓이 발사대를 떠나 닿기까지의 시간이다. */
export const pass = {
  slots: 2, reach: band.reach,
  guns: { from: 1.95, count: 22, gap: .03 },
  rockets: { from: 2.2, count: 8, gap: .085, lead: .2, blast: .55 },
};
/** 마지막 로켓이 닿는 시각과 기체가 사라지는 시각. */
export const lastHit = pass.rockets.from + (pass.rockets.count - 1) * pass.rockets.gap;
export { gone };
/** 겨눈 편대를 따라 직선이 한 걸음에 옮겨 가는 끝(m). */
const follow = 1;
const aimed = 32;
const none = [];
const earth = [.42, .36, .28], stone = [.3, .27, .23];
const tracer = { heat: 2 }, trail = { heat: 1.8 }, burst = { heat: 1.5 };

/**
 * `craft(i)` 는 풀에 넣을 기체 { root, mounts, fire(쏘는 중인지) }를 만든다. `damage(적, 피해, 자리)`, `crumble(건물, 피해, 자리, 방향)`, `impact(자리, 크기, 소리 없음)` 는 전투의 것이고 `floors` 는 층 판정이다.
 * `sound` 는 { near(통과음의 상태, 남은 초, 자리), guns(자리), rocket(자리), exit() }다. `exit` 는 한 번의 공습에서 마지막 로켓이 닿은 바로 그 걸음에 한 번만 부른다.
 */
export function makePrecision({ field, enemies, tank, craft, damage, crumble, floors, impact, sound }) {
  const pick = linePicker(), pose = { y: 0, pitch: 0, bank: 0 }, chosen = { x: 0, z: 0, dx: 0, dz: 1 };
  const muzzle = new Vector3(), spot = new Vector3(), way = new Vector3(), push = new Vector3(), nearby = [];
  const hits = precisionHits({ field, enemies, damage, crumble, floors, nearby });
  const pool = new ReusePool(pass.slots, i => ({
    ...craft(i), line: { x: 0, z: 0, dx: 0, dz: 1 }, age: 0, base: 0, side: 1, gun: 0, launched: 0, landed: 0,
    ids: new Array(aimed).fill(-1), lastX: new Float64Array(aimed), lastZ: new Float64Array(aimed), count: 0, level: 0, stops: new Float64Array(pass.rockets.count * 3), pass: { loop: null, over: false, away: false },
  }), stop);
  for (const { root } of pool.items) root.visible = false;
  let closed = false;

  function quiet(item) { item.pass.loop?.stop(); item.pass.loop = null; }
  function stop(item) { quiet(item); item.fire(false); item.root.visible = false; item.count = 0; }
  /** 같은 모형으로 다시 나온 적은 번호가 다르다. */
  function find(id) {
    for (let i = 0; i < enemies.length; i++) if (enemies[i]?.id === id) return groundUnit(enemies[i]) ? enemies[i] : undefined;
  }

  /** 전투가 밟은 적 없는 먼 조각에 높이 칸을 만들지 않는 땅 높이. */
  const ground = (x, z) => field.floor ? field.floor(x, z) : field.land(x, z);
  /** 한 방향으로 날 때의 가장 낮은 높이. 땅 위 `flight.low` 이고, 길 위 지붕이 걸리면 길 전체를 올려 `flight.over` 만큼 넘는다. 발동할 때만 부른다. */
  function lift(x, z, dx, dz) {
    const { start, end, step, wide, low, over } = flight;
    let base = ground(x, z) + low;
    for (let p = start; p <= end; p += step) {
      const px = x + dx * p, pz = z + dz * p, houses = field.near?.(px, pz, wide, nearby) ?? none;
      let top = ground(px, pz);
      for (let i = 0; i < houses.length; i++) {
        const b = houses[i];
        if (b.state === 'intact' && field.gap(b, px, pz) <= wide) top = Math.max(top, b.baseY + b.h);
      }
      base = Math.max(base, top + over - riseAt(p));
    }
    return base;
  }
  /** 직선의 두 방향 가운데 낮게 날 수 있는 쪽으로 들어오고, 그 높이를 준다. 같으면 내 전차 뒤에서 앞으로 지나간다. */
  function enter(line) {
    const { x, z, dx, dz } = line, ahead = lift(x, z, dx, dz), back = lift(x, z, -dx, -dz);
    const towards = (x - tank.x) * dx + (z - tank.z) * dz;
    if (!(back < ahead - .5 || Math.abs(back - ahead) <= .5 && towards < 0)) return ahead;
    line.dx = -dx; line.dz = -dz;
    return back;
  }

  function available() { return !closed && Boolean(field.ready) && pool.active < pass.slots; }
  function run(point) {
    if (!available() || !Number.isFinite(point?.x) || !Number.isFinite(point?.z)) return false;
    pick(point, enemies, tank, chosen);
    const base = enter(chosen);
    const item = pool.dequeue(), { line } = item;
    stop(item);
    Object.assign(line, chosen);
    const { x, z, dx, dz } = line;
    item.age = item.gun = item.launched = item.landed = 0;
    item.pass.over = item.pass.away = false;
    item.base = base;
    // 솟구칠 때 땅이 낮은 쪽으로 기운다. 양수는 (-dz, dx) 쪽이다.
    item.side = ground(x + dx * 120 - dz * 60, z + dz * 120 + dx * 60) < ground(x + dx * 120 + dz * 60, z + dz * 120 - dx * 60) ? 1 : -1;
    // 탄착선의 높이는 누른 자리에 가장 가까운 직선 안의 적이 선 층이다.
    item.level = Number.isFinite(point.y) ? point.y : ground(x, z);
    let least = Infinity;
    for (let i = 0; i < enemies.length && item.count < aimed; i++) {
      const e = enemies[i];
      if (!groundUnit(e) || !inBand(line, e.root.position.x, e.root.position.z)) continue;
      const away = Math.hypot(e.root.position.x - point.x, e.root.position.z - point.z);
      if (away < least) { least = away; item.level = e.root.position.y; }
      item.ids[item.count] = e.id; item.lastX[item.count] = e.root.position.x; item.lastZ[item.count++] = e.root.position.z;
    }
    place(item);
    item.renew?.();
    item.root.visible = true;
    return true;
  }

  /** 첫 발을 쏘기 전까지 겨눈 편대가 움직인 만큼 직선을 옮긴다. 방향은 그대로다. */
  function track(item) {
    let x = 0, z = 0, n = 0;
    for (let i = 0; i < item.count; i++) {
      const e = find(item.ids[i]);
      if (!e) continue;
      const { position } = e.root;
      x += position.x - item.lastX[i]; z += position.z - item.lastZ[i]; n++;
      item.lastX[i] = position.x; item.lastZ[i] = position.z;
    }
    if (!n) return;
    const far = Math.hypot(x / n, z / n), share = far > follow ? follow / far : 1;
    item.line.x += x / n * share; item.line.z += z / n * share;
  }
  /** 기체는 늘 지금의 타격선 바로 위에 선다. */
  function place({ root, line, age, base, side }) {
    const p = flight.start + flight.speed * age;
    flightPose(p, base, side, pose);
    root.position.set(line.x + line.dx * p, pose.y, line.z + line.dz * p);
    root.rotation.set(pose.pitch, Math.atan2(line.dx, line.dz), pose.bank, 'YXZ');
  }
  /** 줄 위의 자리. `share` 는 0(들어오는 끝)에서 1(나가는 끝), `side` 는 줄에서 옆으로 비낀 거리(m)다. */
  function onLine({ line, level }, share, side = 0) {
    const s = (share - .5) * band.long, x = line.x + line.dx * s - line.dz * side, z = line.z + line.dz * s + line.dx * side;
    return spot.set(x, field.height(x, z, level + 1), z);
  }
  /** 기체의 총구나 발사대를 `muzzle` 에, 거기에서 `spot` 으로 가는 방향을 `way` 에 적고 거리를 준다. */
  function from({ root, mounts }, mount) {
    muzzle.copy(mounts[mount]).applyQuaternion(root.quaternion).add(root.position);
    const far = way.copy(spot).sub(muzzle).length();
    way.multiplyScalar(1 / Math.max(1e-3, far));
    return far;
  }

  function shoot(item) {
    const i = item.gun++, r = Math.random;
    // 횡분산을 먼저 정해야 예광탄과 탄착점이 같은 자리를 가리킨다.
    onLine(item, i / (pass.guns.count - 1), (r() - .5) * 2.4);
    if (!i) { item.fire(true); sound.guns(item.root.position); }
    const { line: { dx, dz } } = item;
    let far = from(item, 'gun');
    // 길이 막히면 탄착점이 그 앞으로 당겨진다.
    const body = hits.aim(muzzle, way, far, spot);
    if (body) far = muzzle.distanceTo(spot);
    field.spit(muzzle, way, 1.1);
    field.flame(muzzle.x, muzzle.y, muzzle.z, way, far * .8, .3, .07, tracer);
    const dirt = body && body !== 'ground' ? stone : earth;
    // 탄이 닿은 자리의 흙먼지는 진행 방향으로 튄다.
    way.set(dx * .35, 1, dz * .35);
    field.flame(spot.x, spot.y + .1, spot.z, way, 1.8, .6, .1, burst);
    for (let k = 0; k < 2; k++) field.puff(spot.x, spot.y + .4, spot.z, dx * 4 + (r() - .5) * 3, 3.5 + r() * 4, dz * 4 + (r() - .5) * 3, .5, 2.6 + r() * 1.6, .8 + r() * .7, .55, dirt, false, k * .03, .3);
    for (let k = 0; k < 2; k++) field.grain(spot.x, spot.y + .2, spot.z, dx * 5 + (r() - .5) * 6, 5 + r() * 6, dz * 5 + (r() - .5) * 6, .16, .9, stone);
    hits.round(spot, body, push.set(dx, 0, dz));
  }
  function launch(item) {
    const i = item.launched++;
    onLine(item, (i + 1) / pass.rockets.count);
    let far = from(item, i % 2 ? 'rightPod' : 'leftPod');
    if (hits.aim(muzzle, way, far, spot)) far = muzzle.distanceTo(spot);
    spot.toArray(item.stops, i * 3);
    sound.rocket(muzzle, i);
    field.flame(muzzle.x, muzzle.y, muzzle.z, way, far * .7, .8, pass.rockets.lead, trail);
    // 지나간 자리에 연기 줄기가 남는다.
    for (let k = 0; k < 5; k++) { const s = far * (.08 + k * .19); field.puff(muzzle.x + way.x * s, muzzle.y + way.y * s, muzzle.z + way.z * s, way.x * 6, way.y * 6 + .6, way.z * 6, .4, 1.9, .7 + k * .08, .4, .55, false, pass.rockets.lead * (.1 + k * .18)); }
  }
  /** 떠날 때 정한 자리에서 터진다. */
  function land(item) {
    const i = item.landed++, last = i === pass.rockets.count - 1;
    spot.fromArray(item.stops, i * 3);
    impact(spot, pass.rockets.blast, i % 2 === 0);
    try {
      hits.blast(spot, push.set(item.line.dx, 0, item.line.dz));
    } finally {
      if (last) { quiet(item); item.fire(false); sound.exit(); }
    }
  }

  function advance(item, dt) {
    const { guns, rockets } = pass;
    // 시각을 더한 끝자리 오차로 첫 발 뒤에 한 걸음 더 옮기지 않게, 쏜 발의 수로 본다.
    if (!item.gun) track(item);
    item.age += dt;
    // 느린 장에서 한꺼번에 밀린 발도 시각의 차례대로 낸다.
    for (;;) {
      const gun = item.gun < guns.count ? guns.from + item.gun * guns.gap : Infinity;
      const sent = item.launched < rockets.count ? rockets.from + item.launched * rockets.gap - rockets.lead : Infinity;
      const hit = item.landed < rockets.count ? rockets.from + item.landed * rockets.gap : Infinity;
      const next = Math.min(gun, sent, hit);
      if (next > item.age + 1e-9) break;
      const now = item.age;
      item.age = next; place(item); item.age = now;
      if (next === sent) launch(item); else if (next === hit) land(item); else shoot(item);
    }
    place(item);
    // 마지막 착탄 뒤에는 퇴장음만 난다.
    if (item.landed < rockets.count) sound.near(item.pass, -(flight.start / flight.speed + item.age), item.root.position);
  }
  /** 전투의 걸음마다 부른다. 멈춘 동안(dt 0)에는 아무것도 나아가지 않는다. */
  function step(dt) {
    if (!pool.active || !(dt > 0)) return;
    for (let i = pool.first; i !== -1;) {
      const item = pool.items[i];
      i = pool.next[i];
      advance(item, dt);
      if (item.age >= gone) { stop(item); pool.release(item); }
    }
  }
  /** 남은 사격과 피해, 퇴장음까지 거둔다. 도시 복구, 전투를 나갈 때 부른다. */
  function clear() { for (const item of pool.items) stop(item); pool.clear(); }

  return {
    radius: pass.reach, available, run, step, clear, items: pool.items, counts: () => pool.counts(),
    dispose() { closed = true; clear(); },
  };
}
