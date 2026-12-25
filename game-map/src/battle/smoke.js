// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { audio } from '../../../game-mode/src/audio/index.js';
import { spawnImpactExplosion } from '../../../game-mode/src/effects/spawn.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { damageEnemy } from '../../../game-mode/src/enemies/combat.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { makeSalvo } from './salvo.js';
import { salvoPaint } from './salvo-paint.js';
import { makeDust } from './dust.js';
import { makeFlames, noiseMap } from './flames.js';
import { makeFlak } from './flak.js';
import { fordEffects } from './ford-effects.js';
import { ownEffects } from './lifetime.js';
import { makeRods, rods as rodRules, rodStrike } from './rods.js';

/** 먼지, 불꽃, 살보, 신의 지팡이, 도섭 물결을 만들어 장면에 넣는다. 구름 그림과 잡음 그림은 먼지, 불꽃, 신의 지팡이와 그림판(`sprites`)이 함께 쓴다. 전투를 닫으면 모두 해제한다. */
export function battleSmoke({ scene, sprites, cloud, lifetime, tank }) {
  const dust = makeDust(cloud);
  ownEffects(lifetime, [dust.mesh, dust.grit, ...dust.cracks], [dust.shared.cloud.value]);
  const noise = noiseMap();
  lifetime.defer(() => noise.dispose());
  const flames = makeFlames(dust.shared, noise);
  const flak = makeFlak(dust.shared);
  ownEffects(lifetime, [flames.mesh, flak.mesh]);
  lifetime.defer(sprites.share(dust.shared, noise));
  scene.draw(dust.mesh); scene.draw(dust.grit); scene.draw(flames.mesh); scene.draw(flak.mesh);
  const salvo = makeSalvo({
    field, enemies, tank, damage: damageEnemy, impact: spawnImpactExplosion, paint: salvoPaint(), light: { ...dust.shared, noise: { value: noise } },
    launch: () => audio.playNamed('SalvoRush'), burst: () => audio.playNamed('SalvoBurst'),
  });
  lifetime.defer(salvo.dispose);
  for (const mesh of salvo.meshes) scene.draw(mesh);
  const rods = makeRods({ shared: dust.shared, noise });
  lifetime.defer(rods.dispose);
  for (const mesh of rods.meshes) scene.draw(mesh);
  const ford = fordEffects();
  lifetime.defer(() => ford.dispose());
  lifetime.defer(() => ford.mesh.removeFromParent());
  scene.draw(ford.mesh);
  return { dust, flames, flak, salvo, rods, ford, rodRules, rodStrike };
}
