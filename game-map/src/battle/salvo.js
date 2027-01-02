// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
import { Vector3 } from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { salvoGeometry } from './salvo-model.js';
import { cleared, finish, interval, salvoArt, salvoStrips, streaks, travel } from './salvo-art.js';

// 한 번 충전한 게이지로 네 번까지 겹쳐 쓴다. 연기가 다 흩어질 때까지 칸을 잡는다.
const slots = 4;
const groundUnit = e => e?.alive && (e.kind === 'heavy' || e.kind === 'light') && !e.isJet && !e.escort;
/** 한 발의 피해, 건물 피해, 사거리(m), 나타나는 자리의 수평 거리와 높이(m). */
export const strike = { damage: 260, building: 320, range: 280, out: 150, up: 220 };
/** 시작점 둘레의 건물(m), 땅 위 높이(m), 지붕 위 여유(m), 돌아 보는 방향의 수. */
const open = 12, high = 30, above = 12, turns = 12;
/** 표적의 반지름에 더해, 이 안에 들면 벽을 더 보지 않는 거리(m). */
const fuse = 1.4;
// 한 프레임 안에서만 쓰고 넘기지 않는다.
const point = new Vector3(), way = new Vector3(), around = [];

export function makeSalvo({ field, enemies, tank, launch, burst, impact, damage, crumble, paint, light }) {
  const model = salvoGeometry(), shapes = salvoStrips();
  function prepare() {
    const ends = [];
    for (let i = 0; i < streaks; i++) ends.push(new Vector3());
    return {
      art: salvoArt(model, shapes, paint, light), ends, ids: new Array(streaks), sounded: false,
      departed: new Uint8Array(streaks), done: new Uint8Array(streaks), swept: new Float64Array(streaks),
    };
  }
  const pool = new ReusePool(slots, prepare, retire);
  const meshes = pool.items.flatMap(({ art }) => art.meshes);
  const chosen = new Array(streaks);
  let closed = false;

  // 모형은 다시 쓰지만 등장 번호는 매번 다르다. 판정과 그림이 같은 번호를 본다.
  function find(id) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.id === id && groundUnit(e)) return e;
    }
  }
  const reachable = e => groundUnit(e) && Math.hypot(e.root.position.x - tank.x, e.root.position.z - tank.z) <= strike.range;
  function available() { return !closed && field.ready && enemies.some(reachable); }
  const sideOf = (i, end) => Math.atan2(tank.z - end.z, tank.x - end.x) + (i % 2 ? 1 : -1) * (1.13 + i * .09);
  function lay(item, i, side, y) {
    const end = item.ends[i];
    item.art.place(i, end.x + Math.cos(side) * strike.out, y, end.z + Math.sin(side) * strike.out, end);
  }
  function run() {
    if (!available()) return false;
    let count = 0;
    for (let pass = 0; pass < 2 && count < streaks; pass++) {
      const kind = pass === 0 ? 'heavy' : 'light';
      for (let j = 0; j < enemies.length && count < streaks; j++) {
        const e = enemies[j];
        if (reachable(e) && e.kind === kind) chosen[count++] = e;
      }
    }
    const item = pool.dequeue();
    item.sounded = false;
    item.departed.fill(0);
    item.done.fill(0);
    item.swept.fill(0);
    for (let i = 0; i < streaks; i++) {
      const e = chosen[i % count], end = item.ends[i];
      item.ids[i] = e.id;
      end.copy(e.root.position).y += e.aimY ?? 1;
      // 떠날 때 길을 다시 고른다. 그때까지는 그려지지 않는다.
      lay(item, i, sideOf(i, end), end.y + strike.up);
    }
    chosen.fill(null);
    item.art.show();
    launch();
    return true;
  }

  /** 길의 `from`~`to` 를 1m 이하의 걸음으로 훑는다. 막히면 막은 것을 주고, 닿은 길의 몫을 `hitU` 에, 자리를 `point` 에 둔다. */
  let hitU = 0;
  function sweep(art, i, from, to, end, near) {
    const steps = Math.ceil((to - from) * art.speed(i));
    let clear = from;
    for (let s = 1; s <= steps; s++) {
      const u = from + (to - from) * s / steps;
      art.at(i, u, point);
      if (point.distanceToSquared(end) <= near * near) return null;
      let body = field.blocker(point.x, point.y, point.z, undefined, field.floor);
      if (!body) { clear = u; continue; }
      let blocked = u;
      for (let k = 0; k < 6; k++) {
        const mid = (clear + blocked) / 2;
        art.at(i, mid, point);
        const found = field.blocker(point.x, point.y, point.z, undefined, field.floor);
        if (found) { blocked = mid; body = found; } else clear = mid;
      }
      hitU = blocked;
      art.at(i, blocked, point);
      return body;
    }
    return null;
  }
  /** 떠나는 발의 길을 고른다. 시작점이 허공인 방향 가운데 막히지 않은 첫 길, 없으면 표적에 가장 가까이에서 막히는 길이다. */
  function depart(item, i, near) {
    const end = item.ends[i], first = sideOf(i, end), y = end.y + strike.up;
    let best, furthest = -1, roof = -Infinity;
    for (let k = 0; k < turns; k++) {
      const side = first + k * Math.PI * 2 / turns, x = end.x + Math.cos(side) * strike.out, z = end.z + Math.sin(side) * strike.out;
      let shut = y - field.floor(x, z) < high;
      const buildings = field.near(x, z, open, around);
      for (let j = 0; j < buildings.length; j++) {
        const b = buildings[j];
        if (b.state !== 'intact' || field.gap(b, x, z) >= open) continue;
        roof = Math.max(roof, b.baseY + b.h);
        if (y < b.baseY + b.h + above) shut = true;
      }
      if (shut) continue;
      lay(item, i, side, y);
      if (!sweep(item.art, i, 0, 1, end, near)) return;
      if (hitU > furthest) { furthest = hitU; best = side; }
    }
    if (best !== undefined) lay(item, i, best, y);
    else {
      const x = end.x + Math.cos(first) * strike.out, z = end.z + Math.sin(first) * strike.out;
      lay(item, i, first, Math.max(y, roof + above, field.floor(x, z) + high));
    }
  }
  function blamed(act, target, amount, at, push) {
    const prior = field.blame;
    field.blame = 'cruiseSalvo';
    try { act(target, amount, at, push); }
    finally { field.blame = prior; }
  }
  function advance(item, age) {
    if (!item.sounded && age >= travel) { item.sounded = true; burst(); }
    const { art } = item;
    for (let i = 0; i < streaks; i++) {
      if (item.done[i]) continue;
      const end = item.ends[i], e = find(item.ids[i]);
      if (e) {
        end.copy(e.root.position).y += e.aimY ?? 1;
        art.move(i, end);
      }
      if (age < i * interval) continue;
      const near = e ? e.radius + fuse : 0;
      if (!item.departed[i]) { item.departed[i] = 1; depart(item, i, near); }
      const arrived = age >= travel + i * interval, u = arrived ? 1 : (age - i * interval) / travel;
      const body = sweep(art, i, item.swept[i], u, end, near);
      if (body) {
        item.done[i] = 1;
        art.at(i, Math.max(0, hitU - .01), way);
        way.subVectors(point, way).normalize();
        art.stop(i, hitU);
        art.burst(i, point, hitU);
        impact(point, .68, true);
        if (body !== 'ground' && !body.lasting) blamed(crumble, body, strike.building, point, way);
      } else if (arrived) {
        item.done[i] = 1;
        art.burst(i, end);
        impact(end, .68, true);
        if (e) blamed(damage, e, strike.damage, end);
      } else item.swept[i] = u;
    }
  }
  // 칸을 돌려쓰기 전에 이미 받은 발동을 마저 처리한다. 작전 종료 때는 남은 피해도 취소한다.
  function retire(item) { advance(item, finish); item.art.show(false); }
  function update(dt) {
    if (!pool.active || !(dt > 0)) return;
    for (let i = pool.first; i !== -1;) {
      const item = pool.items[i];
      i = pool.next[i];
      const age = item.art.age.value += dt;
      advance(item, age);
      if (age >= cleared) {
        item.art.show(false);
        pool.release(item);
      }
    }
  }
  function warm(on) {
    for (const mesh of meshes) mesh.visible = on;
  }
  function clear() { pool.clear(); warm(false); }
  function dispose() {
    if (closed) return;
    closed = true;
    clear();
    for (const shape of [model, shapes.flame, shapes.plume]) shape.dispose();
    paint.dispose();
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  return { available, run, update, warm, clear, dispose, meshes, counts: () => pool.counts() };
}
