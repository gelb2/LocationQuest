// 정본: [지도 전투](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 한 걸음의 효과. 앞의 단계가 만든 입자와 잔해를 뒤의 단계가 이어 움직이므로 차례를 지킨다.
import { fireSecondaryWeapons } from '../weapons/secondary-port.js';
import { field } from '../field/hook.js';
import { CRUISE_PHASE } from '../weapons/catalog.js';
import { fireSalvo } from '../weapons/guns.js';
import { releaseProjectileAt } from '../weapons/projectile-pool.js';
import { dropDebris, dropTiers, rollChunks, shakeBuildings } from './collapse.js';
import { stepWrecks } from './falling-wrecks.js';
import { stepFlames, stepGroundFires } from './flames.js';
import { stepCasings, stepSprites } from './particles.js';
import { flyShot } from './shot-flight.js';
import { shotEnds, strikeWith } from './shot-hit.js';
import { projectiles } from './spawn.js';

export function updateVFX(dt) {
  stepSprites(dt);
  stepShots(dt);
  stepFlames(dt);
  stepGroundFires(dt);
  shakeBuildings(dt);
  dropTiers(dt);
  rollChunks(dt);
  dropDebris(dt);
  stepWrecks(dt);
  stepCasings(dt);
}

function stepShots(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.age += dt;
    flyShot(pr, dt);
    // 갈라진 모체는 폭발 없이 거둔다. 자탄이 뒤에 붙었으므로 자리를 다시 찾는다.
    if (pr.family && pr.phase === CRUISE_PHASE.split) { releaseProjectileAt(projectiles, projectiles.indexOf(pr)); continue; }
    if (!shotEnds(pr, dt)) continue;
    try { strikeWith(pr); } finally { field.blame = undefined; releaseProjectileAt(projectiles, i); }
  }
}

document.getElementById('btn-fire').onclick = fireSalvo;
document.getElementById('btn-fire-sec').onclick = fireSecondaryWeapons;
