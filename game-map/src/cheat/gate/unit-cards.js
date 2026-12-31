// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 멀리 있는 적과 잔해를 미리 찍은 그림(cards.js)으로 바꿔 그린다. 회전 날개의 흐린 판, 분사 불꽃, 항법등, 체력 막대, 그림자는 게임이 그리던 대로 둔다.
import * as T from 'three';
import { applyScorchedWreckMaterials, enemyGroup } from '../../../../game-mode/src/enemies/assets.js';
import { fleet } from '../../../../game-mode/src/enemies/units/index.js';
import { gunDetail } from '../../battle/unit-copy.js';
import { small } from './cards.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:unit-cards');

/** 기종마다 대표 하나에서 찍을 조각을 모은다. 포탑은 떨어져 나가거나 따로 돌므로 몸체와 나눈다. */
function gather() {
  const types = [], met = new Set();
  // 처음 자세로 세워 둔 숨은 사본을 먼저 본다.
  for (const root of [...enemyGroup.children].sort((a, b) => a.visible - b.visible)) {
    const parts = [];
    let turret;
    root.traverse(object => { const part = gunDetail(object); if (part) parts.push(part); if (object !== root && object.userData.unit) turret = object; });
    // 부서졌거나 단계가 바뀌는 중인 사본은 재질이 달라 건너뛴다. 같은 기종의 다른 사본에서 찍는다.
    const named = parts.flatMap(({ object }) => [object.material].flat()).find(({ name }) => name.startsWith('Fused '))?.name.slice(6);
    if (!named || met.has(parts[0].levels[0]) || parts.some(({ other }) => other.visible)) continue;
    for (const { levels } of parts) met.add(levels[0]);
    const kind = Object.keys(fleet).find(key => fleet[key].some(spec => spec?.id === named)), under = ({ object }) => { for (let at = object; at; at = at.parent) if (at === turret) return true; return false; };
    types.push({ kind: kind === 'jet' ? 'air' : kind, parts, pieces: [[root, parts.filter(part => !turret || !under(part))], ...turret ? [[turret, parts.filter(under)]] : []] });
  }
  return types;
}
/** 조각을 제 좌표에 세운 사본의 무리와 그 크기. `burnt` 면 게임이 부서진 적에 입히는 재질로 바꾼다. */
function stand(frame, parts, kind, burnt) {
  const group = new T.Group(), box = new T.Box3(), one = new T.Box3(), step = new T.Matrix4();
  for (const { object, levels } of parts) {
    const geometry = levels[1] ?? levels[0], mesh = object.clone(false), own = new T.Box3();
    mesh.geometry = geometry; mesh.visible = true; mesh.matrixWorld.identity();
    for (let at = object; at !== frame; at = at.parent) mesh.matrixWorld.premultiply(at.matrixAutoUpdate ? step.compose(at.position, at.quaternion, at.scale) : at.matrix);
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      one.copy(geometry.boundingBox);
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(i, step); one.applyMatrix4(step); }
      own.union(one);
      box.union(one.applyMatrix4(mesh.matrixWorld));
    }
    mesh.boundingSphere = own.getBoundingSphere(new T.Sphere());
    group.add(mesh);
  }
  if (burnt) applyScorchedWreckMaterials({ kind, root: group, hpGroup: null });
  return { meshes: group.children, centre: box.getCenter(new T.Vector3()), reach: box.getSize(new T.Vector3()).length() / 2 || 1, free() { for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose(); } };
}
function shown(object) { for (let at = object; at; at = at.parent) { if (!at.visible) return false; if (at === enemyGroup) return true; } return false; }

/** `take()` 로 그 장에 바꿀 것을 고르고 `draw(목록)` 이 납작한 목록에서 원래 조각을 빼고 그림을 넣는다. 그림은 재기 전에 `shoot()` 이 한 번만 찍는다. */
export function openUnitCards(cards) {
  const known = new Map(), owner = new WeakMap();
  let was = new Set(), now = new Set();
  return {
    /** `burnt` 면 그을린 잔해의 재질로, 아니면 지금 재질로 모든 기종을 찍는다. */
    shoot(name, burnt) {
      if (known.has(name)) return;
      const types = gather(), pieces = types.flatMap(({ kind, pieces: list }) => list.map(([frame, parts]) => ({ stand: () => stand(frame, parts, kind, burnt) })));
      if (!pieces.length) return;
      const taken = cards.shoot(name, pieces), found = new Map();
      for (const { parts, pieces: list } of types) { const own = taken.splice(0, list.length); for (const { levels } of parts) found.set(levels[0], own); }
      known.set(name, found);
    },
    /** 한 장의 고르기를 시작한다. */
    begin() { [was, now] = [now, was]; now.clear(); for (const name of known.keys()) cards.begin(name); },
    /** 화면에서 `pixels` 길이로 보이는 사본을 그림으로 바꾸면 참, 가까워 그대로 두면 거짓이다. 찍어 둔 그림이 없으면 undefined 다. */
    take(name, copy, { parts }, pixels) {
      const type = known.get(name)?.get(parts[0]?.levels[0]);
      if (!type) return undefined;
      if (!small(was.has(copy), pixels)) return false;
      now.add(copy);
      const { root: body, turretGrp, trackShoeMesh } = copy.made;
      if (!owner.has(parts[0].object)) for (const mesh of [...parts.flatMap(({ object, other }) => [object, other]), trackShoeMesh]) if (mesh) owner.set(mesh, copy);
      for (const [i, frame] of [body, turretGrp].entries()) if (type[i] && frame && shown(frame)) cards.put(name, type[i], frame.matrixWorld);
      return true;
    },
    /** 고른 사본의 조각을 목록에서 빼고 그림을 넣는다. 다음 장에는 게임이 목록을 새로 만든다. */
    draw(list) {
      if (!now.size) return;
      let kept = 0;
      for (let i = 0; i < list.length; i++) if (!now.has(owner.get(list[i]))) list[kept++] = list[i];
      list.length = kept;
      for (const name of known.keys()) cards.push(name, list);
    },
    close() { known.clear(); was.clear(); now.clear(); },
  };
}
