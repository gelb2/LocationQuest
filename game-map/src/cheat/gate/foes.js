// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { Vector3 } from 'three';
import { enemies } from '../../../../game-mode/src/enemies/assets.js';
import { damageEnemy } from '../../../../game-mode/src/enemies/combat.js';
import { addEnemyInstance } from '../../../../game-mode/src/enemies/meshes.js';
import { fleet } from '../../../../game-mode/src/enemies/units/index.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { liveLimit, waveLevel } from '../../battle/course-waves.js';

export const kindNames = { heavy: '전차', light: '장갑차', air: '헬기', jet: '전투기' };
const eye = new Vector3(), way = new Vector3(), nearby = [];

/** 적을 부르고 거두고, 어디에 얼마나 있는지 답한다. `battle` 은 watching.js 다. */
export function openFoes(battle) {
  const alive = () => { let n = 0; for (const e of enemies) if (e.alive) n++; return n; };
  function openSpot(x, z, y) {
    if (!field.ready2(x, z) || field.water(x, z)) return false;
    for (const b of field.near(x, z, 6, nearby)) if (!b.isDeck && !b.over && b.state === 'intact' && field.gap(b, x, z) < 5) return false;
    for (const e of enemies) if (e.alive && Math.hypot(e.root.position.x - x, e.root.position.z - z) < 9) return false;
    eye.copy(tankRoot.position); eye.y += 4.6;
    way.set(x, y + 1.8, z).sub(eye);
    const reach = way.length();
    return field.march(eye, way.divideScalar(reach), reach - 2, 2, 1) === Infinity;
  }
  /** 전차에서 보이는 빈 땅. 앞쪽부터 돌아가며 찾는다. */
  function groundSpot(near, far) {
    const { x, z } = tankRoot.position, yaw = tankRoot.rotation.y;
    for (let i = 0; i < 48; i++) for (let k = 0; k < 4; k++) {
      const turn = yaw + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 24, away = near + (far - near) * [.35, .7, 0, 1][k];
      const px = x + Math.sin(turn) * away, pz = z + Math.cos(turn) * away, py = field.height(px, pz, field.land(px, pz) + 2);
      if (openSpot(px, pz, py)) return { x: px, y: py, z: pz };
    }
  }
  const free = kind => { const list = fleet[kind], from = battle.turns % list.length; for (let i = 0; i < list.length; i++) { const spec = list[(from + i) % list.length]; if (!field.unitAvailability?.(spec)) return spec; } };
  /** 종류와 수를 정해 부른다. `at` 은 지상 적 한 기의 자리 [x, z]. 체력은 그 종류의 값 그대로다. 세운 수를 돌려준다. */
  function spawn(kind, count = 1, { near = 30, far = 70, at } = {}) {
    if (!(kind in kindNames)) throw new Error('없는 적 종류 ' + kind);
    if (!Number.isInteger(count) || count < 1 || count > liveLimit) throw new Error('적의 수는 1~' + liveLimit + ' ' + count);
    if (at && !openSpot(at[0], at[1], field.height(at[0], at[1], field.land(at[0], at[1]) + 2))) throw new Error('적을 세울 수 없는 자리 ' + at);
    let sent = 0;
    for (; sent < count; sent++) {
      const spec = free(kind);
      if (!spec || alive() >= liveLimit) break;
      if (kind === 'jet') { if (!(field.callJets(spec, 1, Math.random) > 0)) break; continue; }
      let enemy;
      if (kind === 'air') {
        const { x, z } = tankRoot.position, dist = Math.max(near, Math.min(far, 55)), ang = tankRoot.rotation.y + (sent % 2 ? -1 : 1) * (.35 + sent * .3);
        const px = x + Math.sin(ang) * dist, pz = z + Math.cos(ang) * dist;
        let y = field.height(px, pz) + 20;
        for (const b of field.near(px, pz, 14, nearby)) if (b.state === 'intact') y = Math.max(y, b.baseY + b.h + 8);
        enemy = addEnemyInstance({ kind, spec, x: px, y, z: pz, orbitAng: ang, orbitDist: dist, orbitSpd: 9.5 / dist, anchorX: x, anchorZ: z });
        if (enemy) { enemy.alt = 20; enemy.orbitGoal = dist; }
      } else {
        const spot = at && !sent ? { x: at[0], y: field.height(at[0], at[1], field.land(at[0], at[1]) + 2), z: at[1] } : groundSpot(near, far);
        if (!spot) break;
        enemy = addEnemyInstance({ kind, spec, ...spot, rotY: Math.atan2(tankRoot.position.x - spot.x, tankRoot.position.z - spot.z), stationary: true });
        if (enemy) enemy.root.position.y = spot.y;
      }
      if (!enemy) break;
      enemy.waveLevel = waveLevel(1);
      field.onSpawn(enemy, field.waves.number, 0);
    }
    return sent;
  }
  /** 선 적을 거두고 웨이브를 멈춘다. 격파로 세지 않는다(roads.js 의 거둠). */
  function clear() { field.tour.fight = false; field.restartWaves(); }
  function waves(level) { field.restartWaves(level); field.tour.fight = true; }

  return {
    alive, spawn, clear, waves,
    /** 가장 먼저 온 적 하나를 게임의 피격 함수로 부순다. 부술 적이 없으면 거짓이다. */
    ruin() { const enemy = enemies.find(e => e.alive && !e.isJet); if (enemy) damageEnemy(enemy, enemy.hp); return Boolean(enemy); },
    jets: () => enemies.some(e => e.alive && e.isJet),
    turned: () => enemies.some(e => e.alive && e.isJet && e.prey),
    centre() { let n = 0, x = 0, z = 0; for (const e of enemies) if (e.alive && !e.isJet && e.kind !== 'air') { n++; x += e.root.position.x; z += e.root.position.z; } return n ? { x: x / n, y: field.land(x / n, z / n), z: z / n } : undefined; },
    /** 전차 둘레 `far` m 안에서 살아 있는 지상 적의 수. */
    close(far) { let n = 0; const { x, z } = tankRoot.position; for (const e of enemies) if (e.alive && !e.isJet && e.kind !== 'air' && Math.hypot(e.root.position.x - x, e.root.position.z - z) < far) n++; return n; },
  };
}
