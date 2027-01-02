// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 떼어 낸 건물이 빌려 쓰는 묶음 48벌: 무리, 기우는 축, 속을 채우는 심, 층 일곱. 불변 속성(상자 정점·법선·UV·색인)은 한 벌만 올린다.
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { buildInternalCore, refBuildings } from '../../../game-mode/src/world/buildings.js';
import { touch } from '../gpu-arrays.js';
import { reserveCover } from '../world-real/occlusion.js';
import { skipId } from './skip-id.js';
import * as THREE from './three.js';
import { borrowLean, returnLean } from './wall-damage.js';

/** 한 건물의 바닥판은 최고 7장이다. */
const most = 7;
/** `buildInternalCore` 가 `plan` 에 적은 바닥판의 크기와 높이를 묶음의 정점에 굽는다. 회전과 기울기는 심과 축의 행렬이 맡는다. */
function layFloors({ plan, floors, box, lead }) {
  const { slabs } = floors.userData, { array } = floors.attributes.position, { array: unit } = box.attributes.position, { scale } = plan.children[1];
  let many = 0;
  for (let s = 1; s < plan.children.length && plan.children[s].visible; s++, many++) {
    const { y } = plan.children[s].position, from = many * unit.length;
    for (let i = 0; i < unit.length; i += 3) {
      array[from + i] = unit[i] * scale.x;
      array[from + i + 1] = unit[i + 1] * scale.y + y;
      array[from + i + 2] = unit[i + 2] * scale.z;
    }
    slabs.heights[many] = y;
  }
  touch(floors.attributes.position, 0, many * unit.length);
  floors.setDrawRange(0, many * slabs.corners);
  // 판 하나의 공은 상자의 공을 가장 긴 변만큼 키운 것이다. three.js 가 낱장을 거를 때 쓰던 공과 같다.
  const low = slabs.heights[0], high = slabs.heights[many - 1];
  slabs.radius = box.boundingSphere.radius * Math.max(scale.x, scale.y, scale.z);
  floors.boundingBox.min.set(-scale.x / 2, low - scale.y / 2, -scale.z / 2);
  floors.boundingBox.max.set(scale.x / 2, high + scale.y / 2, scale.z / 2);
  floors.boundingSphere.center.set(0, (low + high) / 2, 0);
  floors.boundingSphere.radius = (high - low) / 2 + slabs.radius;
  // 기둥과 바닥판을 아우르는 공으로 거리 단계를 고른다. 기둥보다 넓은 바닥판이 먼저 임포스터로 넘어가지 않는다.
  const shaft = plan.children[0];
  lead.geometry.boundingSphere.set(shaft.position, box.boundingSphere.radius * Math.max(shaft.scale.x, shaft.scale.y, shaft.scale.z));
  lead.geometry.boundingSphere.union(floors.boundingSphere);
}

/** `evict` 는 빈 벌이 없을 때 가장 오래 쓴 건물을 치운다. */
export function ruinMounts(evict) {
  let frames, baseBox, sharedFloors;
  // 층·골조의 장면 연결은 로딩 중에만 만든다.
  function prepareFrame() {
    // 바닥판을 한 장 덜 만든다. 묶음 도형이 그 번호의 난수를 대신 써서 로딩의 난수 차례가 낱장일 때와 같다.
    const group = new THREE.Group(), pivot = new THREE.Group(), core = buildInternalCore(1, 30, 1), [shaft, slab] = core.children;
    // 바닥 파편과 골조가 불변 정점·법선·UV·색인은 함께 쓰고, 가림 번호(`coverOwner`)만 건물마다 따로 둔다.
    if (!baseBox) {
      baseBox = new THREE.BoxGeometry();
      baseBox.computeBoundingBox();
      baseBox.computeBoundingSphere();
    }
    const box = new THREE.BufferGeometry();
    box.setIndex(baseBox.index);
    for (const [name, attr] of Object.entries(baseBox.attributes)) box.setAttribute(name, attr);
    box.boundingSphere = baseBox.boundingSphere;
    box.boundingBox = baseBox.boundingBox;
    reserveCover(box);
    const lead = { geometry: { boundingSphere: new THREE.Sphere() }, matrixWorld: core.matrixWorld };
    let floors, plan = core;
    if (core.children.length > 2) {
      // 바닥판은 메시 하나에 굽는다. 판마다 끝, 가림, 단계를 고르는 일은 그대로다(world-real/part-spans.js).
      core.remove(...core.children.slice(2));
      const { position, normal, uv } = box.attributes, { index } = box;
      if (!sharedFloors) {
        const order = new Uint16Array(most * index.count);
        for (let i = 0; i < order.length; i++) order[i] = index.array[i % index.count] + Math.floor(i / index.count) * position.count;
        const attrs = {};
        for (const [name, { array, itemSize }] of Object.entries({ normal, uv })) {
          const all = new Float32Array(most * array.length);
          for (let at = 0; at < all.length; at += array.length) all.set(array, at);
          attrs[name] = new THREE.BufferAttribute(all, itemSize);
        }
        sharedFloors = { index: new THREE.BufferAttribute(order, 1), normal: attrs.normal, uv: attrs.uv };
      }
      floors = new THREE.BufferGeometry();
      floors.setIndex(sharedFloors.index);
      floors.setAttribute('position', new THREE.BufferAttribute(new Float32Array(most * position.array.length), position.itemSize));
      floors.setAttribute('normal', sharedFloors.normal);
      floors.setAttribute('uv', sharedFloors.uv);
      reserveCover(floors);
      floors.computeBoundingBox();
      floors.computeBoundingSphere();
      floors.userData.slabs = { heights: new Float64Array(most), radius: 0, corners: index.count };
      slab.scale.set(1, 1, 1);
      slab.position.set(0, 0, 0);
      // 치수를 받아 적는 자리. 기둥은 실제 메시이고 바닥판은 장면에 없다.
      plan = { visible: false, children: [shaft, ...Array.from({ length: most }, () => ({ visible: true, scale: new THREE.Vector3(), position: new THREE.Vector3() }))] };
      // 셰이더와 버퍼를 준비하는 그림이 빈 도형을 만나지 않게 일곱 장을 깔아 둔다.
      buildInternalCore(1, 36, 1, plan);
      layFloors({ plan, floors, box, lead });
    } else if (shaft) {
      lead.geometry.boundingSphere.set(shaft.position, box.boundingSphere.radius * Math.max(shaft.scale.x, shaft.scale.y, shaft.scale.z));
    }
    // 심은 벽과 함께 원 밖에서 먼 상자로 넘어간다(world-real/stand-ring.js).
    // 기둥과 바닥판은 둘을 모두 감싸는 공(`lead`)의 거리로 같은 단계를 쓴다.
    for (const piece of core.children) { piece.geometry = floors && piece === slab ? floors : box; piece.userData.ringed = true; piece.userData.lead = lead; }
    group.userData.unit = true;
    group.visible = false;
    group.add(pivot);
    pivot.add(core);
    const levels = Array.from({ length: 7 }, () => {
      const grp = new THREE.Group();
      grp.userData.unit = true;
      grp.userData.cuts = [];
      // 보이는 외벽 한 장을 잃으면 건물 전체를 치운다(cut.js). 숨긴 조각과 깨진 단면은 건물을 치우지 않는다.
      grp.userData.lose = (rank, torn) => { if (rank > 0 && !torn && grp.userData.house) evict(grp.userData.house); };
      pivot.add(grp);
      return grp;
    });
    field.layer(group);
    return { group, pivot, core, plan, floors, levels, box, lead, axis: new THREE.Vector3(), owner: null };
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
    buildInternalCore(b.w * .8, b.h, b.d * .8, frame.plan);
    if (frame.floors) layFloors(frame);
    else {
      const shaft = frame.plan.children[0];
      if (shaft) frame.lead.geometry.boundingSphere.set(shaft.position, frame.box.boundingSphere.radius * Math.max(shaft.scale.x, shaft.scale.y, shaft.scale.z));
    }
    b.coreMesh = frame.core;
    b.coreMesh.visible = false;
    b.coreMesh.rotation.y = b.yaw;
    const slabs = Math.max(2, Math.min(7, Math.floor(b.h / 4.8)));
    for (let i = 0; i < 4 + slabs; i++) skipId();
  }
  function giveBack(b) {
    if (b.frame?.owner !== b) return;
    returnLean(b);
    b.frame.group.visible = false;
    b.frame.floors?.setDrawRange(0, 0);
    b.frame.owner = null;
    frames.release(b.frame);
    b.frame = null;
  }
  /** 로딩 때 48벌(40+채 동시 붕괴 + 대기 건물 여유)을 잡는다. `drop` 은 전투를 닫을 때 아직 빌린 건물에게 돌려받는다. `stage(메시)` 는 심을 거리에 맞는 단계로 보내고 끝과 가림을 견주게 한다. */
  function reserve(lifetime, drop, stage) {
    frames = new ReusePool(48, prepareFrame, frame => { if (frame.owner) evict(frame.owner); });
    lifetime.defer(() => {
      for (const frame of frames.items) {
        if (frame.owner) drop(frame.owner);
        frame.group.removeFromParent();
        frame.box.dispose();
        frame.floors?.dispose();
      }
      baseBox?.dispose();
      baseBox = sharedFloors = undefined;
      frames.clear();
    });
    for (const frame of frames.items) { refBuildings.add(frame.group); stage?.(frame.core); }
  }
  return { borrow, giveBack, reserve, counts: () => frames.counts() };
}
