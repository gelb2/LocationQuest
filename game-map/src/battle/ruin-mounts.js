// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 떼어 낸 건물이 빌려 쓰는 묶음 64벌: 무리, 기우는 축, 속을 채우는 심, 층 일곱.
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { buildInternalCore, refBuildings } from '../../../game-mode/src/world/buildings.js';
import { reserveCover } from '../world-real/occlusion.js';
import { skipId } from './skip-id.js';
import * as THREE from './three.js';
import { borrowLean, returnLean } from './wall-damage.js';

/** `evict` 는 빈 벌이 없을 때 가장 오래 쓴 건물을 치운다. */
export function ruinMounts(evict) {
  let frames;
  // 한 건물의 층 수는 최고 7개다. 층·골조의 장면 연결은 로딩 중에만 만든다.
  function prepareFrame() {
    const group = new THREE.Group(), pivot = new THREE.Group(), core = buildInternalCore(1, 36, 1);
    // 바닥 파편과 골조가 같은 상자 도형을 공유하면 가림 번호도 다른 건물로 샌다.
    const box = reserveCover(new THREE.BoxGeometry());
    for (const piece of core.children) piece.geometry = box;
    group.userData.unit = true;
    group.visible = false;
    group.add(pivot);
    pivot.add(core);
    const levels = Array.from({ length: 7 }, () => {
      const grp = new THREE.Group();
      grp.userData.unit = true;
      grp.userData.cuts = [];
      pivot.add(grp);
      return grp;
    });
    field.layer(group);
    return { group, pivot, core, levels, box, axis: new THREE.Vector3(), owner: null };
  }
  function borrow(b) {
    const frame = frames.dequeue();
    borrowLean(b, frame.axis);
    b.frame = frame;
    frame.owner = b;
    b.group = frame.group;
    b.group.visible = true;
    b.group.position.set(b.x, b.baseY, b.z);
    b.pivot = frame.pivot;
    b.pivot.quaternion.identity();
    b.coreMesh = buildInternalCore(b.w * .8, b.h, b.d * .8, frame.core);
    b.coreMesh.rotation.y = b.yaw;
    const slabs = Math.max(2, Math.min(7, Math.floor(b.h / 4.8)));
    for (let i = 0; i < 4 + slabs; i++) skipId();
  }
  /** 층을 다 걸기 전의 건물은 떼어 내지 않은 것으로 둔다. 합친 메쉬가 그대로 보인다. 칸이 모자랄 때 숨은 조각으로 거두지 않게 `cutting` 을 적는다(cut.js). */
  function stow(b) {
    b.cutting = true;
    b.frame.group.visible = false;
    b.group = b.pivot = b.coreMesh = null;
  }
  function show(b) {
    b.cutting = false;
    b.frame.group.visible = true;
    b.group = b.frame.group;
    b.pivot = b.frame.pivot;
    b.coreMesh = b.frame.core;
  }
  function giveBack(b) {
    if (b.frame?.owner !== b) return;
    b.cutting = false;
    returnLean(b);
    b.frame.group.visible = false;
    b.frame.owner = null;
    frames.release(b.frame);
    b.frame = null;
  }
  /** 로딩 때 64벌을 잡는다. `drop` 은 전투를 닫을 때 아직 빌린 건물에게 돌려받는다. */
  function reserve(lifetime, drop) {
    frames = new ReusePool(64, prepareFrame, frame => { if (frame.owner) evict(frame.owner); });
    lifetime.defer(() => {
      for (const frame of frames.items) {
        if (frame.owner) drop(frame.owner);
        frame.group.removeFromParent();
        frame.box.dispose();
      }
      frames.clear();
    });
    for (const frame of frames.items) refBuildings.add(frame.group);
  }
  return { borrow, stow, show, giveBack, reserve, counts: () => frames.counts() };
}
