// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 쓰러진 나무 480그루: 넘어지는 자리, 화면에 드는 것만 담은 그림, 지도에 맡기는 그림자.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { skeletons } from '../world-real/tree-model.js';
import { castManyLayer, unitLayer } from '../shared/unit-layers.js';
import { scene } from './scene.js';
import { away, treeRest } from './street-tipping.js';

export function felledTrees(lifetime, tipping) {
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), spin = new THREE.Quaternion(), tip = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), white = new THREE.Color('#fff');
  // 나무 하나는 줄기와 잎 두 인스턴스다. 지도의 나무 재질이 거리에 따라 옅어지는 것까지 그대로 쓴다.
  const felled = [];
  const treePool = new ReusePool(480, () => ({ tree: true, color: new THREE.Color(), dir: [0, 0], at: new Float32Array(16), kept: false, still: false }), old => {
    felled.shift();
    if (old.still) lostStill = true;
    old.still = old.kept = false;
    tipping.drop(old);
  });
  // 나무 키트가 아직 도착하지 않아도 인스턴스 버퍼와 장면 등록은 로딩 때 끝낸다.
  const woodRoom = 96, empty = new THREE.BufferGeometry(), plain = new THREE.MeshBasicMaterial();
  lifetime.defer(() => { empty.dispose(); plain.dispose(); });
  const makeWoods = layer => skeletons.map(() => [0, 1].map(() => {
    const mesh = new THREE.InstancedMesh(empty, plain, woodRoom);
    if (layer === unitLayer) mesh.setColorAt(0, white);
    mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false;
    mesh.castShadow = layer !== unitLayer; mesh.receiveShadow = layer === unitLayer;
    mesh.userData.shadowOnly = layer !== unitLayer;
    mesh.layers.set(layer);
    lifetime.defer(() => { mesh.removeFromParent(); mesh.dispose(); mesh.geometry = empty; mesh.material = plain; });
    scene.draw(mesh);
    return mesh;
  }));
  // 화면에 드는 나무만 그리는 벌, 넘어지는 동안의 그림자, 멈춰서 지도 그림자의 사본에 한 번만 얹는 그림자.
  const woods = makeWoods(unitLayer), swinging = makeWoods(castManyLayer), settled = makeWoods(castManyLayer);
  const counts = new Int32Array(woods.length), shown = new Int32Array(480), sight = new THREE.Frustum(), lens = new THREE.Matrix4(), ball = new THREE.Sphere();
  let shadows, lostStill = false, seenTrees = 0;
  /** 조각이 받은 나무 모형을 끼운다. */
  function plant(kit) {
    if (woods[0][0].geometry !== empty) return;
    for (let kind = 0; kind < woods.length; kind++) {
      const [wood, leaves] = woods[kind];
      wood.material = kit.barks[kind]; leaves.material = kit.leaves[kind];
      for (const pair of [woods[kind], swinging[kind], settled[kind]]) { pair[0].geometry = kit.models[kind].wood; pair[1].geometry = kit.models[kind].leaves; }
    }
  }
  let treesMoved = false;
  /** 심은 줄 하나를 (x, z) 바깥쪽으로 넘긴다. */
  function fell(row, color, [ox, oz], x, z) {
    const tree = treePool.dequeue();
    tree.x = row.x + ox; tree.y = row.y; tree.z = row.z + oz;
    tree.spread = row.spread; tree.height = row.height; tree.turn = row.turn; tree.kind = row.variant;
    tree.color.copy(color); tree.angle = 0; tree.v = .6; tree.still = false;
    away(tree.dir, tree.x - x, tree.z - z);
    felled.push(tree); tipping.start(tree);
    treesMoved = true;
  }
  function fill(group, wanted) {
    counts.fill(0);
    for (let i = felled.length - 1; i >= 0; i--) {
      const tree = felled[i];
      if (!tree.kept || !wanted(tree)) continue;
      const pair = group[tree.kind], at = counts[tree.kind]++ * 16;
      pair[0].instanceMatrix.array.set(tree.at, at); pair[1].instanceMatrix.array.set(tree.at, at);
    }
    for (let kind = 0; kind < group.length; kind++) for (const mesh of group[kind]) send(mesh, counts[kind]);
  }
  function upload(attribute, length) {
    const range = attribute.range ??= { start: 0, count: 0 };
    range.count = length;
    attribute.updateRanges.length = 0;
    attribute.updateRanges.push(range);
    attribute.needsUpdate = true;
  }
  function send(mesh, count) {
    mesh.count = count; mesh.visible = count > 0;
    if (!count) return;
    upload(mesh.instanceMatrix, count * 16);
    if (mesh.instanceColor) upload(mesh.instanceColor, count * 3);
  }
  const isStill = tree => tree.still, isSwinging = tree => !tree.still;
  /** 넘어지는 나무의 자리를 셈하고 그림자를 나눠 담는다. 종류마다 최근에 쓰러진 `woodRoom` 그루를 남긴다. */
  function draw() {
    if (!treesMoved || woods[0][0].geometry === empty) return;
    treesMoved = false;
    seenTrees = -1;
    counts.fill(0);
    let more = false;
    for (let i = felled.length - 1; i >= 0; i--) {
      const tree = felled[i], kept = counts[tree.kind]++ < woodRoom;
      if (tree.kept && !kept && tree.still) { lostStill = true; tree.still = false; }
      tree.kept = kept;
      if (!kept || tree.still) continue;
      turn.setFromAxisAngle(tip.set(tree.dir[1], 0, -tree.dir[0]), tree.angle).multiply(spin.setFromAxisAngle(up, tree.turn));
      matrix.compose(tip.set(tree.x, tree.y, tree.z), turn, scale.set(tree.spread, tree.height, tree.spread)).toArray(tree.at);
      if (shadows && tree.angle >= treeRest) tree.still = more = true;
    }
    if (more || lostStill) {
      fill(settled, isStill);
      if (more) for (const pair of settled) for (const mesh of pair) if (mesh.count) shadows.rest(mesh);
      if (lostStill) shadows?.owe();
      lostStill = false;
    }
    fill(swinging, isSwinging);
  }
  /** 카메라에 드는 쓰러진 나무만 담는다. 보이는 나무가 그대로이면 다시 올리지 않는다. 카메라를 주지 않으면 모두 담는다. */
  function show(camera) {
    if (!felled.length && !seenTrees) return;
    camera?.updateMatrixWorld();
    if (camera) sight.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let n = 0, same = seenTrees >= 0;
    for (let i = felled.length - 1; i >= 0; i--) {
      const tree = felled[i];
      if (!tree.kept) continue;
      ball.center.set(tree.x, tree.y, tree.z); ball.radius = tree.height + tree.spread;
      if (camera && !sight.intersectsSphere(ball)) continue;
      if (shown[n] !== i) { shown[n] = i; same = false; }
      n++;
    }
    if (same && n === seenTrees) return;
    seenTrees = n;
    counts.fill(0);
    for (let k = 0; k < n; k++) {
      const tree = felled[shown[k]], [wood, leaves] = woods[tree.kind], at = counts[tree.kind]++;
      wood.instanceMatrix.array.set(tree.at, at * 16); leaves.instanceMatrix.array.set(tree.at, at * 16);
      wood.setColorAt(at, white); leaves.setColorAt(at, tree.color);
    }
    for (let kind = 0; kind < woods.length; kind++) for (const mesh of woods[kind]) send(mesh, counts[kind]);
  }
  return {
    plant, fell, draw, show,
    lean() { treesMoved = true; }, foot: tree => tree, rest() {},
    /** 멈춘 나무의 그림자를 맡길 곳. */
    shade(value) { shadows = value; },
    reset() {
      treePool.clear();
      felled.length = 0; treesMoved = true; lostStill = true; draw();
      for (const pair of woods) for (const mesh of pair) send(mesh, 0);
      seenTrees = 0;
    },
    counts: () => treePool.counts(),
  };
}
