// 정본: [들이받기와 무너짐](../../../game-mode/README.md#들이받기와-무너짐)
// 건물 하나의 파괴가 지나는 길: 멀쩡함 → 떼어짐 → 금 감 → 기움 → 무너짐 → 잔해 → 가루. 포탄과 밀기는 이 길을 앞으로만 민다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { collapseBuilding } from '../../../game-mode/src/world/buildings.js';
import { clearedKey } from './ground.js';
import { holdOfBuilding } from './hold.js';

/** 적이 맞았을 때 튀는 수(조각·불티), 조각 크기(m), 빠르기(m/s). */
export const chipping = {
  tracer: { chips: 3, sparks: 2, size: .11, speed: 6 }, flak20: { chips: 3, sparks: 2, size: .12, speed: 7 },
  autocannon30: { chips: 6, sparks: 4, size: .15, speed: 8 }, grenade: { chips: 8, sparks: 5, size: .16, speed: 8 }, mlrs: { chips: 8, sparks: 5, size: .16, speed: 8 },
  missile: { chips: 10, sparks: 6, size: .18, speed: 9 }, podMissile: { chips: 16, sparks: 9, size: .22, speed: 11 }, mortar120: { chips: 20, sparks: 11, size: .26, speed: 12 },
  main: { chips: 24, sparks: 13, size: .28, speed: 13 }, losat: { chips: 24, sparks: 13, size: .28, speed: 13 },
};
const concrete = [.23, .215, .195], steel = [.07, .075, .08], soot = [.05, .048, .045], bare = [.42, .43, .45], glowing = [2.4, .85, .2], r = Math.random, spread = n => (r() - .5) * n, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const settleFor = 2;    // 무너진 뒤 이만큼은 잔해가 그대로 남는다(초)
const cracksAt = .35, leansAt = .75; // 버티는 시간의 이만큼이 지나면 금이 가고, 기운다
const fallRoom = 256;   // 함께 무너지고 연기를 내는 건물. 32초에 126채를 무너뜨린 계측의 두 배다

export function wireCrumble() {
  // 부르는 곳은 받은 배열을 바로 풀어 읽는다. 배열은 하나를 계속 쓴다.
  const onEdge = [0, 0, 0, 0], inside = [0, 0], tone = [0, 0, 0], pale = [.62, .59, .54], soil = [.55, .48, .38], nearby = [];
  /** 윤곽선 위의 한 점과 바깥 방향. 변의 길이만큼 자주 뽑힌다. */
  function edge(b) {
    if (!b.edges) { let sum = 0; b.edges = b.ring.slice(1).map((p, i) => [sum += Math.hypot(p[0] - b.ring[i][0], p[1] - b.ring[i][1]), i]); b.round = sum; }
    const want = r() * b.round, { edges } = b;
    let found = 0;
    while (found < edges.length - 1 && edges[found][0] < want) found++;
    const i = edges[found][1], ax = b.ring[i][0], az = b.ring[i][1], bx = b.ring[i + 1][0], bz = b.ring[i + 1][1], t = r(), length = Math.hypot(bx - ax, bz - az) || 1;
    onEdge[0] = ax + (bx - ax) * t; onEdge[1] = az + (bz - az) * t; onEdge[2] = (bz - az) / length; onEdge[3] = -(bx - ax) / length;
    return onEdge;
  }
  const within = b => {
    for (let i = 0; i < 6; i++) { const at = field.turned(b, spread(b.w), spread(b.d)); if (containsPoint(b, at)) return at; }
    inside[0] = b.x; inside[1] = b.z;
    return inside;
  };
  const hueOf = b => b.hue ?? concrete;
  /** 먼지의 색: 콘크리트 회색, 벽 색, 흙색 가운데 하나. */
  const dustOf = b => {
    const pick = r();
    if (pick < .5) return .46 + r() * .12;
    if (pick < .75) return soil;
    const hue = hueOf(b), top = Math.max(hue[0], hue[1], hue[2]);
    for (let i = 0; i < 3; i++) tone[i] = .5 * (hue[i] / top * .4 + pale[i]);
    return tone;
  };
  const wallOf = b => { if (!b.round) edge(b); return b.round * b.h; };
  /** 큰 건물의 덩어리와 벽판(1~3m). */
  const boulder = (b, x, y, z, vx, vy, vz) => { const flat = r() < .55; field.grain(x, y, z, vx, vy, vz, 1 + r() * r() * 1.3, 5 + r() * 3 + b.h * .02, r() < (flat ? .3 : .75) ? concrete : hueOf(b), flat); };
  /** 여러 채가 함께 무너지면 먼지를 나눠 쓴다. */
  const falling = () => { let n = 0; for (let i = 0; i < falls.length; i++) if (!falls[i].ended) n++; return n; };
  const shared = () => 1 / Math.sqrt(Math.max(1, falling()));
  /** 둘레를 빈틈없이 돈다. 간격마다 자리를 흩뜨려 한 줄로 보이지 않게 한다. */
  function around(b, gap, each) {
    for (let i = 1; i < b.ring.length; i++) {
      const [ax, az] = b.ring[i - 1], [bx, bz] = b.ring[i], length = Math.hypot(bx - ax, bz - az);
      for (let u = gap * r(); u < length; u += gap * (.6 + r() * .8)) each(ax + (bx - ax) * u / length, az + (bz - az) * u / length, (bz - az) / length, -(bx - ax) / length);
    }
  }

  /** 벽 전체에서 나는 먼지와 떨어지는 조각. `share` 는 얼마나 버텼는지(0~1). */
  function shed(b, dust, chips, share) {
    const wide = 4 + Math.min(10, Math.sqrt(wallOf(b)) * .1), big = b.isTall && wallOf(b) > 2500;
    for (let i = 0; i < dust; i++) { const [x, z, nx, nz] = edge(b), y = b.baseY + r() * b.h; field.puff(x + nx * .4, y, z + nz * .4, nx * (.5 + r()), -1.4 - r() * 2.6, nz * (.5 + r()), 1.2 + r(), wide * (.8 + r() * .9), 1.9 + r() * 1.8, .2 + share * .24, dustOf(b)); }
    for (let i = 0; i < chips; i++) { const [x, z, nx, nz] = edge(b), y = b.baseY + (.25 + r() * .75) * b.h; if (big && r() < .09 * share) boulder(b, x + nx * .6, y, z + nz * .6, nx * (1 + r() * 2), 0, nz * (1 + r() * 2)); else field.grain(x + nx * .25, y, z + nz * .25, nx * (.5 + r() * 1.8), r() * .8, nz * (.5 + r() * 1.8), .12 + r() * (.22 + share * .26), 2.6 + r() * 2 + b.h * .03, r() < .3 ? concrete : hueOf(b)); }
  }
  /** 맞은 자리 둘레의 벽에 금을 낸다. */
  function split(b, x, z, y, wide) {
    for (let tries = 0; tries < 12; tries++) {
      const [ex, ez, nx, nz] = edge(b);
      if (Math.hypot(ex - x, ez - z) > wide) continue;
      const size = Math.min(b.h * .5, 2.6 + r() * 2.8);
      field.crack(b, ex, clamp(y + spread(wide), b.baseY + size * .5, b.baseY + b.h - size * .55), ez, nx, nz, size);
      return;
    }
  }
  function lean(b, share) {
    if (!b.push || b.isPier) return;
    field.setLean(b, -b.push[1], 0, b.push[0]);
    b.targetLean = Math.max(b.targetLean, .035 + .05 * share);
  }

  const pushed = { b: null, dust: 0, chips: 0, sound: 0 };
  /** 밀고 있는 한 걸음: 떨림, 먼지와 조각, 금, 기움을 지나 버티는 시간이 차면 무너진다. `ours` 는 우리 전차가 미는 것이다. */
  function wear(b, dt, dir, at, ours) {
    if (!b.isPier) field.part(b);
    const was = b.pushed / b.hold;
    b.pushed += dt;
    const share = Math.min(1, b.pushed / b.hold);
    b.shake = Math.max(b.shake, .11 + .2 * share);
    if (ours) late.camShake = Math.max(late.camShake, .02 + .05 * share);
    if (pushed.b !== b) Object.assign(pushed, { b, dust: 0, chips: 0 });
    const size = Math.min(2.2, Math.sqrt((b.round ?? 40) * b.h / 900));
    const wide = 4 + Math.min(10, Math.sqrt(wallOf(b)) * .1);
    pushed.dust += dt * Math.max((16 + 34 * share) * size, wallOf(b) / (wide * wide) * (.35 + .65 * share)); pushed.chips += dt * (24 + 90 * share) * size;
    shed(b, Math.floor(pushed.dust), Math.floor(pushed.chips), share);
    pushed.dust %= 1; pushed.chips %= 1;
    if (share > cracksAt && Math.floor(share * 14) > Math.floor(was * 14)) { const wide = 4 + b.h * share * .5; for (let i = 0; i < 2; i++) split(b, at.x, at.z, b.baseY + 2 + r() * b.h * share * .8, wide); }
    if (share > leansAt) lean(b, (share - leansAt) / (1 - leansAt));
    if (field.clock > pushed.sound) { pushed.sound = field.clock + .42; audio.playBuildingChip(); }
    if (b.pushed >= b.hold) { if (b.isPier) b.fall(); else collapseBuilding(b, dir, at); }
  }
  /** 호위전차가 미는 걸음. 버티는 시간은 우리 전차가 민 것과 함께 쌓인다. 작은 건물이 바로 깨지면 참이다. */
  field.breakInto = (b, dt, dir, at) => {
    b.hold ??= holdOfBuilding(b.item);
    b.push = [dir.x, dir.z];
    if (b.hold) { wear(b, dt, dir, at, false); return false; }
    collapseBuilding(b, dir, at);
    return b.state !== 'intact';
  };

  /** 탱크가 건물이나 부서지는 다리의 기둥(`isPier`, decks.js)에 닿은 걸음(원본 resolveTankBuildingCollisions 자리). 작은 건물은 닿자마자 무너지고, 나머지는 밀고 있는 시간만 쌓인다. */
  // 전차가 실제로 나아간 빠르기. 걸음마다 처음 닿은 때의 자리를 견준다(밀어내기 전이다).
  const held = { tick: NaN, x: 0, z: 0, speed: Infinity };
  field.ram = (b, dt, dx, dz, dist, reach, drive, dir, at) => {
    if (held.tick !== field.tick) {
      const { x, z } = tankRoot.position;
      held.speed = field.tick - held.tick === 1 ? Math.hypot(x - held.x, z - held.z) / dt : Infinity;
      held.tick = field.tick; held.x = x; held.z = z;
    }
    const policy = late.steeringPolicy, way = Math.sign(drive.linearVel || 1);
    if (!b.pushed) field.argos?.obstruction();
    b.hold ??= holdOfBuilding(b.item);
    b.push = [dir.x, dir.z];
    if (!b.hold) {
      policy.vL *= .42; policy.vR *= .42;
      policy.pitchVel -= .44 * way; policy.rollVel += spread(.34);
      if (b.isPier) b.fall(); else collapseBuilding(b, dir, at);
      return;
    }
    let nx = dx / dist, nz = dz / dist;
    if (dist < 1e-4) { const away = Math.hypot(tankRoot.position.x - b.x, tankRoot.position.z - b.z) || 1; nx = (tankRoot.position.x - b.x) / away; nz = (tankRoot.position.z - b.z) / away; }
    tankRoot.position.x += nx * (reach - dist); tankRoot.position.z += nz * (reach - dist);
    const speed = Math.abs(drive.linearVel), into = -(dir.x * nx + dir.z * nz);
    // 비스듬히 스치면 닳지 않는다. 좁아지는 벽 사이에 끼어 나아가지 못하면 스치는 벽도 미는 것으로 센다.
    if (speed < .35 || into <= 0 || into < .3 && !(held.speed < .35)) return;
    if (speed > 2.2) {
      // 달려와 부딪힌 순간.
      late.camShake = Math.min(.45, late.camShake + .05 * speed); policy.pitchVel -= .05 * speed * way;
      shed(b, 8, 26, .3);
      for (let i = 0; i < 7; i++) field.puff(at.x + spread(4), at.y - 1.5 + r() * 3, at.z + spread(4), nx * (2 + r() * 3), r() * 1.4, nz * (2 + r() * 3), 1.6, 5 + r() * 2, 1.8, .42, .52);
    }
    // 궤도가 헛돌며 민다.
    for (const side of ['vL', 'vR']) if (Math.abs(policy[side]) > 1.4) policy[side] = Math.sign(policy[side]) * 1.4;
    wear(b, dt, dir, at, true);
  };

  /** 포탄·폭탄이 때린 자리: 벽 조각과 먼지, 금. 옆 건물에 번진 피해는 그 건물의 벽에만 남는다. */
  field.chip = (b, hit, dir, dmg) => {
    if (dir) b.push = [dir.x, dir.z];
    if (field.gap(b, hit.x, hit.z) > 1.6) return;
    const n = Math.min(18, 3 + Math.round(dmg / 8));
    for (let i = 0; i < n; i++) field.grain(hit.x + spread(1.6), hit.y + spread(1.6), hit.z + spread(1.6), (dir ? -dir.x * 3 : 0) + spread(7), 1 + r() * 4, (dir ? -dir.z * 3 : 0) + spread(7), .12 + r() * .32, 2.4 + r() * 1.6, r() < .4 ? concrete : hueOf(b));
    if (dmg < 20) return;
    for (let i = 0; i < 5; i++) field.puff(hit.x + spread(2), hit.y + spread(2), hit.z + spread(2), spread(3), .5 + r(), spread(3), 1.4, 6, 2.4, .38, .52);
    if (b.group) for (let i = 0; i < 3; i++) split(b, hit.x, hit.z, hit.y, 4);
  };

  /** 시안과 공유하는 바닥 먼지 요청. */
  field.floorDust = (x, y, z, radius, count) => {
    for (let i = Math.ceil(count * .7); i > 0; i--) { const a = r() * 6.3, d = Math.sqrt(r()) * radius, v = .6 + r() * r() * 6, way = a + spread(3.4); field.puff(x + Math.cos(a) * d, y + r() * .8, z + Math.sin(a) * d, Math.cos(way) * v, .3 + r() * 1.3, Math.sin(way) * v, 1.8 + r() * 1.6, 5 + r() * 5, 2 + r() * 1.6, .36, .5, false, r() * .5); }
  };
  let struckAt = -1;
  /** 맞은 적에서 튀는 쇳조각과 불티. 탄이 온 쪽으로 되튀고 위로 솟는다. 연사 탄은 0.05초에 한 번만 낸다. */
  field.armorChips = (p, vel, kind) => {
    const { chips, sparks, size, speed } = chipping[kind] ?? chipping.tracer;
    if (chips <= 3) { if (field.clock - struckAt < .05 && field.clock >= struckAt) return; struckAt = field.clock; }
    const fast = Math.hypot(vel.x, vel.y, vel.z) || 1, bx = -vel.x / fast, by = -vel.y / fast, bz = -vel.z / fast;
    for (let i = 0; i < chips; i++) {
      const v = speed * (.35 + r() * .9), pick = r();
      field.grain(p.x + bx * .3, p.y + .1, p.z + bz * .3, bx * v * .45 + spread(speed * 1.3), by * v * .3 + speed * (.3 + r() * .7), bz * v * .45 + spread(speed * 1.3),
        size * (.5 + r() * r() * 1.2), 1 + r() * 1.3, pick < .35 ? glowing : pick < .75 ? bare : steel);
    }
    for (let i = 0; i < sparks; i++) field.puff(p.x, p.y, p.z, bx * speed * r() + spread(speed * 1.6), speed * (.2 + r() * .8), bz * speed * r() + spread(speed * 1.6), size * .7, .03, .18 + r() * .3, 1, 1, true);
  };
  /** 부서진 차와 적: 쇳조각, 불티, 검은 연기. */
  field.wreckDust = (p, heavy) => {
    for (let i = heavy ? 34 : 20; i > 0; i--) field.grain(p.x + spread(2), p.y + .5 + r(), p.z + spread(2), spread(13), 2 + r() * 7, spread(13), .1 + r() * .3, 2.6 + r() * 2, r() < .5 ? steel : soot);
    for (let i = heavy ? 18 : 10; i > 0; i--) field.puff(p.x + spread(1.5), p.y + .8, p.z + spread(1.5), spread(13), 3 + r() * 8, spread(13), .3, .06, .4 + r() * .6, 1, 1, true);
    for (let i = heavy ? 9 : 5; i > 0; i--) field.puff(p.x + spread(2), p.y + .6 + r(), p.z + spread(2), spread(2.4), 1.6 + r() * 2.4, spread(2.4), 1.2, 5 + r() * 4, 2.6 + r() * 2, .46, .06, false, r() * .9);
  };

  // ── 무너짐 ──
  const falls = [], tip = new THREE.Quaternion(), twist = new THREE.Quaternion(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // 무너짐 기록과 그 안의 층(한 채에 많아야 7층의 두 쪽)은 처음에 잡아 돌려 쓴다.
  const fallStock = new ReusePool(fallRoom, () => ({
    b: null, frame: null, parts: [], lobes: [0, 0, 0], lobed: false, side: [0, 0],
    stock: Array.from({ length: 14 }, () => ({ grp: null, far: false, localY: 0, h: 0, origMats: null })),
    first: 0, low: false, tall: false, v: 0, age: 0, floor: 0, pile: 0, lean: 0, dust: 0, smoke: 0, seep: 0, open: 0, ruin: false, ended: 0,
  }), oldest => forget(falls.indexOf(oldest)));
  /** 순서를 지키며 무너짐 하나를 빼고 기록을 돌려놓는다. */
  function forget(index) {
    const f = falls[index];
    falls.copyWithin(index, index + 1);
    falls.pop();
    empty(f);
  }
  function empty(f) {
    f.b = f.frame = null;
    f.parts.length = 0;
    for (let i = 0; i < f.stock.length; i++) f.stock[i].grp = f.stock[i].origMats = null;
    fallStock.release(f);
  }
  field.fallCounts = () => fallStock.counts();
  const footing = b => Math.max(40, b.w * b.d), puffOf = b => Math.min(19, 5.5 + Math.sqrt(footing(b)) * .22);
  /** 층 하나가 눌려 앉은 순간: 그 이음매의 둘레 전체에서 먼지와 조각이 옆으로 터져 나와 잘린 면을 가린다. */
  function crunch(f, y, strong, part) {
    const { b } = f, area = footing(b), grown = puffOf(b), share = shared(), ox = part?.dx ?? 0, oz = part?.dz ?? 0;
    late.camShake = Math.min(.6, late.camShake + (b.isTall ? .16 : .1) * strong);
    around(b, grown * .42 / (strong * share), (x, z, nx, nz) => { const v = 2 + r() * r() * 11, turn = spread(1.3), c = Math.cos(turn), s = Math.sin(turn); field.puff(x + ox + nx, y + spread(3), z + oz + nz, (nx * c - nz * s) * v, .3 + r() * 1.8, (nx * s + nz * c) * v, grown * (.2 + r() * .16), grown * (.5 + r() * .65), 2.2 + r() * 2 + grown * .08, .62 + r() * .3, dustOf(b), false, r() * .22); });
    for (let i = Math.min(130, 34 + area * .22) * strong; i > 0; i--) { const [x, z, nx, nz] = edge(b); field.grain(x + ox, y + r() * 3, z + oz, nx * r() * 8 + spread(3), r() * 5, nz * r() * 8 + spread(3), .16 + r() * r() * .85, 3.2 + r() * 2.4, r() < .45 ? concrete : hueOf(b)); }
    if (b.isTall) for (let i = Math.min(26, b.round * .12) * strong; i > 0; i--) { const [x, z, nx, nz] = edge(b); boulder(b, x + ox + nx * .5, y + r() * 5, z + oz + nz * .5, nx * (1 + r() * 7) + spread(2), r() * 3.5, nz * (1 + r() * 7) + spread(2)); }
  }
  /** 바닥으로 깔려 흐르는 먼지. 옆 건물이 막은 쪽은 짧게, 트인 길 쪽은 멀리 간다. 방향마다 세기가 달라 고리가 되지 않는다. */
  function surge(f, strong) {
    const { b } = f, grown = puffOf(b), far = Math.min(1, b.h / 40), lobes = f.lobes;
    if (!f.lobed) { f.lobed = true; lobes[0] = r() * 6.3; lobes[1] = r() * 6.3; lobes[2] = 2 + Math.floor(r() * 2); }
    around(b, grown * .34 / (strong * shared()), (x, z, nx, nz) => {
      const turn = spread(1.5), c = Math.cos(turn), s = Math.sin(turn), dx = nx * c - nz * s, dz = nx * s + nz * c, way = Math.atan2(dz, dx), lobe = .55 + .3 * Math.sin(way * lobes[2] + lobes[0]) + .25 * Math.sin(way * 5 + lobes[1]);
      const shut = field.near(x + dx * 11, z + dz * 11, 2).some(o => o !== b && !o.isDeck && o.state === 'intact' && field.gap(o, x + dx * 11, z + dz * 11) < 1);
      const v = (3 + 13 * far * (.3 + r() * .7)) * lobe * (shut ? .3 : 1), size = grown * (.6 + r() * .6);
      field.puff(x + nx * 2 + spread(3), field.land(x, z) + size * (.1 + r() * .14), z + nz * 2 + spread(3), dx * v, .1 + r() * .5, dz * v, size * .35, size, 4.4 + r() * 2.2 + far * 1.8, .5 + r() * .32, dustOf(b), false, r() * .9, .9 + r() * .35);
    });
    // 가운데에서 솟아 잔해를 덮는 구름. 둘레의 것과 이어져 테두리로 남지 않는다.
    for (let i = Math.min(56, footing(b) / (grown * grown * .22)) * strong * shared(); i > 0; i--) { const [x, z] = within(b), size = grown * (.7 + r() * .6); field.puff(x, field.land(x, z) + size * (.12 + r() * .35), z, spread(5), .5 + r() * 2.4, spread(5), size * .4, size, 3.4 + r() * 2.6 + far, .5 + r() * .34, dustOf(b), false, r() * .7, r() * .6); }
  }
  /** 무너지기 시작한다. 층 묶음은 떼어 낼 때 잘라 두었다(ruins.js). */
  field.crash = (b, hit) => {
    const [px, pz] = b.push ?? [1, 0], tall = b.h >= 40, low = !b.isTall;
    b.fellAt = field.clock;
    // 속을 채우던 심은 층과 함께 내려앉지 않는다. 두면 지붕을 뚫고 회색 상자로 선다.
    if (b.coreMesh) b.coreMesh.visible = false;
    audio.playBuildingCollapse(b.isTall);
    field.shock?.(b.x, b.z, .8);
    late.camShake = Math.min(.65, late.camShake + .2);
    for (let t = 0; t < b.tiers.length; t++) {
      const { grp } = b.tiers[t], pieces = grp.userData.cuts ?? grp.children;
      for (let i = 0; i < pieces.length; i++) if (pieces[i].userData.torn) pieces[i].visible = true;
    }
    const f = fallStock.dequeue(), { parts } = f;
    parts.length = 0;
    for (let i = 0; i < b.tiers.length; i++) {
      const tier = b.tiers[i], part = f.stock[i];
      part.grp = tier.grp; part.far = tier.far; part.localY = tier.localY; part.h = tier.h; part.origMats = tier.origMats;
      part.y = tier.localY; part.crushed = 0; part.dx = 0; part.dz = 0; part.lean = 0; part.yaw = 0;
      part.spin = spread(.09); part.slip = .5 + r() * .8; part.wait = tier.far ? .42 + r() * .12 : 0;
      part.done = part.burst = part.half = false; part.v = part.drop = part.top = undefined;
      // 낮은 층부터. 높이가 같으면 떼어 낸 차례를 지킨다.
      let to = parts.length;
      parts.push(part);
      while (to && parts[to - 1].localY > part.localY) { parts[to] = parts[to - 1]; to--; }
      parts[to] = part;
    }
    // 40m 이상도 한 덩이면 바닥부터 무너진다. 떼어 낼 층이 없으면 곧바로 잔해가 드러난다.
    let first = 0;
    if (tall && parts.length > 1) {
      let at = 0;
      while (at < parts.length && parts[at].localY < b.h * .3) at++;
      first = Math.max(1, at === parts.length ? -1 : at);
    }
    const pile = parts[first]?.localY ?? 0;
    f.b = b; f.frame = b.frame; f.first = first; f.low = low; f.tall = tall; f.v = low ? 1.2 : .6; f.floor = first; f.pile = pile;
    f.side[0] = -px; f.side[1] = -pz;
    f.age = f.lean = f.dust = f.smoke = f.seep = f.open = f.ended = 0;
    f.ruin = f.lobed = false;
    falls.push(f);
    if (hit) for (let i = 0; i < 14; i++) field.puff(hit.x + spread(2), hit.y + spread(2), hit.z + spread(2), spread(16), 3 + r() * 8, spread(16), .34, .08, .5 + r() * .6, 1, 1, true);
    shed(b, 14, 60, .8);
    crunch(falls.at(-1), b.baseY + pile + .6, .55);
  };
  /** 한 덩이를 제자리에 놓는다. 눌린 만큼 낮아지고, 맞은 쪽으로 기울며 밀려난다. */
  function pose(f, part, bottom) {
    const { grp, h } = part, left = Math.max(.06, 1 - part.crushed);
    part.y = bottom;
    part.top = bottom + h * left;
    if (f.frame && f.frame.owner !== f.b) return;
    axis.set(f.side[1], 0, -f.side[0]);
    grp.quaternion.copy(tip.setFromAxisAngle(axis, part.lean)).multiply(twist.setFromAxisAngle(up, part.yaw));
    grp.scale.set(1 + part.crushed * .05, left, 1 + part.crushed * .05);
    grp.position.set(part.dx, bottom, part.dz);
  }
  const finish = (f, part) => { part.done = true; if (!f.frame || f.frame.owner === f.b) part.grp.visible = false; };
  /** 낮은 건물: 맞은 쪽 절반이 먼저 꺾여 주저앉고, 나머지 절반이 따라 넘어온다. */
  function lowFall(f, dt) {
    let all = true, nearTop = 0, farTop = 0;
    for (let i = 0; i < f.parts.length; i++) {
      const part = f.parts[i];
      if (part.done) continue;
      all = false;
      part.wait -= dt;
      if (part.wait > 0) { part.dx = spread(.1); part.dz = spread(.1); pose(f, part, part.y); continue; }
      part.v = (part.v ?? .8) + 9.5 * dt;
      part.drop = (part.drop ?? 0) + part.v * dt;
      const under = part.far ? farTop : nearTop, bottom = Math.max(under, part.localY - part.drop), top = part.localY + part.h - part.drop;
      part.crushed = clamp(1 - (top - bottom) / part.h, part.crushed, .94);
      part.lean = Math.min(.62, part.lean + dt * (part.far ? .34 : .62) * (1 + part.localY / f.b.h));
      part.yaw += part.spin * dt * 2; part.dx += f.side[0] * part.slip * dt * 1.8; part.dz += f.side[1] * part.slip * dt * 1.8;
      pose(f, part, bottom);
      const reached = bottom + part.h * (1 - part.crushed) * .8;
      if (part.far) farTop = reached; else nearTop = reached;
      if (part.crushed > .34 && !part.burst) { part.burst = true; crunch(f, f.b.baseY + bottom + 1, .75); }
      if (part.crushed >= .9) finish(f, part);
    }
    return all;
  }
  /** 중간·높은 건물: 한 층 묶음씩 눌려 앉고 위가 맞은 쪽으로 기운 채 따라 내려온다. 층이 눌릴 때마다 잠깐 걸렸다가 다시 빨라진다. */
  function highFall(f, dt) {
    const { parts, b } = f, at = parts[f.floor];
    if (!at) {
      // 꺾인 자리 아래에 남은 층이 마지막으로 눌린다.
      let left;
      for (let i = parts.length - 1; i >= 0 && !left; i--) if (!parts[i].done) left = parts[i];
      if (!left) return true;
      f.v = Math.min(22, f.v + 8 * dt);
      left.crushed = clamp(left.crushed + f.v * dt / left.h, 0, .94); left.lean += .1 * dt;
      pose(f, left, left.localY);
      if (left.crushed >= .9) { crunch(f, b.baseY + left.localY + 1, .8); finish(f, left); f.v *= .6; }
      return false;
    }
    f.v = Math.min(26, f.v + (f.tall ? 7.2 : 7.8) * dt);
    const step = f.v * dt;
    at.crushed = clamp(at.crushed + step / at.h, 0, .94);
    f.lean = Math.min(f.tall ? .34 : .2, f.lean + dt * (f.tall ? .11 : .075) * (1 + f.floor - f.first));
    if (!at.half && at.crushed > .4) { at.half = true; crunch(f, b.baseY + f.pile + 1, .6, at); }
    seep(f, at, dt);
    let bottom = f.pile;
    for (let i = f.floor; i < parts.length; i++) {
      const part = parts[i], high = i - f.floor;
      part.lean = f.lean * (high ? 1 : .5) + (f.tall && high > 1 ? f.lean * .25 * high : 0);
      part.yaw += part.spin * dt;
      part.dx += f.side[0] * part.slip * dt * (.5 + high * .7); part.dz += f.side[1] * part.slip * dt * (.5 + high * .7);
      pose(f, part, bottom);
      // 기운 만큼 윗덩이를 맞은 쪽으로 옮겨 아랫덩이 위에 얹는다.
      if (i + 1 < parts.length) { const carry = Math.sin(part.lean) * (part.top - bottom) * dt * .9; parts[i + 1].dx += f.side[0] * carry; parts[i + 1].dz += f.side[1] * carry; }
      bottom = part.top - .05;
    }
    if (at.crushed >= .9) { crunch(f, b.baseY + f.pile + 1, .9, at); surge(f, .6); finish(f, at); f.floor++; f.pile += at.h * .06; f.v *= .55; }
    return false;
  }
  /** 눌리는 층과 갈라진 이음매에서 이어서 새어 나오는 먼지. */
  function seep(f, at, dt) {
    const { b, parts } = f, grown = puffOf(b), rate = b.round / grown * shared();
    f.seep = (f.seep ?? 0) + dt * rate * 5.5;
    for (; f.seep >= 1; f.seep--) { const [x, z, nx, nz] = edge(b), v = 2 + r() * 6; field.puff(x + at.dx + nx, b.baseY + f.pile + r() * at.h * (1 - at.crushed), z + at.dz + nz, nx * v + spread(3), r() * 1.6, nz * v + spread(3), grown * .3, grown * (.6 + r() * .6), 2 + r() * 2, .62 + r() * .3, dustOf(b)); }
    f.open = (f.open ?? 0) + dt * rate * 3.4;
    for (; f.open >= 1; f.open--) { const part = parts[f.floor + 1 + Math.floor(r() * (parts.length - f.floor - 1))]; if (!part) continue; const [x, z, nx, nz] = edge(b), v = 1 + r() * 4; field.puff(x + part.dx + nx * .5, b.baseY + part.y + (r() < .45 ? spread(2) : r() * part.h), z + part.dz + nz * .5, nx * v, -.4 + r() * 1.2, nz * v, grown * .2, grown * (.45 + r() * .5), 1.8 + r() * 1.8, .5 + r() * .3, dustOf(b)); }
  }
  /** 남은 층을 숨기고 잔해를 세운다. */
  function layDown(f) {
    for (let p = 0; p < f.parts.length; p++) if (!f.parts[p].done) finish(f, f.parts[p]);
    if (!f.ruin) { f.ruin = true; f.b.rubbleMesh = field.rubble(f.b); }
  }
  /** 무너짐에 주는 가장 긴 시간(초). 높은 건물은 층이 초속 26m까지 눌리며 130m는 8.8초, 333m는 15.8초, 555m는 24초에 다 앉는다. */
  const longest = b => Math.max(9, 6 + b.h * .04);
  function settle(dt) {
    for (let i = falls.length - 1; i >= 0; i--) {
      const f = falls[i], { b } = f;
      f.age += dt;
      if (!f.ended) {
        const over = f.low ? lowFall(f, dt) : highFall(f, dt);
        let finished = 0;
        for (let p = 0; p < f.parts.length; p++) if (f.parts[p].done) finished++;
        const done = f.parts.length ? finished / f.parts.length : 1;
        // 첫 층이 다 눌리면 먼지 속에서 잔해가 드러난다.
        if (!f.ruin && (done > (f.low ? .45 : .6) || over)) { f.ruin = true; b.rubbleMesh = field.rubble(b); field.shade(); }
        f.dust += dt * Math.min(46, 14 + b.w * b.d / 30);
        for (; f.dust >= 1; f.dust--) {
          if (r() < .45) { const [x, z, nx, nz] = edge(b), v = 1 + r() * r() * 8, turn = spread(1.7), c = Math.cos(turn), s = Math.sin(turn); field.puff(x, field.land(x, z) + .4 + r() * 1.4, z, (nx * c - nz * s) * v, .2 + r(), (nx * s + nz * c) * v, 2.2 + r() * 2, 7 + r() * 6, 2.6 + r() * 2.2, .4, .5); continue; }
          const [x, z] = within(b), top = b.h * (1 - done); field.puff(x + spread(3), b.baseY + r() * Math.max(2, top), z + spread(3), spread(4), .6 + r() * 3, spread(4), 2.4 + r() * 2, 6 + r() * 5, 2.4 + r() * 2, .4, r() < .25 ? .2 : .52);
        }
        if (over || f.age > longest(b)) { if (!over) layDown(f); surge(f, f.low ? .6 : 1); f.ended = field.clock; b.state = 'ruined'; b.fellAt = field.clock; field.shade(); }
      } else {
        // 잔해에서 한동안 오르는 연기와 먼지.
        f.smoke += dt * Math.max(2.4, Math.min(9, footing(b) / 130)) * shared();
        for (; f.smoke >= 1; f.smoke--) { const [x, z] = within(b); field.puff(x, field.land(x, z) + .8, z, spread(.8), .8 + r(), spread(.8), 2, Math.max(5, puffOf(b) * .8) + r() * 3, 3.4 + r() * 2, .34, r() < .25 ? .16 : dustOf(b)); }
        if (field.clock - f.ended > 7) forget(i);
      }
    }
  }
  field.fallingNow = falling;
  /** 조각이 닫힌 건물의 무너짐을 바로 끝낸다. 남기면 닫힌 조각에 잔해를 세우고, 조각의 자료를 기록이 붙든다. */
  field.endFall = b => {
    for (let i = falls.length - 1; i >= 0; i--) if (falls[i].b === b) forget(i);
    if (b.state === 'collapsing') { b.state = 'ruined'; b.fellAt = field.clock; }
  };

  // ── 잔해를 다시 밀기 ──
  // 탱크의 발밑(앞 궤도는 좁고 뒤 궤도는 넓다). `more` 는 조각의 반지름이다.
  const under = (x, z, more) => {
    const { x: tx, z: tz } = tankRoot.position, sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y), dx = x - tx, dz = z - tz, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    return Math.abs(lx) < (lz > 2.8 ? 3.9 : 6.2) + more && lz > -7 - more && lz < 8.6 + more;
  };
  /** 조각 하나를 더 잘게 깨고 가루로 날린다. */
  function powder(x, y, z, size, hue) {
    for (let i = Math.min(12, 4 + Math.round(size * 2.4)); i > 0; i--) field.grain(x + spread(size), y + r() * size * .5, z + spread(size), spread(3.4), .6 + r() * 2.4, spread(3.4), .08 + r() * Math.min(.34, size * .11), .9 + r() * 1.1, hue);
    for (let i = size > 2 ? 3 : 2; i > 0; i--) field.puff(x + spread(size), y + .4, z + spread(size), spread(4), .8 + r() * 2, spread(4), 1.4 + size * .3, 5 + size * .9, 1.8 + r() * 1.6, .5, .5, false, r() * .2);
  }
  /** 남아 있는 잔해를 밀면 닿은 것부터 두 걸음에 세 개까지 가루가 된다. */
  function grind() {
    const { x: tx, z: tz } = tankRoot.position, policy = late.steeringPolicy;
    if (Math.abs(policy.vL) + Math.abs(policy.vR) < .6) return;
    let left = 3;
    for (const b of field.near(tx, tz, 11, nearby)) {
      if (b.isDeck || b.state !== 'ruined' || !b.rubbleMesh || field.clock - b.fellAt < settleFor) continue;
      const data = b.rubbleMesh.userData, { scraps, points, cuts } = data;
      for (let i = scraps.length - 1; i >= 0 && left > 0; i--) {
        if (scraps[i] === false) continue;
        const at = i * 5, x = points[at], y = points[at + 1], z = points[at + 2], size = points[at + 3];
        if (!under(x, z, Math.min(1.6, size * .4))) continue;
        field.groundParts.erase(data, i);
        powder(x, Math.max(y, field.land(x, z)), z, size, points[at + 4] ?? concrete);
        left--;
      }
      if (left > 0) for (const wall of cuts) if (bite(b, wall)) { left--; break; }
      for (let u = -3; u <= 3; u++) for (let v = -4; v <= 4; v++) { const x = tx + u * 2, z = tz + v * 2; if (under(x, z, -.4) && field.gap(b, x, z) < 2) (b.cleared ??= new Set()).add(clearedKey(x, z)); }
    }
  }
  /** 들쭉날쭉 남은 벽에서 궤도에 닿은 칸 하나를 떼어 낸다. */
  function bite(b, wall) {
    const at = wall.geometry.attributes.position, { array } = at, { count } = wall.geometry.drawRange;
    for (let i = 0; i < count; i += 6) {
      const k = i * 3;
      if (array[k + 1] === -1e4) continue;
      let x = 0, y = -Infinity, z = 0;
      for (let c = 0; c < 6; c++) { x += array[k + c * 3] / 6; y = Math.max(y, array[k + c * 3 + 1]); z += array[k + c * 3 + 2] / 6; }
      if (!under(x + b.x, z + b.z, .5)) continue;
      for (let c = 0; c < 6; c++) { array[k + c * 3] = array[k]; array[k + c * 3 + 1] = -1e4; array[k + c * 3 + 2] = array[k + 2]; }
      at.addUpdateRange(k, 18); at.needsUpdate = true;
      powder(x + b.x, b.baseY + Math.max(.3, y * .5), z + b.z, 1.6, hueOf(b));
      field.shade();
      return true;
    }
    return false;
  }

  field.updateCrumble = dt => { settle(dt); if (field.tick % 2 === 0) grind(); };
  /** 탐색으로 나갈 때 무너지던 건물을 마저 내려놓는다. 층은 숨고 잔해가 드러난다. */
  field.endFalls = () => {
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i], { b } = f;
      if (f.ended) continue;
      layDown(f);
      f.ended = b.fellAt = field.clock;
      b.state = 'ruined';
    }
  };
  field.clearCrumble = () => {
    while (falls.length) empty(falls.pop());
    pushed.b = null;
  };
}
