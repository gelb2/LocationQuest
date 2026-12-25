// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차)
// 부딪힘. 다른 차와 우리 전차에서 비켜나고, 닿은 건물에서 물러나며 민다.
import * as THREE from '../../compat/three.js';
import { body } from './rules.js';

const dir = new THREE.Vector3(), contact = new THREE.Vector3();

export function marchBump({ field, tank, enemies, units, ground: { free, barred } }) {
  const struck = [];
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
  return { shift, separate, buildings };
}
