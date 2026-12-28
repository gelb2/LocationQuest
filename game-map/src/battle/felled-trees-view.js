// 정본: [나무 수와 비용](../../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
// 쓰러진 나무의 그림. 카메라 가까이는 모형, 그 밖은 줄기를 따라 눕힌 임포스터 한 장이다. 화면에 드는 것만 담는다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules } from '../shared/draw-rules.js';
import { unitLayer } from '../shared/unit-layers.js';
import { stepLod } from '../world-real/lod.js';
import { touch } from '../world-real/picture-size.js';
import { skeletons } from '../world-real/tree-model.js';
import { lend, reach } from '../world-real/tree-near.js';
import { aim } from '../world-real/tree-patches.js';
import { scene } from './scene.js';

const rules = drawRules({ battle: true, touch }), cellSize = rules.reach.cell;
/** 모형이 임포스터로 바뀌는 거리와 그리는 끝(m). 카메라에서 나무 가운데까지 잰다. */
const edge = Math.min(rules.felledTree.lod.m[0], rules.felledTree.impostor.m), end = rules.felledTree.end.m;

/** `most` 는 함께 누워 있는 나무 수, `room` 은 수종마다 모형을 담을 자리다. */
export function felledView(lifetime, { most, room }) {
  const empty = new THREE.BufferGeometry(), plain = new THREE.MeshBasicMaterial();
  lifetime.defer(() => { empty.dispose(); plain.dispose(); });
  const spot = new THREE.Vector3(), eye = new THREE.Vector3(), sight = new THREE.Frustum(), lens = new THREE.Matrix4(), ball = new THREE.Sphere();
  const shown = new Int32Array(most), shares = new Float32Array(most);
  let seen = 0, exploring = false, planted = false;

  /** 함께 담는 메시들. 칸마다 상자(번호와 두 모서리)를 적어 두고 그리기 직전에 오클루전을 묻는다. */
  function makeStage(names, bodies, capacity) {
    const stage = { count: 0, cells: 0, boxes: new Float64Array(capacity * 7), sphere: new THREE.Sphere(), low: new THREE.Vector3(), high: new THREE.Vector3() };
    stage.meshes = bodies.map((body, at) => {
      body.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
      const mesh = new THREE.InstancedMesh(body, plain, capacity);
      mesh.name = names[at];
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
      mesh.count = 0; mesh.visible = false;
      mesh.boundingSphere = stage.sphere; mesh.frustumCulled = true;
      mesh.receiveShadow = true;
      mesh.layers.set(unitLayer);
      let held = -1;
      mesh.onBeforeRender = (renderer, from, camera) => {
        // 로딩에서 한 번 그려 보는 카메라에는 그대로 보낸다.
        if (camera.userData.flightPreparation) return;
        if (stage === cards) aim(camera, !exploring);
        if (!hidden(stage, camera)) return;
        held = mesh.count; mesh.count = 0;
      };
      mesh.onAfterRender = () => { if (held >= 0) { mesh.count = held; held = -1; } };
      lifetime.defer(() => { mesh.removeFromParent(); mesh.dispose(); body.dispose(); mesh.geometry = empty; mesh.material = plain; });
      scene.draw(mesh);
      return mesh;
    });
    return stage;
  }
  const woods = skeletons.map(() => makeStage(['Felled tree trunks', 'Felled tree crowns'], [new THREE.BufferGeometry(), new THREE.BufferGeometry()], room));
  const flat = new THREE.PlaneGeometry(1, 1);
  flat.setAttribute('treeKind', new THREE.InstancedBufferAttribute(new Float32Array(most), 1));
  const cards = makeStage(['Impostor felledTree'], [flat], most);

  /** 담은 나무가 선 칸이 모두 건물에 가렸거나, 탐색에서 모형이 모두 멀면 참이다. */
  function hidden(stage, camera) {
    if (exploring && stage !== cards && stage.sphere.distanceToPoint(eye.setFromMatrixPosition(camera.matrixWorld)) > reach) return true;
    const { boxes, cells } = stage;
    for (let i = 0; i < cells * 7; i += 7) if (!coveredByBuildings(camera, boxes[i + 1], boxes[i + 2], boxes[i + 3], boxes[i + 4], boxes[i + 5], boxes[i + 6])) return false;
    return true;
  }
  function clear(stage) {
    stage.count = stage.cells = 0;
    stage.low.setScalar(Infinity); stage.high.setScalar(-Infinity);
  }
  /** 나무 가운데를 `spot` 에 적고 그림이 닿는 반지름을 돌려준다. */
  function measure(tree) {
    const { at } = tree;
    spot.set(at[12] + at[4] * .5, at[13] + at[5] * .5, at[14] + at[6] * .5);
    return tree.height * .55 + tree.spread * 1.2;
  }
  function put(stage, tree, cover) {
    const at = stage.count++, size = measure(tree), { x, y, z } = spot, { boxes, low, high } = stage;
    for (const { instanceMatrix, geometry } of stage.meshes) { instanceMatrix.array.set(tree.at, at * 16); geometry.attributes.lodDither.array[at] = cover; }
    tree.color.toArray(stage.meshes.at(-1).instanceColor.array, at * 3);
    low.x = Math.min(low.x, x - size); low.y = Math.min(low.y, y - size); low.z = Math.min(low.z, z - size);
    high.x = Math.max(high.x, x + size); high.y = Math.max(high.y, y + size); high.z = Math.max(high.z, z + size);
    const key = Math.floor(x / cellSize) * 65536 + Math.floor(z / cellSize);
    let i = (stage.cells - 1) * 7;
    while (i >= 0 && boxes[i] !== key) i -= 7;
    if (i < 0) {
      i = stage.cells++ * 7;
      boxes[i] = key;
      boxes[i + 1] = boxes[i + 2] = boxes[i + 3] = Infinity; boxes[i + 4] = boxes[i + 5] = boxes[i + 6] = -Infinity;
    }
    boxes[i + 1] = Math.min(boxes[i + 1], x - size); boxes[i + 2] = Math.min(boxes[i + 2], y - size); boxes[i + 3] = Math.min(boxes[i + 3], z - size);
    boxes[i + 4] = Math.max(boxes[i + 4], x + size); boxes[i + 5] = Math.max(boxes[i + 5], y + size); boxes[i + 6] = Math.max(boxes[i + 6], z + size);
    return at;
  }
  function send(stage) {
    const { count, sphere, low, high } = stage;
    if (count) { sphere.center.addVectors(low, high).multiplyScalar(.5); sphere.radius = low.distanceTo(high) / 2; }
    for (const mesh of stage.meshes) {
      mesh.count = count; mesh.visible = count > 0;
      if (!count) continue;
      upload(mesh.instanceMatrix, count * 16);
      upload(mesh.geometry.attributes.lodDither, count);
    }
    if (count) upload(stage.meshes.at(-1).instanceColor, count * 3);
  }
  return {
    /** 조각이 받은 나무 모형과 그림을 끼운다. */
    plant(kit) {
      if (planted) return;
      planted = true;
      woods.forEach(({ meshes: [trunk, crown] }, kind) => {
        lend(trunk.geometry, kit.models[kind].wood); lend(crown.geometry, kit.models[kind].leaves);
        trunk.material = kit.barks[kind]; crown.material = kit.leaves[kind];
      });
      cards.meshes[0].material = kit.felled;
    },
    /** 자리가 바뀌었다. 다음 그림에서 다시 담는다. */
    moved() { seen = -1; },
    /** 화면에 드는 나무만 거리에 따라 모형이나 임포스터로 담는다. 담은 것과 몫이 그대로이면 다시 올리지 않는다.
     * 카메라를 주지 않으면(탐색) 모두 두 벌로 담고, 어느 쪽을 칠할지는 셰이더가 카메라의 거리로 가른다. */
    show(felled, camera, time) {
      if (!felled.length && !seen) return;
      camera?.updateMatrixWorld();
      if (camera) sight.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (camera) eye.setFromMatrixPosition(camera.matrixWorld);
      let n = 0, same = seen >= 0 && exploring === !camera;
      exploring = !camera;
      for (let i = felled.length - 1; i >= 0; i--) {
        const tree = felled[i];
        if (!tree.kept) continue;
        let share = -1;
        if (camera) {
          ball.radius = measure(tree); ball.center.copy(spot);
          const away = spot.distanceTo(eye);
          share = Math.fround(stepLod(tree, away, edge, time));
          if (away >= end || !sight.intersectsSphere(ball)) continue;
        }
        if (shown[n] !== i || shares[n] !== share) { shown[n] = i; shares[n] = share; same = false; }
        n++;
      }
      if (same && n === seen) return;
      seen = n;
      for (const stage of woods) clear(stage);
      clear(cards);
      for (let k = 0; k < n; k++) {
        const tree = felled[shown[k]], share = shares[k];
        if (share) put(woods[tree.kind], tree, share < 0 ? 0 : 1 + share);
        if (share < 1) flat.attributes.treeKind.array[put(cards, tree, share < 0 ? -1 : -1 - share)] = tree.kind;
      }
      for (const stage of woods) send(stage);
      send(cards);
      if (n) upload(flat.attributes.treeKind, cards.count);
    },
    reset() {
      seen = 0;
      for (const stage of woods) { clear(stage); send(stage); }
      clear(cards); send(cards);
    },
  };
}

/** 앞에서부터 `length` 개의 값만 올린다. */
export function upload(attribute, length) {
  const range = attribute.range ??= { start: 0, count: 0 };
  range.count = length;
  attribute.updateRanges.length = 0;
  attribute.updateRanges.push(range);
  attribute.needsUpdate = true;
}
