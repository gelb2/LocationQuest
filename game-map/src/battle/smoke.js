// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { audio } from '../../../game-mode/src/audio/index.js';
import { spawnImpactExplosion } from '../../../game-mode/src/effects/spawn.js';
import { crushedWrecks, enemies } from '../../../game-mode/src/enemies/assets.js';
import { damageEnemy } from '../../../game-mode/src/enemies/combat.js';
import { apartFloors, roofAt, soffitAt } from '../../../game-mode/src/enemies/floors.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { concreteDebris, damageBuilding, fracturedChunks } from '../../../game-mode/src/world/buildings.js';
import { makeSalvo } from './salvo.js';
import { openMissiles } from './salvo-body.js';
import { salvoPaint } from './salvo-paint.js';
import { makeDust } from './dust.js';
import { makeFlames, noiseMap } from './flames.js';
import { makeFlak } from './flak.js';
import { view } from '../render/effect-view.js';
import { fordEffects } from './ford-effects.js';
import { ownEffects } from './lifetime.js';
import { openPrecisionDraw } from './precision-draw.js';
import { makePrecision } from './precision-strike.js';
import { makeRods, rods as rodRules, rodStrike } from './rods.js';

/** 주소에 `nosmoke=1` 이 있을 때 쓴다. 연기와 불길을 만들지도 그리지도 않는다. 피해, 무너짐, 파편, 소리는 그대로다. */
export function clearSmoke({ salvo, rods }, sprites, lifetime) {
  const seen = sprites.mesh.layers.mask;
  // 그림판은 전투를 다시 열 때도 같은 것을 쓴다.
  lifetime.defer(() => { sprites.mesh.layers.mask = seen; field.smokeless = false; });
  field.smokeless = true;
  field.puff = field.flame = field.flak = field.muzzle = () => {};
  sprites.mesh.layers.disableAll();
  for (const mesh of [...salvo.meshes, ...rods.meshes]) if (mesh.name !== 'Salvo models') mesh.layers.disableAll();
}

/** 먼지, 불꽃, 살보, 신의 지팡이, 정밀공습, 도섭 물결을 만들어 장면에 넣는다. 구름 그림과 잡음 그림은 먼지, 불꽃, 신의 지팡이와 그림판(`sprites`)이 함께 쓴다. 전투를 닫으면 모두 해제한다. */
export function battleSmoke({ scene, sprites, cloud, lifetime, tank, smokeless = false }) {
  const dust = makeDust(cloud);
  ownEffects(lifetime, [dust.mesh, dust.grit, dust.cracks], [dust.shared.cloud.value, dust.shared.rim.rim.value]);
  const noise = noiseMap();
  lifetime.defer(() => noise.dispose());
  const flames = makeFlames(dust.shared, noise);
  const flak = makeFlak(dust.shared, {
    installFlak: run => {
      field.flak = run;
      lifetime.defer(() => { if (field.flak === run) field.flak = undefined; });
    },
  });
  ownEffects(lifetime, [flames.mesh, flames.sight, flak.mesh], [flames.sheet]);
  lifetime.defer(sprites.share(dust.shared, noise, flames.sheet));
  scene.draw(dust.mesh); scene.draw(dust.grit); scene.draw(flames.mesh); scene.draw(flak.mesh);
  const picture = salvoPaint(), salvo = makeSalvo({
    field, enemies, tank, damage: damageEnemy, crumble: damageBuilding, impact: spawnImpactExplosion, paint: picture, light: { ...dust.shared, noise: { value: noise } },
    launch: () => audio.playNamed('SalvoRush'), burst: () => audio.playNamed('SalvoBurst'),
  });
  lifetime.defer(salvo.dispose);
  const missiles = openMissiles({ picture, lifetime });
  for (const mesh of new Set([...salvo.meshes, ...missiles.meshes])) scene.draw(mesh);
  const rods = makeRods({ shared: dust.shared, noise }, {
    ready: () => field.ready,
    land: (x, z) => field.land(x, z),
    near: (x, z, reach) => field.near(x, z, reach),
    gap: (building, x, z) => field.gap(building, x, z),
    flame: (x, y, z, direction, speed, size, life, tint) => field.flame(x, y, z, direction, speed, size, life, tint),
    grain: (x, y, z, vx, vy, vz, size, life, tint) => field.grain(x, y, z, vx, vy, vz, size, life, tint),
    puff: (x, y, z, vx, vy, vz, from, to, life, alpha, tint, soft, drag, lift) =>
      field.puff(x, y, z, vx, vy, vz, from, to, life, alpha, tint, soft, drag, lift),
    quake: () => field.quake?.(),
    getBlame: () => field.blame,
    setBlame: value => { field.blame = value; },
    getShake: () => late.camShake,
    setShake: value => { late.camShake = value; },
    installRods: made => { field.rods = made; },
    clearRods: made => { if (field.rods === made) field.rods = undefined; },
    enemies, crushedWrecks, concreteDebris, fracturedChunks,
    damageEnemy, damageBuilding, spawnImpactExplosion,
    playRodDescent: () => audio.playRodDescent(),
    playRodImpact: () => audio.playRodImpact(),
  });
  lifetime.defer(rods.dispose);
  for (const mesh of rods.meshes) scene.draw(mesh);
  const jets = openPrecisionDraw({ clock: () => field.clock });
  lifetime.defer(jets.dispose);
  const precision = makePrecision({
    field, enemies, tank, craft: jets.craft, damage: damageEnemy,
    crumble: damageBuilding, floors: { apartFloors, roofAt, soffitAt }, impact: spawnImpactExplosion,
    sound: {
      near: (pass, left, at) => audio.playJetPass(pass, left, at), guns: at => audio.playJetStrafe(at),
      // 여덟 발이 0.6초에 몰려 나간다. 발사음은 한 발 걸러 낸다.
      rocket: (at, i) => { if (i % 2 === 0) audio.playMissileLaunch(at); },
      exit: () => audio.playAS03Exit(),
    },
  });
  lifetime.defer(precision.dispose);
  for (const { root } of jets.crafts) { scene.draw(root); lifetime.defer(() => root.removeFromParent()); }
  const ford = fordEffects(group => scene.draw(group));
  lifetime.defer(() => ford.dispose());
  lifetime.defer(() => { for (const group of ford.groups) group.removeFromParent(); });
  if (smokeless) clearSmoke({ salvo, rods }, sprites, lifetime);
  const bursts = [dust, flames, flak];
  /** 카메라와 가리개가 정해진 뒤 한 장에 한 번 부른다. 화면에 들고 건물에 가리지 않은 폭발만 보낸다. `height` 는 그림의 세로 화소다. */
  function look(camera, height) {
    if (view.rehearsing) return;
    view.look(camera, height);
    for (let i = 0; i < bursts.length; i++) bursts[i].look();
    sprites.sync(camera);
  }
  return {
    dust, flames, flak, salvo, missiles, rods, precision, jets, ford, rodRules, rodStrike,
    look,
    /** 전투 시계가 흐를 때만 진행한다. 타격으로 일어난 먼지도 같은 걸음에 올린다. */
    step(dt) {
      salvo.update(dt);
      rods.step(dt);
      precision.step(dt);
      dust.update(field.clock);
    },
    /** 도시를 복구하거나 나갈 때 남은 타격을 함께 끊는다. */
    clearStrikes() {
      salvo.clear();
      rods.clear();
      precision.clear();
    },
    /** 그리기의 시작(`drawn.begin`) 바로 앞에서 고른다. 지도가 카메라와 건물 가리개를 정한 뒤이고, 멈춘 동안에도 화면의 크기에 맞춰 다시 고른다. */
    chosen: (drawn, camera, film) => ({ begin() { look(camera, film.picture.height); drawn.begin(); }, end: drawn.end }),
    /** 셰이더를 엮는 준비 그림을 카메라 앞 `spot` 에 둔다. */
    rehearse(spot) {
      view.rehearse(true);
      for (const each of bursts) each.rehearse(spot);
      sprites.rehearse(spot); salvo.warm(true); rods.warm(true); jets.warm(true, spot);
    },
    /** 준비 그림을 마친다. */
    opened() { salvo.warm(false); rods.warm(false); jets.warm(false); view.rehearse(false); },
  };
}
