// 정본: [뒤로 내렸다 돌아올 때](../../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
// 싸우던 적을 적고 다시 세운다. 자리는 우리 전차에서 떨어진 거리로 적어, 지도의 원점이 바뀌어도 맞는다.
import { waveLevel } from './course-waves.js';

const tenth = value => Math.round(value * 10) / 10, fine = value => Math.round(value * 1000) / 1000;
const real = Number.isFinite;

/** 살아 있는 적. 전투기는 지나가는 중이라 기종과 체력만 적는다. 피아식별 반전으로 부른 편대는 적지 않는다. */
export function foesLeft(enemies, tank) {
  const left = [];
  for (const e of enemies) {
    if (!e.alive || e.called) continue;
    const foe = { kind: e.isJet ? 'jet' : e.kind, id: e.spec.id, hp: tenth(e.hp), level: e.waveLevel?.difficulty ?? 1 };
    if (!e.isJet) {
      const { x, y, z } = e.root.position;
      Object.assign(foe, { at: [tenth(x - tank.x), tenth(y), tenth(z - tank.z)], yaw: fine(e.root.rotation.y) });
      if (e.kind === 'air') foe.orbit = [e.orbitAng, e.orbitDist, e.orbitSpd, e.anchorX - tank.x, e.anchorZ - tank.z, e.alt, e.orbitGoal].map(fine);
      else foe.drive = [e.speed, e.standoff].map(fine);
    }
    left.push(foe);
  }
  return left;
}

/** 적은 적을 같은 자리와 체력으로 세운다. `made` 는 모형의 자리를 내어 주는 함수들이고, 모르는 기종이나 덜 적힌 적은 건너뛴다. 세운 수를 돌려준다. */
export function foesBack(saved, tank, { fleet, add, jet, delay, outside }) {
  let stood = 0;
  for (const foe of Array.isArray(saved) ? saved : []) {
    const spec = foe && Object.hasOwn(fleet, foe.kind) && fleet[foe.kind].find(({ id }) => id === foe.id);
    if (!spec || !(foe.hp > 0)) continue;
    let enemy;
    if (foe.kind === 'jet') enemy = jet(0, { spec, angle: Math.random() * Math.PI * 2, outside });
    else {
      const [dx, y, dz] = Array.isArray(foe.at) ? foe.at : [], { kind, yaw } = foe;
      if (![dx, y, dz, yaw].every(real)) continue;
      const x = tank.x + dx, z = tank.z + dz;
      if (kind === 'air') {
        const [orbitAng, orbitDist, orbitSpd, ax, az, alt, orbitGoal] = Array.isArray(foe.orbit) ? foe.orbit : [];
        if (![orbitAng, orbitDist, orbitSpd, ax, az, alt, orbitGoal].every(real)) continue;
        enemy = add({ kind, spec, x, y, z, rotY: yaw, orbitAng, orbitDist, orbitSpd, anchorX: tank.x + ax, anchorZ: tank.z + az });
        if (enemy) Object.assign(enemy, { alt, orbitGoal });
      } else {
        const [speed, standoff] = Array.isArray(foe.drive) ? foe.drive : [];
        if (![speed, standoff].every(real)) continue;
        enemy = add({ kind, spec, x, y, z, rotY: yaw });
        if (enemy) { enemy.root.position.y = y; Object.assign(enemy, { speed, standoff }); }
      }
    }
    if (!enemy) continue;
    const level = waveLevel(real(foe.level) ? Math.max(1, Math.trunc(foe.level)) : 1);
    enemy.waveLevel = level;
    enemy.maxHp *= level.health;
    enemy.hp = Math.min(enemy.maxHp, foe.hp);
    if (foe.kind !== 'jet') enemy.mainFireCd = delay(1.4, 3.6, level, Math.random());
    stood++;
  }
  return stood;
}
