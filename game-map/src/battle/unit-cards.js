// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 멀어서 작게 보이는 기체를 로딩 때 찍어 둔 그림판으로 그린다. 기종과 잔해를 나누지 않고 드로우콜 하나에 모은다.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyScorchedWreckMaterials } from '../../../game-mode/src/enemies/assets.js';
import { openCards } from '../cards/index.js';
import { packsCards } from '../pictures/pack.js';
import { pictures, pixelScale } from '../shared/draw-rules.js';
import { unitLayer } from '../shared/unit-layers.js';
import { touch } from '../world-real/picture-size.js';
import { rules } from '../world-real/lod.js';
import { coverOf } from './stage.js';
import { MeshStandardMaterial } from './three.js';
import { gunDetail } from './unit-copy.js';
import { isUp } from './unit-draw-pose.js';
import { unitGlow } from './unit-glow.js';

export { coverOf };
const under = (object, top) => { for (let at = object; at; at = at.parent) if (at === top) return true; return false; };
/** 따로 움직이는 조각. 포탑은 떨어져 나가거나 따로 돌고, 큰 회전 날개는 늘 돈다. 꼬리 날개와 매단 폭탄은 몸체에 함께 찍는다. */
const moving = ['turretGrp', 'mainRotor', 'upperRotor'];

/** 사본 하나를 조각으로 나눈다. `part` 는 사본에서 그 조각을 싣는 무리의 이름이다. */
function framesOf(made) {
  const names = ['root', ...moving.filter(name => made[name])], parts = [];
  made.root.traverse(object => { const part = gunDetail(object); if (part) parts.push(part); });
  return names.map(part => ({ part, frame: made[part], parts: parts.filter(({ object }) => under(object, made[part]) && !names.some(other => other !== part && under(object, made[other]) && under(made[other], made[part]))) }));
}
/** 부품을 조각의 좌표에 세운 메시들. `level` 은 찍는 거리 단계다. */
export function standing({ frame, parts }, level) {
  const step = new T.Matrix4();
  return parts.map(({ object, levels }) => {
    const mesh = object.clone(false);
    mesh.geometry = levels[level] ?? levels[0]; mesh.visible = true; mesh.matrixWorld.identity();
    for (let at = object; at !== frame; at = at.parent) mesh.matrixWorld.premultiply(at.matrixAutoUpdate ? step.compose(at.position, at.quaternion, at.scale) : at.matrix);
    return mesh;
  });
}
/** 같은 메시가 잔해가 될 때 입는 재질을 함께 준다. */
function wrecked(meshes, kind) {
  const group = new T.Group(), own = meshes.map(({ material }) => material), spins = meshes.map(({ instanceColor }) => instanceColor);
  group.children = meshes;
  applyScorchedWreckMaterials({ kind, root: group });
  const burnt = meshes.map(({ material }) => material);
  meshes.forEach((mesh, i) => { mesh.material = own[i]; if (mesh.isInstancedMesh) mesh.instanceColor = spins[i]; });
  return { meshes, burnt };
}
/** 사본 `made` 의 조각마다 `cards.shoot()` 에 넘길 값을 준다. 처음 자세로 서 있는 사본이어야 한다. 그림판으로 바뀌는 자리에서 보이던 모형(`level` 2)을 찍는다. */
export function shotsOf(kind, made, spec, level = 2) {
  const air = kind === 'air' || kind === 'jet';
  return framesOf(made).filter(({ parts }) => parts.length).map(piece => ({ part: piece.part, frame: piece.frame, ...wrecked(standing(piece, level), air ? 'air' : kind), length: spec.size.length ?? 8, sky: air, spins: piece.part.endsWith('Rotor') }));
}

/** 포구, 기관총, 동축 기관총의 불꽃. 원뿔 하나와 엇갈린 판 둘이고 크기만 다르다(game-mode/src/enemies/assets.js 의 makeEnemyMuzzleFlash). */
const burstsOf = ({ muzzleFlash, mgFlash, coaxFlash }) => [muzzleFlash, mgFlash, coaxFlash].filter(Boolean), lengthOf = ({ children: [cone] }) => cone.geometry.parameters.height;
/** 불꽃 하나의 메시 셋을 한 도형으로 합친다. */
function burstShape({ children }) {
  const pieces = children.map(({ geometry, position, quaternion, scale }) => new T.BufferGeometry().setAttribute('position', geometry.toNonIndexed().attributes.position.clone().applyMatrix4(new T.Matrix4().compose(position, quaternion, scale))));
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return merged;
}

/** 그림의 크기. 32기종과 내 전차, 호위전차, 컨테이너, 미사일, AS-03이 함께 쓴다. 1024x6640 은 ASTC 로 19.97MB 다. ASTC 를 읽지 못하면 압축하지 않으므로 칸을 줄인다: 휴대폰과 태블릿은 `plainCell`, 데스크톱은 57MB 안에 드는 `looseCell` 이다. */
const { cell, plainCell, looseCell } = pictures.unit, width = 1024, full = 6640;
export const cardRule = () => ({ ...pictures.unit, cell: packsCards() ? cell : touch ? plainCell : looseCell });
/** 떨어진 헬기와 전투기는 땅에서 이만큼 위에 자리를 두고 눕는다(game-mode/src/effects/falling-wrecks.js). 동체의 아래는 땅에 묻힌다. `reach` 는 땅의 기울기를 재는 거리(m)다. */
const crashLift = .72, reach = 4;
/** 잔해가 묻힌 땅의 높이. 떨어지는 중이거나 땅 위에 서 있으면 묻힌 데가 없다. */
export const floorOf = ({ isFallingAir, crashed, baseY, root }) => isFallingAir ? crashed ? baseY - crashLift : -Infinity : root.position.y < baseY - .02 ? baseY : -Infinity;
/** 한 장에 그리는 그림판의 한도. 나와 있는 기체와 잔해의 조각을 모두 센 수보다 많다. */
const most = 512;

/** 잔해가 묻힌 땅의 높이와 기울기를 `root` 에 적는다. 잔해는 제자리에서 꺼지므로 묻힐 때 한 번만 잰다. 차는 비탈을 따라 서 있던 제 기울기를 쓰고, 아무렇게나 기울어 떨어진 기체는 `land(x, z, y)` 로 둘레의 땅을 묻는다. */
export function bury(wreck, land) {
  const { root, isFallingAir } = wreck, floor = floorOf(wreck);
  if (root.floor === floor) return;
  root.floor = floor;
  if (floor === -Infinity) return;
  const { x, y, z } = root.position, { elements: m } = root.matrixWorld;
  root.leanX = isFallingAir ? (land(x + reach, z, y) - land(x - reach, z, y)) / (2 * reach) : -m[4] / m[5];
  root.leanZ = isFallingAir ? (land(x, z + reach, y) - land(x, z - reach, y)) / (2 * reach) : -m[6] / m[5];
}
/** 유닛의 그림판. `kinds` 는 묶어 그리는 기종들(unit-draw.js), `burning` 은 부서진 적의 목록, `land` 는 땅의 높이다. `state.on` 을 끄면 그림판을 그리지 않는다. */
export function openUnitCards({ renderer, lifetime, prepare, kinds, burning, land }) {
  const rule = cardRule(), size = [width, Math.floor(full * (rule.cell / cell) ** 2 / 16) * 16];
  const cards = openCards({ renderer, lifetime, rule, size, capacity: most, layer: unitLayer, name: 'Impostor enemy wreck turret player escort container missile as03', paint: new MeshStandardMaterial(), turn: prepare, concurrency: touch ? 3 : 4 });
  const { mesh } = cards, { picture } = rules.enemy, shooting = [], inner = new T.Vector2(), eye = new T.Vector3(), group = new T.Group();
  const state = { on: true }, glows = [], others = [];
  let failed;
  group.name = 'Unit impostors';
  group.add(mesh);
  lifetime.defer(() => group.removeFromParent());
  /** 항법등과 분사 불꽃은 처음 만난 기종의 것을 본으로 삼아 한 번에 모아 그린다. 기종마다 굵기만 다르다. */
  function glowOf(name, objects, most) {
    if (!objects.length) return;
    let glow = glows.find(each => each.name === name);
    const [{ geometry: { parameters: { radius } } }] = objects;
    if (!glow) {
      glow = { name, radius, ...unitGlow({ name, most, sample: objects[0], lifetime }) };
      glows.push(glow); group.add(glow.mesh);
    }
    return { glow, grown: radius / glow.radius };
  }
  let burst;
  /** 포구 불꽃을 모아 그리는 메시. 처음 만난 기종의 것을 본으로 삼는다. */
  function burstOf(flash) {
    if (burst) return;
    const [{ material, renderOrder }] = flash.children, sample = { geometry: burstShape(flash), material: material.clone(), renderOrder };
    lifetime.defer(() => { sample.geometry.dispose(); sample.material.dispose(); });
    burst = { name: 'Impostor enemy bursts', long: lengthOf(flash), ...unitGlow({ name: 'Impostor enemy bursts', most: 96, sample, lifetime }) };
    glows.push(burst); group.add(burst.mesh);
  }
  /** 사본마다 따로 그리던 항법등과 분사 불꽃. */
  const lightsOf = ({ navStrobe, abCones }) => navStrobe ? [navStrobe] : abCones ?? [];
  /** 조각 하나를 놓는다. 묻힌 잔해는 조각의 자리 밑에서 땅의 높이를 함께 넘긴다. */
  function place(id, matrix, cover, burnt, { floor, leanX, leanZ, position: { x, z } }) {
    if (!burnt || !(floor > -Infinity)) return cards.put(id, matrix, cover, burnt ? 1 : 0);
    const { elements: m } = matrix;
    return cards.put(id, matrix, cover, 1, 1, floor + leanX * (m[12] - x) + leanZ * (m[14] - z), leanX, leanZ);
  }
  function gather({ units, pictured, lights, glow, always, bursts }) {
    for (let i = 0; i < units.length; i++) {
      const { copy, root, state, shown, burnt } = units[i], { made } = copy;
      // 항법등과, 그림판만 남은 기체의 분사 불꽃과 포구 불꽃은 모아 그리므로 목록에서 뺀다(shown.js).
      const own = lights[i], shots = bursts[i], alone = copy.level === picture && copy.blend < 0;
      for (let k = 0; k < own.length; k++) own[k].grouped = always || alone;
      for (let k = 0; k < shots.length; k++) shots[k].grouped = alone;
      // 묶지 않기로 한 기체(`state` 0)도 모형이 없는 단계에서는 그림판이 대신 선다.
      if (copy.hidden || !shown && (state || !root.visible)) continue;
      const cover = coverOf(copy, picture);
      let seen = false;
      if (cover) for (let k = 0; k < pictured.length; k++) {
        const { id, part } = pictured[k], frame = made[part];
        if (frame.visible) seen = place(id, frame.matrixWorld, cover, burnt, root) || seen;
      }
      if (always || alone && seen) for (let k = 0; k < own.length; k++) if (own[k].visible) glow.glow.put(own[k], glow.grown, eye);
      if (alone && seen) for (let k = 0; k < shots.length; k++) if (isUp(shots[k], root)) { const grown = shots[k].userData.long / burst.long; burst.put(shots[k], grown, eye, grown); }
    }
  }
  /** 조각을 모두 찍으면 번호의 목록을 넘긴다. 하나라도 담지 못하면 넘기지 않고 모형으로 그린다. */
  function film(shots, done) {
    shooting.push(Promise.all(shots.map(shot => cards.shoot(shot))).then(ids => { if (!ids.includes(undefined)) done(ids); }).catch(error => { failed ??= error; }));
  }
  return {
    cards, group, state, film,
    /** 로딩에서 셰이더를 올릴 때 그릴 것. 그림판은 첫 기종과, 불빛은 그것이 있는 첫 기종과 함께 한 번 그린다. */
    entries(kind) {
      const entry = object => ({ object, geometry: object.geometry, material: object.material, start: 0 }), before = glows.length, { made } = kind.units[0].copy;
      kind.lights = kind.units.map(({ copy }) => lightsOf(copy.made));
      kind.bursts = kind.units.map(({ copy }) => burstsOf(copy.made));
      for (const flash of kind.bursts.flat()) { flash.userData.long = lengthOf(flash); burstOf(flash); }
      // 항법등은 한 뼘보다 작아 어느 거리에서나 모아 그린다.
      kind.always = Boolean(made.navStrobe);
      kind.glow = made.navStrobe ? glowOf('Impostor enemy lights', kind.lights[0], 80) : glowOf('Impostor enemy flames', kind.lights[0], 120);
      return [...kind === kinds[0] ? [mesh] : [], ...glows.slice(before).map(({ mesh }) => mesh)].map(entry);
    },
    /** 한 기종을 찍는다. 로딩에서만 부르고 기다리지 않는다. 다 찍은 기종만 그림판으로 바뀐다. `group` 은 unit-draw.js 가 묶은 기종이다. */
    shoot(kind, spec, group) {
      const { copy } = group.units[0], shots = shotsOf(kind, copy.made, spec);
      film(shots, ids => {
        group.pictured = ids.map((id, i) => ({ id, part: shots[i].part }));
        for (const each of group.units) each.copy.carded = true;
      });
    },
    /** `shots`(찍을 조각), `take(번호들)`, `arrange(cards, camera)` 를 가진 쪽의 그림을 찍고, 매 장 같은 드로우콜에 함께 놓는다. 로딩에서만 부른다. 내 전차, 호위전차와 컨테이너, 미사일, AS-03이다. */
    accompany({ shots, take, arrange }) { if (shots.length) film(shots, take); others.push(arrange); },
    /** 맡긴 것을 다 찍을 때까지 기다리고 찍는 자리를 놓는다. */
    async settled() {
      await Promise.all(shooting);
      await cards.done();
      if (failed) throw failed;
    },
    /** 그릴 기체를 다 고른 뒤 부른다(unit-draw.js 의 arrange 다음). */
    arrange(camera) {
      cards.begin(camera, pixelScale(camera, renderer.getDrawingBufferSize(inner).height));
      eye.setFromMatrixPosition(camera.matrixWorld);
      for (let i = 0; i < glows.length; i++) glows[i].begin(camera);
      for (let i = 0; i < burning.length; i++) bury(burning[i], land);
      if (state.on) for (let i = 0; i < kinds.length; i++) if (kinds[i].pictured) gather(kinds[i]);
      for (let i = 0; i < others.length; i++) others[i](cards, camera);
      cards.end();
      for (let i = 0; i < glows.length; i++) glows[i].end(eye);
    },
  };
}
