// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 멀어서 작게 보이는 기체를 로딩 때 찍어 둔 그림판으로 그린다. 기종과 잔해를 나누지 않고 드로우콜 하나에 모은다.
import * as T from 'three';
import { applyScorchedWreckMaterials } from '../../../game-mode/src/enemies/assets.js';
import { openCards } from '../cards/index.js';
import { packsCards } from '../pictures/pack.js';
import { pictures, pixelScale } from '../shared/draw-rules.js';
import { unitLayer } from '../shared/unit-layers.js';
import { touch } from '../world-real/picture-size.js';
import { rules } from '../world-real/lod.js';
import { MeshStandardMaterial } from './three.js';
import { gunDetail } from './unit-copy.js';

const under = (object, top) => { for (let at = object; at; at = at.parent) if (at === top) return true; return false; };
/** 따로 움직이는 조각. 포탑은 떨어져 나가거나 따로 돌고, 큰 회전 날개는 늘 돈다. 꼬리 날개와 매단 폭탄은 몸체에 함께 찍는다. */
const moving = ['turretGrp', 'mainRotor', 'upperRotor'];

/** 사본 하나를 조각으로 나눈다. `part` 는 사본에서 그 조각을 싣는 무리의 이름이다. */
function framesOf(made) {
  const names = ['root', ...moving.filter(name => made[name])], parts = [];
  made.root.traverse(object => { const part = gunDetail(object); if (part) parts.push(part); });
  return names.map(part => ({ part, frame: made[part], parts: parts.filter(({ object }) => under(object, made[part]) && !names.some(other => other !== part && under(object, made[other]) && under(made[other], made[part]))) }));
}
/** 조각을 제 좌표에 세운 메시와, 같은 메시가 잔해가 될 때 입는 재질. `level` 은 찍는 거리 단계다. */
function standing({ frame, parts }, kind, level) {
  const step = new T.Matrix4(), group = new T.Group();
  const meshes = parts.map(({ object, levels }) => {
    const mesh = object.clone(false);
    mesh.geometry = levels[level] ?? levels[0]; mesh.visible = true; mesh.matrixWorld.identity();
    for (let at = object; at !== frame; at = at.parent) mesh.matrixWorld.premultiply(at.matrixAutoUpdate ? step.compose(at.position, at.quaternion, at.scale) : at.matrix);
    return mesh;
  }), own = meshes.map(({ material }) => material), spins = meshes.map(({ instanceColor }) => instanceColor);
  group.children = meshes;
  applyScorchedWreckMaterials({ kind, root: group });
  const burnt = meshes.map(({ material }) => material);
  meshes.forEach((mesh, i) => { mesh.material = own[i]; if (mesh.isInstancedMesh) mesh.instanceColor = spins[i]; });
  return { meshes, burnt };
}
/** 사본 `made` 의 조각마다 `cards.shoot()` 에 넘길 값을 준다. 처음 자세로 서 있는 사본이어야 한다. 그림판으로 바뀌는 자리에서 보이던 모형(`level` 2)을 찍는다. */
export function shotsOf(kind, made, spec, level = 2) {
  const air = kind === 'air' || kind === 'jet';
  return framesOf(made).filter(({ parts }) => parts.length).map(piece => ({ part: piece.part, frame: piece.frame, ...standing(piece, air ? 'air' : kind, level), length: spec.size.length ?? 8, sky: air, spins: piece.part.endsWith('Rotor') }));
}

/** 그림의 크기. 32기종과 호위전차, 컨테이너, 내 전차가 모두 들어간다. ASTC 를 읽지 못하면 압축하지 않으므로 칸을 줄인다: 휴대폰과 태블릿은 `plainCell`, 데스크톱은 57MB 안에 드는 `looseCell` 이다. */
const { cell, plainCell, looseCell } = pictures.unit, width = 1024, full = 5888;
export const cardRule = () => ({ ...pictures.unit, cell: packsCards() ? cell : touch ? plainCell : looseCell });
/** 한 장에 그리는 그림판의 한도. 나와 있는 기체와 잔해의 조각을 모두 센 수보다 많다. */
const most = 512;

/** 유닛의 그림판. `kinds` 는 묶어 그리는 기종들(unit-draw.js)이다. 켜고 끄는 값 `on` 은 치트 검증판이 바꾼다. */
export function openUnitCards({ renderer, lifetime, prepare, kinds }) {
  const rule = cardRule(), size = [width, Math.ceil(full * (rule.cell / cell) ** 2 / 256) * 256];
  const cards = openCards({ renderer, lifetime, rule, size, capacity: most, layer: unitLayer, name: 'Impostor enemy wreck turret', paint: new MeshStandardMaterial(), turn: prepare });
  const { mesh } = cards, { picture } = rules.enemy, shooting = [], inner = new T.Vector2();
  const state = { on: true };
  let failed;
  lifetime.defer(() => mesh.removeFromParent());
  /** 이번 장에 이 단계의 그림판이 나타난 정도. 0 이면 그리지 않는다. 사라지는 동안은 음수다(cards/index.js 의 `cover`). */
  function coverOf({ level, prior, blend }) {
    if (level === picture) return blend < 0 ? 1 : blend;
    return prior === picture && blend >= 0 ? blend ? -blend : 1 : 0;
  }
  function gather({ units, pictured }) {
    for (let i = 0; i < units.length; i++) {
      const { copy, root, state, shown, burnt } = units[i], { made } = copy;
      // 묶지 않기로 한 기체(`state` 0)도 모형이 없는 단계에서는 그림판이 대신 선다.
      if (copy.hidden || !shown && (state || !root.visible)) continue;
      const cover = coverOf(copy);
      if (!cover) continue;
      for (let k = 0; k < pictured.length; k++) {
        const { id, part } = pictured[k], frame = made[part];
        if (frame.visible) cards.put(id, frame.matrixWorld, cover, burnt ? 1 : 0);
      }
    }
  }
  return {
    cards, mesh, state,
    /** 로딩에서 셰이더를 올릴 때 첫 기종과 함께 그릴 것. */
    entries: group => group === kinds[0] ? [{ object: mesh, geometry: mesh.geometry, material: mesh.material, start: 0 }] : [],
    /** 한 기종을 찍는다. 로딩에서만 부르고 기다리지 않는다. 다 찍은 기종만 그림판으로 바뀐다. `group` 은 unit-draw.js 가 묶은 기종이다. */
    shoot(kind, spec, group) {
      const { copy } = group.units[0], shots = shotsOf(kind, copy.made, spec);
      shooting.push(Promise.all(shots.map(shot => cards.shoot(shot))).then(ids => {
        if (ids.some(id => id === undefined)) return;
        group.pictured = ids.map((id, i) => ({ id, part: shots[i].part }));
        for (const each of group.units) each.copy.carded = true;
      }).catch(error => { failed ??= error; }));
    },
    /** 맡긴 것을 다 찍을 때까지 기다리고 찍는 자리를 놓는다. */
    async settled() {
      await Promise.all(shooting);
      await cards.done();
      if (failed) throw failed;
    },
    /** 그릴 기체를 다 고른 뒤 부른다(unit-draw.js 의 arrange 다음). `more` 는 같은 드로우콜에 자리를 더 적는 쪽이다. */
    arrange(camera, more) {
      cards.begin(camera, pixelScale(camera, renderer.getDrawingBufferSize(inner).height));
      if (state.on) for (let i = 0; i < kinds.length; i++) if (kinds[i].pictured) gather(kinds[i]);
      more?.(cards);
      cards.end();
    },
  };
}
