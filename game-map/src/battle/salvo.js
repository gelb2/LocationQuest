// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
import { Vector3 } from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { salvoGeometry } from './salvo-model.js';
import { cleared, finish, interval, salvoArt, salvoStrips, streaks, travel } from './salvo-art.js';

// 한 번 충전한 게이지로 네 번까지 겹쳐 쓴다. 연기가 다 흩어질 때까지 칸을 잡는다.
const slots = 4;
const groundUnit = e => e?.alive && (e.kind === 'heavy' || e.kind === 'light') && !e.isJet && !e.escort;

export function makeSalvo({ field, enemies, tank, launch, burst, impact, damage, paint, light }) {
  const model = salvoGeometry(), shapes = salvoStrips();
  function prepare() {
    const ends = [];
    for (let i = 0; i < streaks; i++) ends.push(new Vector3());
    return { art: salvoArt(model, shapes, paint, light), ends, ids: new Array(streaks), next: 0, count: 0 };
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
  function available() { return !closed && field.ready && enemies.some(groundUnit); }
  function run() {
    if (!available()) return false;
    let count = 0;
    for (let pass = 0; pass < 2 && count < streaks; pass++) {
      const kind = pass === 0 ? 'heavy' : 'light';
      for (let j = 0; j < enemies.length && count < streaks; j++) {
        const e = enemies[j];
        if (groundUnit(e) && e.kind === kind) chosen[count++] = e;
      }
    }
    const item = pool.dequeue();
    item.next = 0;
    item.count = count;
    for (let i = 0; i < streaks; i++) {
      const e = chosen[i % count], end = item.ends[i];
      item.ids[i] = e.id;
      end.copy(e.root.position).y += e.aimY ?? 1;
      const side = Math.atan2(tank.z - end.z, tank.x - end.x) + (i % 2 ? 1 : -1) * (1.13 + i * .09);
      item.art.place(i, end.x + Math.cos(side) * 130, end.y + 18 + i * 1.5, end.z + Math.sin(side) * 130, end);
    }
    chosen.fill(null);
    item.art.show();
    launch();
    return true;
  }

  // 같은 적에 여러 줄기를 배정하면 남은 수로 피해를 나눈다. 마지막 한 발에서만 격파가 난다.
  function hit(item, i, e, end) {
    const prior = field.blame;
    field.blame = 'cruiseSalvo';
    try { damage(e, e.hp / Math.ceil((streaks - i) / item.count), end); }
    finally { field.blame = prior; }
  }
  function advance(item, age) {
    for (let i = item.next; i < streaks; i++) {
      const end = item.ends[i], e = find(item.ids[i]);
      if (e) {
        end.copy(e.root.position).y += e.aimY ?? 1;
        item.art.move(i, end);
      }
      if (age < travel + i * interval) continue;
      item.next = i + 1;
      item.art.burst(i, end);
      if (i === 0) burst();
      impact(end, .68, true);
      if (e) hit(item, i, e, end);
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
