// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 거리에서 쓰러지거나 눌린 것의 모형. 로딩 때 종류마다 정한 수를 만들어 장면에 등록하고, 전투 중에는 가렸다 보인다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { batches, scene } from './scene.js';
import { field } from '../../../game-mode/src/field/hook.js';

export function streetShelf(lifetime) {
  const models = new Map(), laid = new Set(), slots = new Map(), roots = [], materials = new Set(), geometries = new Set(), matrix = new THREE.Matrix4();

  // 조각이 사라져도 파괴 모형은 전투가 소유한다. 중간 반납은 등록을 유지하고 가린다.
  function discard(slot) {
    const group = slot.group;
    if (group) {
      group.meshes.splice(group.meshes.indexOf(slot), 1);
      slot.group = null;
    }
    slot.mesh.visible = false;
    slot.shelf = undefined;
    laid.delete(slot);
  }
  lifetime.defer(() => {
    for (const mesh of roots) scene.remove(mesh);
    for (const geometry of geometries) { batches.releaseGeometry(geometry); geometry.dispose(); }
    for (const material of materials) material.dispose();
    models.clear(); slots.clear(); roots.length = 0; materials.clear(); geometries.clear();
    laid.clear();
  });
  function stock(key, geometry, material, size, tint) {
    geometries.add(geometry); materials.add(material);
    if (models.has(key)) throw new Error('거리 파괴 모형 중복 ' + key);
    if (scene.batching) batches.reserve(geometry, material, size, true, tint);
    const model = { geometry, material };
    model.pool = new ReusePool(size, () => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      mesh.castShadow = true;
      if (tint) mesh.userData.color = [1, 1, 1];
      const slot = { model, mesh, from: new THREE.Quaternion(), group: null, shelf: undefined };
      roots.push(mesh);
      scene.add(mesh);
      slots.set(mesh, slot);
      return slot;
    }, discard);
    models.set(key, model);
  }
  /** 쓰러지거나 눌린 것 하나. 행렬과 색은 호출자가 다음 물체에 다시 쓴다. */
  function lay(key, at, [ox, oz], color) {
    const model = models.get(key);
    if (!model) throw new Error('준비하지 않은 거리 파괴 모형 ' + key);
    const slot = model.pool.dequeue(), mesh = slot.mesh;
    // 기존 Mesh 하나의 UUID에 쓰인 난수만큼 재현용 시드를 진행한다.
    if (field.seeded) for (let i = 0; i < 4; i++) Math.random();
    matrix.fromArray(at).decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.position.x += ox; mesh.position.z += oz;
    if (color) for (let i = 0; i < 3; i++) mesh.userData.color[i] = color[i];
    mesh.visible = true;
    laid.add(slot);
    return slot;
  }

  /** 한 시설을 이루는 모형들은 함께 넘어진다. */
  function bundle(slot, group) { slot.group = group; group.meshes.push(slot); }
  function unbundle(group) {
    for (const slot of group.meshes) slot.group = null;
    group.meshes.length = 0;
  }
  return {
    stock, lay, bundle, unbundle,
    own(material) { materials.add(material); },
    model: key => models.get(key),
    /** (x, z)에 놓인 `key` 모형을 치운다. 그 칸을 이미 다른 것이 쓰고 있으면 거짓이다. */
    pull(mesh, key, x, z) {
      const slot = slots.get(mesh);
      if (!laid.has(slot) || slot.model !== models.get(key) || mesh.position.x !== x || mesh.position.z !== z) return false;
      discard(slot);
      slot.model.pool.release(slot);
      return true;
    },
    /** 닫힌 조각 위의 것을 가린다. */
    shut(id, frame) {
      for (const slot of laid) {
        const { mesh } = slot;
        if (mesh.visible && frame.at(mesh.position.x, mesh.position.z) === id) { slot.shelf = id; mesh.visible = false; }
      }
    },
    open(id) { for (const slot of laid) if (slot.shelf === id) { slot.shelf = undefined; slot.mesh.visible = true; } },
    reset() {
      for (const slot of laid) { slot.mesh.visible = false; slot.shelf = undefined; }
      for (const model of models.values()) model.pool.clear();
      laid.clear();
    },
    counts(result) { for (const [key, model] of models) result[key] = model.pool.counts(); },
  };
}
