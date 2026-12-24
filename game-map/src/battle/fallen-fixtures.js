// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 가로등·신호등·전신주·거리 상자. 지도와 같은 모형을 미리 만들어 두고, 한 자리에 선 부품을 묶어 함께 넘긴다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { litAs } from './merge.js';
import { bench, boxKind, cabinet, hydrant, pole, subwayEntrance } from '../world-real/street-fixtures.js';
import { lampHead, lampPost, signalLight, signalPost } from '../world-real/street-objects.js';
import { away } from './street-tipping.js';

const standing = new Set(['Utility poles', 'Street posts', 'Street lamps', 'Signal light', 'Street boxes']);
// 전투보다 먼저 연 조각은 이미 정점 배열을 해제했을 수 있다. 원형의 식별 정보만 쓴다.
const fixtureKey = (name, geometry, material) => [name, boxKind(geometry) ?? geometry.attributes.position.count, material.emissive.getHex()].join();

/** 지도와 같은 종류·치수·재질로 파괴 가능한 거리 시설을 한 번만 만든다. */
function stockFixtures({ stock }) {
  const fixture = (geometry, material) => stock(fixtureKey(material.name, geometry, material), geometry, material, 32, false);
  const metal = new THREE.MeshStandardMaterial({ name: 'Street posts', color: '#6f7a78', roughness: .5, metalness: .4, side: THREE.DoubleSide });
  fixture(lampPost(), metal);
  fixture(signalPost(), metal);
  fixture(lampHead(), new THREE.MeshStandardMaterial({ name: 'Street lamps', color: '#e9e6d8', emissive: '#ffdf9a', emissiveIntensity: 0 }));
  for (const [slot, color] of [[0, '#d8352c'], [2, '#25b35c']]) {
    fixture(signalLight(slot, true), new THREE.MeshStandardMaterial({ name: 'Signal light', color, emissive: color, emissiveIntensity: slot ? .9 : .15 }));
  }
  const posts = new THREE.MeshStandardMaterial({ name: 'Utility poles', vertexColors: true, roughness: .8 });
  for (const loaded of [false, true]) fixture(pole(loaded), posts);
  const boxes = new THREE.MeshStandardMaterial({ name: 'Street boxes', vertexColors: true, roughness: .8 });
  for (const make of [hydrant, cabinet, subwayEntrance, bench]) fixture(make(), boxes);
}

export function fallenFixtures(shelf, tipping) {
  const keys = new WeakMap(), down = new Map(), tip = new THREE.Vector3(), turn = new THREE.Quaternion();
  const falling = new ReusePool(32 * 11, () => ({ tree: false, meshes: [], dir: [0, 0] }), old => {
    tipping.drop(old);
    if (down.get(old.key) === old) down.delete(old.key);
    shelf.unbundle(old);
  });
  stockFixtures(shelf);
  return {
    stands: mesh => standing.has(mesh.name),
    /** 새 조각의 시설이 어느 모형인지 적고, 모형의 밝기는 마지막에 본 시설을 따르게 한다. */
    know(mesh) {
      if (!mesh.isInstancedMesh || !standing.has(mesh.name) || mesh.userData.range?.[0] >= 100) return;
      const key = fixtureKey(mesh.name, mesh.geometry, mesh.material), model = shelf.model(key);
      keys.set(mesh, key);
      if (model) {
        if (!model.source) litAs(model.material, () => model.source);
        model.source = mesh.material;
      }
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
        field.add(mesh.name === 'Utility poles' ? '전신주' : mesh.name === 'Street boxes' ? '거리 시설' : mesh.name === 'Street lamps' || mesh.geometry.attributes.position.count < 100 ? '가로등' : '신호등');
      }
      const slot = shelf.lay(keys.get(mesh) ?? fixtureKey(mesh.name, mesh.geometry, mesh.material), at, offset);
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
