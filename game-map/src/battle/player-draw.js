// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 내 전차의 거리 단계. 가까우면 모형, 멀어지면 한 화소보다 잔 것을 걷어 낸 모형, 더 멀어지면 로딩 때 찍어 둔 그림판으로 그린다.
import * as T from 'three';
import { chassisPivot, gunPitch, radarRig, rightMissilePod, shtoraHalo, tankRoot, turretYaw } from '../../../game-mode/src/tank/hull.js';
import { createWeaponModule, weaponModules } from '../../../game-mode/src/tank/modules.js';
import { SECONDARY_IDS } from '../../../game-mode/src/weapons/catalog.js';
import { rules } from '../world-real/lod.js';
import { unitLayer } from '../shared/unit-layers.js';
import { coarse } from '../render/coarse.js';
import { fadePaints } from '../render/fade-paint.js';
import { lensSight } from '../render/lens-sight.js';
import { openStage, coverOf } from '../render/stage.js';
import { standing } from '../render/standing.js';

/** 전차의 길이(m). 포신 끝에서 차체 뒤까지다. */
const long = 19.7;
/** 먼 모형에서 한자리에 모으는 폭(m). 158화소로 보일 때 한 화소가 .125m 다. */
const grain = .12;

const lessOf = new WeakMap();
/** 먼 모형의 도형. 거의 줄지 않으면 가까운 도형을 그대로 쓰고, 한 화소보다 작아 남는 면이 없으면 그리지 않는다. */
function less(geometry) {
  if (!lessOf.has(geometry)) {
    const made = coarse(geometry, grain), { count } = made.index;
    lessOf.set(geometry, !count ? null : count < geometry.index.count * .8 ? made : geometry);
  }
  return lessOf.get(geometry);
}

/** 모형으로 그리는 단계의 수. */
const { picture: tiers } = rules.player;

/** 합친 메시 `meshes` 에 단계를 단다. `stays` 는 먼 모형에서도 그대로 그리는 것, `first` 는 가까운 모형에만 있는 것(궤도 조각)이다. `levels` 는 메시마다 단계의 도형을 미리 만들어 둔 표(Map)이고, 없으면 여기서 줄인다.
 * `shots` 는 그림판을 찍는 데만 쓰고 화면에는 그리지 않는 메시다. 없으면 그리는 메시를 찍는다. 단계를 바꾸는 동안 사라지는 쪽을 그릴 메시 `other` 를 곁에 세워 둔다. */
export function steps(meshes, { stays = [], first = [], levels, shots } = {}) {
  const reduced = object => ({ object, levels: levels?.get(object) ?? [object.geometry, ...Array(tiers - 1).fill(less(object.geometry))] });
  const parts = [...meshes.map(reduced), ...stays.map(object => ({ object, levels: Array(tiers).fill(object.geometry) })), ...first.map(object => ({ object, levels: [object.geometry, ...Array(tiers - 1).fill(null)] }))];
  for (const part of parts) {
    const { object, levels: [near, ...rest] } = part;
    part.paint = object.material;
    if (!rest.some(shape => shape && shape !== near)) continue;
    const other = part.other = object.clone(false);
    // 바퀴의 구른 거리를 함께 쓴다.
    if (object.isInstancedMesh) { other.instanceMatrix = object.instanceMatrix; other.instanceColor = object.instanceColor; }
    other.userData.lodOutgoing = true;
    other.visible = false;
    object.parent.add(other);
  }
  return { parts, shots: shots?.map(reduced) ?? parts, level: 0 };
}

/** 본 화면에서만 숨긴다. 그림자는 다른 층에 따로 올라가 있어 그대로 진다(scene.js 의 `layer`). */
function show(object, on) { if (on) object.layers.enable(unitLayer); else object.layers.disable(unitLayer); }
/** 따로 움직이는 조각의 무리. 포신은 오르내리고 레이더는 돈다. */
const frames = [chassisPivot, turretYaw, gunPitch, rightMissilePod, radarRig];
const frameOf = (object, among) => { for (let at = object; at; at = at.parent) if (among.includes(at)) return at; };
/** 부품을 무리마다 나눠 찍을 조각으로 세운다. */
function shotsOf(parts, among, cell) {
  return among.map(frame => ({ frame, parts: parts.filter(({ object }) => frameOf(object, among) === frame) })).filter(({ parts }) => parts.length)
    .map(piece => ({ frame: piece.frame, meshes: standing({ frame: piece.frame, parts: piece.parts.filter(({ levels }) => levels.at(-1)) }, tiers - 1), length: long, rule: { cell } }));
}

/** `tank` 는 전차의 부품(`steps` 의 답), `join` 은 새 부포를 합쳐 부품을 다는 함수, `group` 은 그림판과 함께 그릴 무리, `cell` 은 그림 한 칸의 화소, `ford` 는 도하의 상태(ford.js)를 준다. */
export function openPlayerDraw({ tank, join, lifetime, group, cell, ford }) {
  const rule = rules.player, { picture } = rule, blend = { value: 0 }, paints = fadePaints(blend), body = [], pictured = new Map(), eye = new T.Vector3(), way = new T.Vector3(), turned = new T.Matrix4();
  const state = openStage(rule, long), halo = new T.Sprite(shtoraHalo.material);
  let carded = false, kit, clear;
  halo.name = 'Impostor player halo'; halo.visible = false; halo.matrixAutoUpdate = false; halo.layers.set(unitLayer); halo.renderOrder = shtoraHalo.renderOrder;
  group.add(halo);
  for (const { paint } of tank.parts) paints.prepare(paint, false);

  function settle(set) {
    for (let i = 0; i < set.parts.length; i++) {
      const { object, other, levels, paint, worn } = set.parts[i], shape = levels[state.level];
      if (worn && object.material === worn) object.material = paint;
      set.parts[i].worn = undefined;
      if (other) other.visible = false;
      if (shape) object.geometry = shape;
      show(object, Boolean(shape));
    }
    set.level = state.level;
  }
  function begin(set) {
    for (let i = 0; i < set.parts.length; i++) {
      const part = set.parts[i], { object, other, levels } = part, from = levels[state.prior], to = levels[state.level];
      if (from === to || !from && !to) continue;
      part.paint = object.material;
      if (from && to) { other.geometry = from; other.material = worn(part.paint, true); other.visible = true; }
      if (to) object.geometry = to;
      object.material = part.worn = worn(part.paint, !to);
      show(object, true);
    }
    set.level = state.level;
  }
  /** 깜박이는 렌즈처럼 빛의 세기가 바뀌는 재질은 지금 값을 옮겨 적는다. */
  function worn(paint, outgoing) {
    const made = paints.prepare(paint, outgoing);
    if (paint.emissiveIntensity !== undefined) made.emissiveIntensity = paint.emissiveIntensity;
    return made;
  }
  function each(run) {
    run(tank);
    for (let i = 0; i < weaponModules.length; i++) if (weaponModules[i].userData.steps) run(weaponModules[i].userData.steps);
  }
  /** 전투 중에 새로 단 부포도 지금 단계를 따른다. */
  const follow = set => { if (set.level !== state.level) settle(set); };
  /** 모든 종류의 부포 한 문씩. 출격 때 아직 달지 않은 것은 여기서 만든다. */
  const arms = () => kit ??= SECONDARY_IDS.map(id => weaponModules.find(({ userData }) => userData.id === id && userData.steps) ?? join(createWeaponModule(id)));

  lifetime.defer(() => { state.level = 0; each(settle); show(shtoraHalo, true); halo.removeFromParent(); paints.dispose(); });
  return {
    state, halo,
    /** 로딩에서 셰이더와 버퍼를 올릴 때 그릴 것. 먼 모형과, 단계를 바꾸는 동안의 두 재질이다. */
    *entries() {
      const seen = new Set();
      function* rows({ parts }) {
        for (const { object, other, levels: [near, ...rest], paint } of parts) {
          for (const shape of new Set(rest)) if (shape && shape !== near) yield { object, geometry: shape, material: paint, start: 0 };
          const key = paint.id + ':' + Boolean(object.isInstancedMesh) + ':' + Boolean(object.instanceColor);
          if (seen.has(key)) continue;
          seen.add(key);
          for (const outgoing of [false, true]) yield { object: other ?? object, geometry: near, material: paints.prepare(paint, outgoing), start: 0 };
        }
      }
      yield* rows(tank);
      for (const { userData } of arms()) yield* rows(userData.steps);
    },
    /** 차체, 포탑, 포신과 모든 종류의 부포를 찍을 조각으로 세워 준다. 출격 때 아직 달지 않은 부포도 찍어 두므로 무장을 바꿔도 새로 찍지 않는다. 부포의 받침은 모든 종류가 같아 한 번만 찍는다. */
    shots() {
      const shots = shotsOf(tank.shots, frames, cell).map(shot => ({ ...shot, of: 'tank' }));
      clear = lensSight(shots.find(({ frame }) => frame === turretYaw).meshes, turretYaw.worldToLocal(shtoraHalo.getWorldPosition(way)), shtoraHalo.scale.x);
      for (const [i, mod] of arms().entries()) {
        const { id, head, steps: { shots: parts } } = mod.userData;
        for (const shot of shotsOf(parts, [mod, head], cell)) if (shot.frame !== mod) shots.push({ ...shot, of: id }); else if (!i) shots.push({ ...shot, of: 'mount' });
      }
      return shots;
    },
    /** 다 찍은 조각의 번호를 받는다. 이때부터 멀어지면 그림판으로 바뀐다. */
    take(ids, shots) {
      shots.forEach(({ of, frame }, i) => { if (of === 'tank') body.push({ id: ids[i], frame }); else pictured.set(of, ids[i]); });
      carded = true;
    },
    /** `scale` 은 1m 앞의 1m 가 그림에서 차지하는 화소, `time` 은 전투의 시계다. */
    see(camera, scale, time) {
      const turn = state.see(scale, camera.position.distanceTo(tankRoot.position), time, carded);
      blend.value = Math.max(0, state.blend);
      if (turn) each(turn === 'end' ? settle : begin); else if (state.blend < 0) each(follow);
    },
    /** 그림판을 유닛과 같은 드로우콜에 놓는다(unit-cards.js 의 `accompany`). */
    arrange(cards, camera) {
      const cover = tankRoot.visible ? coverOf(state, picture) : 0, water = ford(), floor = water?.phase ? water.surface : -Infinity;
      let seen = false;
      if (cover) {
        for (let i = 0; i < body.length; i++) seen = cards.put(body[i].id, body[i].frame.matrixWorld, cover, 0, 1, floor) || seen;
        for (let i = 0; i < weaponModules.length; i++) {
          const mod = weaponModules[i], { id, slot, head } = mod.userData;
          if (!slot || !mod.visible) continue;
          cards.put(pictured.get('mount'), mod.matrixWorld, cover, 0, 1, floor);
          cards.put(pictured.get(id), head.matrixWorld, cover, 0, 1, floor);
        }
      }
      // 렌즈의 붉은 빛무리는 깜박이므로 찍지 않는다. 그림판이 눈 쪽으로 당겨 서므로, 포탑에 가리지 않는 방향이면 빛무리도 그 앞으로 당긴다.
      const swap = seen && (cover > .5 || cover < 0 && cover > -.5);
      show(shtoraHalo, !swap);
      halo.visible = false;
      if (!swap) return;
      eye.setFromMatrixPosition(camera.matrixWorld);
      halo.position.setFromMatrixPosition(shtoraHalo.matrixWorld);
      eye.sub(halo.position);
      halo.visible = clear(way.copy(eye).transformDirection(turned.copy(turretYaw.matrixWorld).invert()));
      if (!halo.visible) return;
      const near = long / 2 / eye.length();
      halo.position.addScaledVector(eye, near);
      halo.scale.copy(shtoraHalo.scale).multiplyScalar(1 - near);
      halo.updateMatrix();
      halo.matrixWorld.copy(halo.matrix);
    },
  };
}
