// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 거리에서 쓰러지거나 눌린 것의 모형. 로딩 때 종류마다 정한 수를 만들어 장면에 등록하고, 전투 중에는 가렸다 보인다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { batches, scene } from './scene.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { shelfView } from './shelf-view.js';

/** `boxes` 는 먼 것을 그리는 지도의 상자 묶음이다. */
export function streetShelf(lifetime, boxes) {
  const models = new Map(), laid = new Set(), slots = new Map(), roots = [], materials = new Set(), geometries = new Set(), matrix = new THREE.Matrix4();
  const view = shelfView(laid, boxes);
  let clock = 0;
  lifetime.defer(view.close);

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
    view.moved();
  }
  lifetime.defer(() => {
    for (const mesh of roots) scene.remove(mesh);
    for (const geometry of geometries) { batches.releaseGeometry(geometry); geometry.dispose(); }
    for (const material of materials) material.dispose();
    models.clear(); slots.clear(); roots.length = 0; materials.clear(); geometries.clear();
    laid.clear();
  });
  /** `kind` 는 조건표의 줄(fallenLamp, crushedCar), `far` 는 멀리서 대신 서는 상자들이다. 상자를 주지 않으면 모형의 단계에서 사라진다. */
  function stock(key, geometry, material, size, tint, kind, far) {
    geometries.add(geometry); materials.add(material);
    if (models.has(key)) throw new Error('거리 파괴 모형 중복 ' + key);
    if (scene.batching) batches.reserve(geometry, material, size, true, tint);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const model = { geometry, material, kind, far, ball: geometry.boundingSphere.clone() };
    model.pool = new ReusePool(size, () => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      mesh.castShadow = true;
      if (tint) mesh.userData.color = [1, 1, 1];
      // `shelf` 는 가린 조각의 번호, `close` 는 모형으로 그릴 거리인지다.
      // `near` 와 `old` 는 지금과 앞 단계의 상자, `share` 는 지금 단계가 나타난 몫, `asked` 와 `hidden` 은 건물에 가렸는지 물었는지와 그 답, `sent` 는 상자를 보냈는지, `anew` 는 자리나 상자가 바뀌어 다시 적어야 하는지다(shelf-view.js).
      const slot = { model, mesh, from: new THREE.Quaternion(), group: null, shelf: undefined, close: true, placed: new Float32Array(16), at: new THREE.Vector3(), radius: 0, near: undefined, old: undefined, share: 1, asked: false, hidden: false, sent: false, anew: true, reveal() { mesh.visible = slot.shelf === undefined && slot.close; } };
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
    slot.close = mesh.visible = true;
    laid.add(slot);
    view.fresh(slot);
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
        const { mesh: { position: { x, z } } } = slot;
        if (slot.shelf === undefined && frame.at(x, z) === id) { slot.shelf = id; slot.reveal(); }
      }
      view.moved();
    },
    open(id) { for (const slot of laid) if (slot.shelf === id) { slot.shelf = undefined; slot.reveal(); } view.moved(); },
    tick(dt) { clock += dt; },
    /** 거리의 단계를 고른다. 전투 묶음을 적기 전에 부른다. */
    show(camera, scale) { view.show(camera, clock, scale); },
    hide: view.hide,
    reset() {
      for (const slot of laid) { slot.mesh.visible = false; slot.shelf = undefined; }
      for (const model of models.values()) model.pool.clear();
      laid.clear();
      view.moved();
    },
    counts(result) { for (const [key, model] of models) result[key] = model.pool.counts(); },
  };
}
