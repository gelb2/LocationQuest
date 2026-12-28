// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 가로등·신호등·전신주·거리 상자. 지도와 같은 모형을 미리 만들어 두고, 한 자리에 선 부품을 묶어 함께 넘긴다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { fixturePaint } from '../world-real/detail-range/look.js';
import { bench, benchFar, boxKind, cabinet, cabinetFar, hydrant, hydrantFar, pole, poleFar, subwayEntrance, subwayFar } from '../world-real/street-fixtures.js';
import { lampFar, lampModel, signalFar, signalModel } from '../world-real/street-objects.js';
import { away } from './street-tipping.js';

/** 서 있는 시설의 이름과, 쓰러뜨렸을 때 기록에 남는 이름. */
const standing = new Map([['Utility poles', '전신주'], ['Street lamps', '가로등'], ['Signal light', '신호등'], ['Street boxes', '거리 시설']]);
// 전투보다 먼저 연 조각은 이미 정점 배열을 해제했을 수 있다. 원형의 식별 정보만 쓴다.
const fixtureKey = (name, geometry) => name + ',' + (boxKind(geometry) ?? geometry.attributes.position.count);

/** 지도와 같은 종류·치수·재질로 파괴 가능한 거리 시설을 한 번만 만든다. 등이 달린 것의 재질을 돌려준다. */
function stockFixtures({ stock }) {
  const lit = fixturePaint('Fallen lamps'), plain = new THREE.MeshStandardMaterial({ name: 'Fallen fixtures', vertexColors: true, roughness: .8 });
  const fixture = (name, geometry, material, far) => stock(fixtureKey(name, geometry), geometry, material, 32, false, 'fallenLamp', far);
  fixture('Street lamps', lampModel(), lit, lampFar);
  fixture('Signal light', signalModel(), lit, signalFar);
  for (const loaded of [false, true]) fixture('Utility poles', pole(loaded), plain, poleFar(loaded));
  for (const [make, far] of [[hydrant, hydrantFar], [cabinet, cabinetFar], [subwayEntrance, subwayFar], [bench, benchFar]]) fixture('Street boxes', make(), plain, far);
  return lit;
}

export function fallenFixtures(shelf, tipping) {
  const keys = new WeakMap(), down = new Map(), tip = new THREE.Vector3(), turn = new THREE.Quaternion();
  const falling = new ReusePool(32 * 11, () => ({ tree: false, meshes: [], dir: [0, 0] }), old => {
    tipping.drop(old);
    if (down.get(old.key) === old) down.delete(old.key);
    shelf.unbundle(old);
  });
  const lit = stockFixtures(shelf);
  return {
    stands: mesh => standing.has(mesh.name),
    /** 새 조각의 시설이 어느 모형인지 적고, 쓰러진 등의 밝기는 마지막에 본 등을 따르게 한다. */
    know(mesh) {
      if (!mesh.isInstancedMesh || !standing.has(mesh.name)) return;
      keys.set(mesh, fixtureKey(mesh.name, mesh.geometry));
      const { glow } = mesh.material.userData;
      if (glow) lit.userData.glow.value = glow.value;
    },
    /** 한 번 부딪친 동안 같은 자리의 부품을 한 묶음으로 모은다. */
    begin() { down.clear(); },
    fell(mesh, at, offset, x, z) {
      const key = at[12].toFixed(1) + ',' + at[14].toFixed(1);
      let group = down.get(key);
      if (!group) {
        group = falling.dequeue();
        group.key = key; group.angle = 0; group.v = .5;
        away(group.dir, at[12] + offset[0] - x, at[14] + offset[1] - z);
        down.set(key, group);
        field.add(standing.get(mesh.name));
      }
      const slot = shelf.lay(keys.get(mesh) ?? fixtureKey(mesh.name, mesh.geometry), at, offset);
      slot.from.copy(slot.mesh.quaternion);
      shelf.bundle(slot, group);
    },
    commit() {
      for (const each of down.values()) tipping.start(each);
      down.clear();
    },
    lean(it) {
      turn.setFromAxisAngle(tip.set(it.dir[1], 0, -it.dir[0]), it.angle);
      for (const { mesh, from } of it.meshes) mesh.quaternion.copy(turn).multiply(from);
    },
    foot: it => it.meshes[0]?.mesh.position,
    rest(it) { shelf.unbundle(it); falling.release(it); },
    reset() {
      for (const group of falling.items) shelf.unbundle(group);
      falling.clear(); down.clear();
    },
    counts: () => falling.counts(),
  };
}
