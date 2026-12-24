// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 호위전차의 이동. 우리 전차 둘레의 자리를 지키고, 자리가 없으면 지나온 길을, 멀어지면 도로를 따라온다.
import * as THREE from '../compat/three.js';
import { fordPace, restFord, waterUnder } from '../../../game-map/src/battle/ford.js';
import { crossing } from '../../../game-map/src/battle/navigation-graph.js';
import { nearbyRoadSpawns } from '../../../game-map/src/battle/road-spawn.js';

export const march = Object.freeze({
  ring: [16, 22], hold: [11, 28],     // 십자 자리의 거리(m)와 그 자리를 그대로 지키는 범위
  // 교전 중에는 산개와 집결을 번갈아 한다. 한 대마다 거리(m), 십자 방향에서 벗어나는 각도(도), 속도 배율을 따로 뽑고, `again` 초마다 다시 뽑는다. `lasts` 는 그 대형이 이어지는 시간(초)이다.
  spread: Object.freeze({ reach: [18, 26], aside: 40, gait: [.6, 1], again: [3, 7], lasts: [9, 14] }),
  gather: Object.freeze({ reach: [14, 17], aside: 12, gait: [.75, 1], again: [3, 5], lasts: [4, 7] }),
  chaseFrom: 45, chaseTo: 28,         // 이보다 멀면 빨라지고, 이 안에 들면 원래 속도로 돌아온다
  lead: 1.2, keepUp: [4, 20, 1.5],     // 우리 전차가 달릴 때 앞질러 잡는 시간(초). 자리에서 4~20m 뒤처지면 속도를 1.5배까지 올린다
  convoy: 3, coast: .5,                // 우리 전차가 1.2초에 이만큼(m) 넘게 갈 때, 뒤쪽 자리로는 돌아가지 않고 우리 전차의 이 배율 속도로 앞을 보고 가며 기다린다
  turn: 1.2, gain: 6, brake: 12,      // 도는 빠르기(rad/초), 가속과 감속(m/초²)
  think: .5, stuckFor: 4, forceFor: 6, // 길을 다시 정하는 간격, 막혔다고 보는 시간, 그 뒤 곧장 밀고 가는 시간(초)
  rejoin: 30, direct: 160,             // 지나온 길로 되돌아가는 거리와, 우리 전차까지 곧장 갈 수 있는지 살피는 거리(m)
  lost: 4, land: 30,                   // 곧장 갈 수 없을 만큼 멀어진 채 화면 밖에 있으면 이 시간(초) 뒤 우리 전차가 지나온 길로 옮긴다. 우리 전차에서 떨어질 거리(m)
  half: 1.62,                          // 궤도 사이 거리의 절반(m)
});
/** 앞뒤 두 원으로 본 차체. 두 원을 합친 길이 8m, 폭 4.8m 다. */
export const body = Object.freeze({ at: 1.6, r: 2.4, round: 3.2, tank: 6.2 });
/** 물과 물가의 땅을 재는 궤도 네 끝. 땅의 기울기를 재는 자리(roads.js 의 seat)와 같은 길이다. */
export const feet = [[march.half, 2.6], [-march.half, 2.6], [march.half, -2.6], [-march.half, -2.6]];
const sides = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180].map(degrees => degrees * Math.PI / 180);
const trailSize = 256, trailGap = 2.5;
export const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const dir = new THREE.Vector3(), contact = new THREE.Vector3(), spot = new THREE.Vector3();
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const between = ([low, high]) => low + Math.random() * (high - low);

/** 뒤처진 적과 같은 추격 배율(battle/roads.js 의 pace). */
export const chasePace = (top, own) => Math.max(3, 1.5 * top / own);

/** `tank` 는 우리 전차의 root, `policy` 는 그 주행 값이다. */
export function createMarch({ field, tank, enemies, units, policy }) {
  const trailX = new Float64Array(trailSize), trailY = new Float64Array(trailSize), trailZ = new Float64Array(trailSize);
  const around = [], struck = [], roadside = { heavy: [], light: [] };
  let wasX = 0, wasZ = 0, leadX = 0, leadZ = 0;
  let shape = march.gather, shapeUntil = 0;
  let laid = 0; // 지금까지 적은 발자국 수. 칸은 이 수를 나눈 나머지다.

  function track(dt) {
    const { x, y, z } = tank.position, step = Math.hypot(x - wasX, z - wasZ), moving = step > .02 && step < 1;
    const ease = Math.min(1, dt * 3);
    leadX += ((moving ? (x - wasX) / dt * march.lead : 0) - leadX) * ease;
    leadZ += ((moving ? (z - wasZ) / dt * march.lead : 0) - leadZ) * ease;
    wasX = x; wasZ = z;
    const last = (laid - 1) % trailSize;
    const gap = laid ? Math.hypot(x - trailX[last], z - trailZ[last]) : Infinity;
    if (gap < trailGap) return;
    if (gap > 30) laid = 0;
    trailX[laid % trailSize] = x; trailY[laid % trailSize] = y; trailZ[laid % trailSize] = z;
    laid++;
  }

  /** 높이 `y` 에서 밟을 상판이 없는 물인지. */
  const wet = (x, z, y) => field.water(x, z) === 1 && !field.deckAt(x, z, y + .5);
  const afloat = unit => unit.ford.phase > 0;
  /** 차체가 설 수 있는 땅인지. `wade` 면 물도 된다. */
  function free(x, z, y, room, wade = false) {
    if (!field.ready2(x, z) || !wade && wet(x, z, y)) return false;
    field.near(x, z, 4, around);
    for (let i = 0; i < around.length; i++) {
      const b = around[i];
      if (!b.isDeck && !b.over && b.state === 'intact' && y < b.baseY + b.h && field.gap(b, x, z) < room) return false;
    }
    return true;
  }
  /**
   * 곧장 갈 수 있는지. 건물, 물, 단차와 우리 전차를 피한다. `wade` 면 물로도 건너고, 물을 지나는 길에서는 우리 전차처럼 강둑의 단차를 가리지 않는다.
   * 상판에서 마른땅으로는 내려서지 않는다. `goalY` 를 주면 그 높이에 이르는 길만 고른다. 다리 밑에서 상판 위의 자리를 잡지 않는다.
   */
  function clear(unit, gx, gz, wade = false, goalY) {
    const p = unit.root.position, t = tank.position, dx = gx - p.x, dz = gz - p.z, n = Math.ceil(Math.hypot(dx, dz) / 3);
    let y = p.y, near = Math.hypot(p.x - t.x, p.z - t.z), crossed = afloat(unit), steep = false;
    for (let i = 1; i <= n; i++) {
      const x = p.x + dx * i / n, z = p.z + dz * i / n, away = Math.hypot(x - t.x, z - t.z);
      if (away < 9.6 && away < near || !free(x, z, y, 2.6, wade)) return false;
      near = away;
      const h = field.height(x, z, y + .5), water = wade && wet(x, z, y);
      if (water) crossed = true;
      else if (Math.abs(h - y) > 1.4) {
        if (!wade || h < y && field.deckAt(x - dx / n, z - dz / n, y + .5)) return false;
        if (h < y || !field.deckAt(x, z, y + .5)) steep = true; // 비탈 아래에서 상판에 오르는 것은 단차가 아니다
      }
      y = h;
    }
    return (!steep || crossed) && (goalY === undefined || Math.abs(goalY - y) <= 4);
  }
  function taken(unit, x, z) {
    for (let i = 0; i < units.length; i++) {
      const other = units[i];
      if (other !== unit && other.live && other.way === 'post' && Math.hypot(other.goalX - x, other.goalZ - z) < 9) return true;
    }
    return false;
  }
  /** 네 대 가운데 하나라도 적을 겨누는지. */
  function engaged() {
    for (let i = 0; i < units.length; i++) if (units[i].live) for (let g = 0; g < units[i].guns.length; g++) if (units[i].guns[g].target) return true;
    return false;
  }
  /** 대형을 정하고, 때가 된 기체는 자리와 속도를 새로 뽑는다. 적이 없고 우리 전차가 서 있으면 뽑지 않고 자리를 지킨다. */
  function reform(unit) {
    const { clock } = field, fighting = engaged();
    if (!fighting) { if (shape !== march.gather) { shape = march.gather; shapeUntil = 0; } }
    else if (clock >= shapeUntil) { shape = shape === march.spread ? march.gather : march.spread; shapeUntil = clock + between(shape.lasts); }
    if (unit.shapeOf === shape && (clock < unit.reformAt || !fighting && Math.hypot(leadX, leadZ) < 1)) return false;
    // 대형이 바뀌어도 네 대가 한꺼번에 움직이지 않게 저마다 늦게 따른다.
    if (unit.shapeOf !== shape && unit.shapeOf) { unit.shapeOf = shape; unit.reformAt = clock + Math.random() * 1.5; return false; }
    unit.shapeOf = shape; unit.reformAt = clock + between(shape.again);
    unit.reach = between(shape.reach); unit.gait = between(shape.gait);
    unit.aside = (Math.random() * 2 - 1) * shape.aside * Math.PI / 180;
    return true;
  }
  /** 그 자리의 우리 전차 높이까지 갈 수 있는지. 마른땅만 볼 때는 높이를 따지지 않는다. */
  const reaches = (unit, x, z, wade) => clear(unit, x, z) || wade && clear(unit, x, z, true, field.height(x, z, tank.position.y + .5));
  function choosePost(unit, wade) {
    const swim = field.ford.phase > 0, moved = reform(unit);
    const t = tank.position, home = Math.atan2(unit.post.x, unit.post.z) + unit.aside, cx = t.x + leadX, cz = t.z + leadZ;
    if (!moved && unit.way === 'post' && Math.hypot(leadX, leadZ) < 1) {
      const away = Math.hypot(unit.goalX - t.x, unit.goalZ - t.z);
      if (away > march.hold[0] && away < march.hold[1] && !taken(unit, unit.goalX, unit.goalZ) && free(unit.goalX, unit.goalZ, t.y, 2.6, swim) && reaches(unit, unit.goalX, unit.goalZ, wade)) return true;
    }
    for (let r = -1; r < march.ring.length; r++) for (let i = 0; i < sides.length; i++) {
      const a = home + sides[i], reach = r < 0 ? unit.reach : march.ring[r], x = cx + Math.sin(a) * reach, z = cz + Math.cos(a) * reach;
      if (taken(unit, x, z) || !free(x, z, t.y, 2.6, swim) || Math.abs(field.height(x, z, t.y + .5) - t.y) > 4 || !reaches(unit, x, z, wade)) continue;
      unit.goalX = x; unit.goalZ = z;
      return true;
    }
    return false;
  }
  /** 가까운 발자국으로 되돌아간다. 다리 밑에서는 위의 발자국을 고르지 않는다. */
  function chooseTrail(unit, wade) {
    const p = unit.root.position;
    let best = -1, least = march.rejoin, under = false;
    for (let i = Math.max(0, laid - trailSize); i < laid; i++) {
      const away = Math.hypot(trailX[i % trailSize] - p.x, trailZ[i % trailSize] - p.z);
      if (away > least) continue;
      if (trailY[i % trailSize] - field.height(trailX[i % trailSize], trailZ[i % trailSize], p.y + .5) > 1.4) under = true;
      else { least = away; best = i; }
    }
    if (best < 0) return under && chooseAshore(unit);
    const x = trailX[best % trailSize], z = trailZ[best % trailSize], broken = trailWet(best);
    if (!clear(unit, x, z) && !((wade || broken || under) && clear(unit, x, z, true))) return false;
    unit.step = best; unit.ashore = under;
    unit.wade = wade || broken;
    return true;
  }
  /** 발자국 `from` 앞 20m 안에 물이 있는지. 우리 전차가 물로 건넜거나 그 뒤에 다리가 끊긴 곳이다. */
  function trailWet(from) {
    for (let i = from; i < Math.min(laid, from + 9); i++) if (wet(trailX[i % trailSize], trailZ[i % trailSize], trailY[i % trailSize])) return true;
    return false;
  }
  /** 물속이나 다리 밑에 있으면 다리에 오르기 전의 발자국으로 돌아간다. 끊긴 곳보다 앞의 발자국은 고르지 않는다. */
  function chooseAshore(unit) {
    const p = unit.root.position;
    let best = -1, least = march.direct;
    for (let i = laid - 1; i >= Math.max(0, laid - trailSize); i--) {
      const x = trailX[i % trailSize], y = trailY[i % trailSize], z = trailZ[i % trailSize];
      if (wet(x, z, y)) break;
      const away = Math.hypot(x - p.x, z - p.z);
      if (away < least && Math.abs(field.height(x, z, p.y + .5) - y) <= 1.4 && !wet(x, z, p.y)) { least = away; best = i; }
    }
    if (best < 0 || !clear(unit, trailX[best % trailSize], trailZ[best % trailSize], true)) return false;
    unit.step = best;
    return unit.ashore = true;
  }
  /** 가로막는 것이 없으면 길을 돌지 않고 우리 전차 쪽으로 곧장 간다. */
  function chooseDirect(unit, wade) {
    const p = unit.root.position, t = tank.position, away = Math.hypot(p.x - t.x, p.z - t.z);
    if (away > march.direct || away < march.ring[1]) return false;
    const share = march.ring[0] / away, x = t.x + (p.x - t.x) * share, z = t.z + (p.z - t.z) * share;
    if (taken(unit, x, z) || !reaches(unit, x, z, wade)) return false;
    unit.goalX = x; unit.goalZ = z;
    return true;
  }
  function chooseRoad(unit) {
    const t = tank.position;
    if (unit.road && unit.step < unit.road.length && (field.clock < unit.roadAt || Math.hypot(unit.roadX - t.x, unit.roadZ - t.z) < 20)) return true;
    if (field.clock < unit.roadAt) return false;
    unit.roadAt = field.clock + 4; unit.roadX = t.x; unit.roadZ = t.z; unit.step = 0;
    const found = field.roadTo('heavy', unit.root.position) ?? field.roadTo('light', unit.root.position) ?? field.roadTo('civil', unit.root.position);
    unit.road = found ? field.lanePath(found.points, 0) : null; unit.roadLong = found?.metres ?? Infinity;
    return Boolean(unit.road?.length);
  }
  /**
   * 성한 다리가 있으면 다리로 건넌다. 물로 드는 때는 우리 전차나 자신이 이미 물에 있을 때, 우리 전차가 지나온 길이 물이거나 끊겼을 때,
   * 도로로 도는 길이 없거나 우리 전차가 작은 강을 건너는 기준(`crossing`)보다 길 때다.
   */
  function think(unit) {
    const p = unit.root.position, t = tank.position, away = Math.hypot(p.x - t.x, p.z - t.z);
    const wade = unit.wade = afloat(unit) || field.ford.phase > 0;
    unit.thinkAt = field.clock + march.think; unit.ashore = false;
    unit.coast = Math.hypot(leadX, leadZ) > march.convoy && clear(unit, p.x + leadX, p.z + leadZ, wade);
    if (field.clock < unit.forceUntil) {
      // 우리 전차가 있던 자리에 가서 서지 않게 목표를 지금 자리로 고쳐 잡는다.
      unit.way = 'force'; unit.goalX = t.x; unit.goalZ = t.z;
      return;
    }
    if (away < march.chaseFrom && choosePost(unit, wade)) { unit.way = 'post'; return; }
    if (chooseDirect(unit, wade)) { unit.way = 'post'; return; }
    if (afloat(unit)) {
      // 물에서 다시 도로를 찾으면 떠난 강둑으로 되돌아간다. 다리로 오를 수 없으면 우리 전차 쪽으로 건넌다.
      if (chooseAshore(unit)) { unit.way = 'trail'; return; }
      unit.way = away > march.ring[0] ? 'force' : 'wait';
      unit.goalX = t.x; unit.goalZ = t.z;
      return;
    }
    if (chooseTrail(unit, wade)) { unit.way = 'trail'; return; }
    if (unit.way !== 'road') unit.step = 0;
    const road = (unit.way === 'road' || away > 20) && chooseRoad(unit);
    if (away > 20 && (!road || unit.roadLong > crossing) && (away < march.chaseFrom && choosePost(unit, true) || chooseDirect(unit, true))) { unit.way = 'post'; unit.wade = true; return; }
    if (road) { unit.way = 'road'; return; }
    unit.way = away > 24 ? 'force' : 'wait';
    unit.wade = unit.way === 'force' && !field.deckAt(t.x, t.z, t.y + .5);
    unit.goalX = t.x; unit.goalZ = t.z;
  }

  /** 길이 막혀 따라오지 못하는 기체를 화면에 보이지 않는 동안 우리 전차가 지나온 길로 옮긴다. 시간제한이 없어 그대로 두면 부서지지도 싸우지도 않고 자리만 차지한다. 물을 건너고 있으면 옮기지 않는다. */
  function regroup(unit, dt) {
    const p = unit.root.position, t = tank.position;
    unit.lostFor = Math.hypot(p.x - t.x, p.z - t.z) > march.direct && !(afloat(unit) && unit.speed > .35) && field.unseen(p, 6) ? unit.lostFor + dt : 0;
    if (unit.lostFor < march.lost) return;
    unit.lostFor = march.lost - march.think;
    search: for (let i = laid - 1; i >= Math.max(0, laid - trailSize); i--) {
      const x = trailX[i % trailSize], z = trailZ[i % trailSize], away = Math.hypot(x - t.x, z - t.z);
      if (away < march.land || away > march.direct) continue;
      for (let u = 0; u < units.length; u++) if (units[u] !== unit && units[u].live && Math.hypot(units[u].root.position.x - x, units[u].root.position.z - z) < 9) continue search;
      const y = field.height(x, z, t.y + .5);
      spot.set(x, y, z);
      if (!field.unseen(spot, 8) || !free(x, z, y, 2.6)) continue;
      p.copy(spot); unit.root.rotation.y = Math.atan2(t.x - x, t.z - z);
      unit.speed = unit.lostFor = unit.thinkAt = unit.forceUntil = 0; unit.way = 'wait'; unit.road = null; restFord(unit.ford);
      return;
    }
  }

  /** 다른 호위전차와 9m 넘게 떨어져 우리 전차와 같은 높이에 설 수 있으면 `out` 에 적는다. */
  function seated(x, z, out, roadY = NaN) {
    const t = tank.position, y = field.height(x, z, t.y + .5);
    if (Math.abs(y - t.y) > 4 || Math.abs(roadY - y) > 2 || !free(x, z, y, 2.6, field.ford.phase > 0)) return false;
    for (let u = 0; u < units.length; u++) if (units[u].live && Math.hypot(units[u].root.position.x - x, units[u].root.position.z - z) < 9) return false;
    out.at.set(x, y, z);
    return true;
  }
  /**
   * 화면을 다시 연 뒤 설 자리. 우리 전차에서 가까운 도로 위이고, 길을 따라 우리 전차가 보는 쪽을 본다. 둘레에 도로가 없거나 모두 막혔으면 우리 전차 둘레의 빈 땅이다.
   * 도로망을 받기 전이거나 설 곳이 없으면 false 다.
   */
  function stand(unit, out) {
    if (!field.roadsReady()) return false;
    const t = tank.position, yaw = tank.rotation.y;
    let least = march.chaseFrom, found = false;
    for (const kind in roadside) {
      const spawns = field.networks?.[kind]?.spawns, spots = spawns?.spots;
      nearbyRoadSpawns(spawns, t.x, t.z, march.chaseFrom, roadside[kind]);
      for (let i = 0; i < roadside[kind].length; i++) {
        const s = roadside[kind][i] * 5, x = spots[s], z = spots[s + 1], away = Math.hypot(x - t.x, z - t.z), along = spots[s + 4];
        if (away < march.hold[0] || away >= least || !seated(x, z, out, spots[s + 2])) continue;
        least = away; found = true; spot.copy(out.at);
        out.heading = Math.abs(wrap(along - yaw)) < Math.PI / 2 ? along : wrap(along + Math.PI);
      }
    }
    if (found) { out.at.copy(spot); return true; }
    const home = Math.atan2(unit.post.x, unit.post.z);
    for (let r = 0; r < march.ring.length; r++) for (let i = 0; i < sides.length; i++) {
      if (!seated(t.x + Math.sin(home + sides[i]) * march.ring[r], t.z + Math.cos(home + sides[i]) * march.ring[r], out)) continue;
      out.heading = yaw;
      return true;
    }
    return false;
  }

  const aim = { on: false, x: 0, z: 0, left: 0 };
  /** 이번 걸음에 향할 곳과 멈출 때까지 남은 거리. */
  function steer(unit) {
    const p = unit.root.position, t = tank.position;
    aim.on = false;
    if (unit.way === 'post') {
      aim.x = unit.goalX; aim.z = unit.goalZ; aim.left = Math.hypot(aim.x - p.x, aim.z - p.z) - 1.5;
    } else if (unit.way === 'force') {
      aim.x = unit.goalX; aim.z = unit.goalZ; aim.left = Math.hypot(aim.x - p.x, aim.z - p.z) - 14;
    } else if (unit.way === 'trail') {
      let rank = 0;
      const own = Math.hypot(p.x - t.x, p.z - t.z);
      for (let i = 0; i < units.length; i++) {
        const other = units[i];
        if (other !== unit && other.live && other.way === 'trail' && Math.hypot(other.root.position.x - t.x, other.root.position.z - t.z) < own) rank++;
      }
      unit.step = Math.max(unit.step, laid - trailSize, 0);
      while (unit.step < laid - 1 && !(unit.ashore && trailY[unit.step % trailSize] - p.y > 1.4) && Math.hypot(trailX[unit.step % trailSize] - p.x, trailZ[unit.step % trailSize] - p.z) < 5) unit.step++;
      if (unit.step >= laid) { unit.thinkAt = 0; return; }
      aim.x = trailX[unit.step % trailSize]; aim.z = trailZ[unit.step % trailSize]; aim.left = unit.ashore ? Infinity : own - 13 - rank * 10;
    } else if (unit.way === 'road') {
      const { road } = unit;
      while (unit.step < road.length && Math.hypot(road[unit.step][0] - p.x, road[unit.step][1] - p.z) < 5) unit.step++;
      if (unit.step >= road.length) { unit.road = null; unit.roadAt = 0; unit.thinkAt = 0; return; }
      aim.x = road[unit.step][0]; aim.z = road[unit.step][1]; aim.left = Math.hypot(p.x - t.x, p.z - t.z) - 14;
    } else return;
    aim.on = aim.left > 0;
  }

  /** 자기 속도로 가다가 자리에서 뒤처진 만큼 빨라진다. */
  const keepUp = (left, gait) => { const [from, to, most] = march.keepUp; return gait + (most - gait) * clamp((left - from) / (to - from), 0, 1); };
  /** 물이거나 끊긴 상판 밖이라 들어서지 않을 자리인지. 물로 건너는 중이면 물과 강둑은 지나고, 상판에서 마른땅으로 떨어지는 자리만 막는다. */
  function barred(unit, x, z) {
    if (!field.ready2(x, z)) return true;
    const p = unit.root.position, water = wet(x, z, p.y), low = field.height(x, z, p.y + .5) < p.y - 2.4;
    return unit.wade || afloat(unit) ? low && !water && Boolean(field.deckAt(p.x, p.z, p.y + .5)) : water || low;
  }
  function shift(unit, x, z) {
    if (barred(unit, x, z)) return false;
    unit.root.position.x = x; unit.root.position.z = z;
    return true;
  }
  function separate(unit) {
    const p = unit.root.position;
    for (let i = 0; i < units.length; i++) {
      const other = units[i];
      if (other === unit || !other.live) continue;
      const q = other.root.position, dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), over = body.round * 2 - d;
      if (over <= 0 || Math.abs(p.y - q.y) > 4) continue;
      const nx = d > .01 ? dx / d : unit.post.x, nz = d > .01 ? dz / d : unit.post.z;
      shift(unit, p.x + nx * over * .5, p.z + nz * over * .5);
    }
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || e.kind === 'air' || !e.root.visible) continue;
      const q = e.root.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), over = body.round * 2 - d;
      if (over <= 0 || Math.abs(p.y - q.y) > 4) continue;
      const nx = d > .01 ? dx / d : 1, nz = d > .01 ? dz / d : 0, x = q.x + nx * over, z = q.z + nz * over;
      if (free(x, z, q.y, 1)) { q.x = x; q.z = z; }
      else shift(unit, p.x - nx * over, p.z - nz * over);
    }
    const t = tank.position, dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz), over = body.round + body.tank - d;
    if (over > 0 && Math.abs(p.y - t.y) < 4) shift(unit, p.x + (d > .01 ? dx / d : unit.post.x) * over, p.z + (d > .01 ? dz / d : unit.post.z) * over);
  }
  /** 닿은 건물 밖으로 물러나고, 그쪽으로 나아가고 있으면 민다. */
  function buildings(unit, dt) {
    const p = unit.root.position, sin = Math.sin(unit.root.rotation.y), cos = Math.cos(unit.root.rotation.y);
    for (let end = 1; end >= -1; end -= 2) {
      field.near(p.x + sin * body.at * end, p.z + cos * body.at * end, 4, struck);
      for (let i = 0; i < struck.length; i++) {
        const b = struck[i];
        if (b.isDeck || b.over || b.state !== 'intact' || p.y > b.baseY + b.h) continue;
        const x = p.x + sin * body.at * end, z = p.z + cos * body.at * end, [tx, tz] = field.touch(b, x, z);
        let dx = x - tx, dz = z - tz, d = Math.hypot(dx, dz);
        if (d >= body.r) continue;
        const over = body.r - d;
        if (d < 1e-3) { dx = x - b.x; dz = z - b.z; d = Math.hypot(dx, dz) || 1; }
        const nx = dx / d, nz = dz / d;
        shift(unit, p.x + nx * over, p.z + nz * over);
        if (unit.speed < .35 || -(sin * nx + cos * nz) < .3) continue;
        dir.set(sin, 0, cos); contact.set(tx, b.baseY + 3, tz);
        unit.pushing = field.clock;
        unit.speed = field.breakInto(b, dt, dir, contact) ? unit.speed * .42 : Math.min(unit.speed, 1.4);
      }
    }
  }

  function step(unit, dt) {
    const { root } = unit, p = root.position, was = root.rotation.y, fromX = p.x, fromZ = p.z;
    field.seat(unit, dt);
    unit.swung = 0;
    if (unit.fall) { unit.speed = 0; return; }
    unit.ford.ahead = waterUnder(field, feet, p.x, p.z, p.y, root.rotation.y);
    regroup(unit, dt);
    if (field.clock >= unit.thinkAt) think(unit);
    const away = Math.hypot(p.x - tank.position.x, p.z - tank.position.z), top = policy.maxFwd * fordPace(unit.ford);
    if (away > march.chaseFrom) unit.chasing = true; else if (away < march.chaseTo) unit.chasing = false;
    steer(unit);
    let want = 0;
    // 달리는 중에 뒤에 잡힌 자리로 돌아가면 제자리에서 맴돌다 뒤처진다. 자리가 따라올 때까지 늦춰 간다.
    const convoy = Math.hypot(leadX, leadZ);
    if (aim.on && unit.way === 'post' && convoy > march.convoy && (aim.x - p.x) * leadX + (aim.z - p.z) * leadZ < 0) {
      aim.on = false;
      const err = wrap(Math.atan2(leadX, leadZ) - root.rotation.y);
      root.rotation.y += clamp(err, -march.turn * dt, march.turn * dt);
      if (unit.coast) want = convoy / march.lead * march.coast * Math.max(0, Math.cos(err));
    }
    if (aim.on) {
      const err = wrap(Math.atan2(aim.x - p.x, aim.z - p.z) - root.rotation.y), pace = unit.chasing ? chasePace(top, top) : keepUp(aim.left, unit.way === 'post' ? unit.gait : 1);
      const rate = march.turn * Math.min(1.6, pace), off = Math.abs(err), far = Math.hypot(aim.x - p.x, aim.z - p.z);
      root.rotation.y += clamp(err, -rate * dt, rate * dt);
      want = Math.min(top * pace * Math.max(.12, Math.cos(Math.min(1.45, off))), Math.sqrt(2 * march.brake * .5 * aim.left) + .4);
      if (off > .2) want = Math.min(want, Math.max(1, rate * far / (2 * Math.sin(Math.min(1.5, off))))); // 도는 원 안에 목표가 들어오면 늦춘다
    }
    unit.speed += clamp(want - unit.speed, -march.brake * dt, march.gain * dt * (unit.chasing ? 1.6 : 1));
    const sin = Math.sin(root.rotation.y), cos = Math.cos(root.rotation.y);
    if (unit.speed > .05 && barred(unit, p.x + sin * 4.2, p.z + cos * 4.2)) { // 앞바퀴가 닿을 자리
      unit.speed = 0;
      if (field.clock < unit.forceUntil) unit.forceUntil = 0;
      if (unit.thinkAt > field.clock + .2) unit.thinkAt = field.clock + .2;
    }
    if (unit.speed > .01) shift(unit, p.x + sin * unit.speed * dt, p.z + cos * unit.speed * dt);
    separate(unit);
    if (unit.speed > .05 || p.x !== fromX || p.z !== fromZ) buildings(unit, dt);
    const mx = p.x - fromX, mz = p.z - fromZ, ahead = mx * sin + mz * cos, turned = wrap(root.rotation.y - was) * march.half;
    unit.vx = mx / dt; unit.vz = mz / dt; unit.swung = wrap(root.rotation.y - was);
    if (Math.abs(ahead) + Math.abs(turned) > 1e-4) unit.shape.roll?.(ahead - turned, ahead + turned);
    // 가려는데 나아가지 못하면 건물을 밀고 곧장 간다.
    if (field.clock - unit.markAt > march.stuckFor) {
      if (aim.on && field.clock >= unit.forceUntil && Math.hypot(p.x - unit.markX, p.z - unit.markZ) < 1) { unit.forceUntil = field.clock + march.forceFor; unit.thinkAt = 0; }
      unit.markAt = field.clock; unit.markX = p.x; unit.markZ = p.z;
    }
  }
  return { track, step, stand, clear, free, reset() { laid = 0; leadX = leadZ = shapeUntil = 0; shape = march.gather; } };
}
