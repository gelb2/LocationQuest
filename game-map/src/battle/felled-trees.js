// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 쓰러진 나무 480그루: 넘어지는 자리와 지도에 맡기는 그림자. 화면의 그림은 felled-trees-view.js 가 담는다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { skeletons } from '../world-real/tree-model.js';
import { castManyLayer } from '../shared/unit-layers.js';
import { felledView, upload } from './felled-trees-view.js';
import { scene } from './scene.js';
import { worldBox } from './shadow-patch.js';
import { away, treeRest } from './street-tipping.js';

export function felledTrees(lifetime, tipping) {
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), spin = new THREE.Quaternion(), tip = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3();
  const most = 480, felled = [];
  const treePool = new ReusePool(most, () => ({ tree: true, color: new THREE.Color(), dir: [0, 0], at: new Float32Array(16), kept: false, still: false, near: false, fade: 0, time: undefined }), old => {
    felled.shift();
    if (old.still) lift(old);
    old.still = old.kept = false;
    tipping.drop(old);
  });
  // 나무 키트가 아직 도착하지 않아도 인스턴스 버퍼와 장면 등록은 로딩 때 끝낸다.
  const woodRoom = 96, empty = new THREE.BufferGeometry(), plain = new THREE.MeshBasicMaterial();
  lifetime.defer(() => { empty.dispose(); plain.dispose(); });
  /** 그림자만 드리우는 벌. */
  const makeWoods = () => skeletons.map(() => ['Felled tree trunk shade', 'Felled tree crown shade'].map(name => {
    const mesh = new THREE.InstancedMesh(empty, plain, woodRoom);
    mesh.name = name;
    mesh.count = 0; mesh.visible = false;
    mesh.boundingSphere = new THREE.Sphere(); mesh.frustumCulled = true;
    mesh.castShadow = true;
    mesh.userData.shadowOnly = true;
    mesh.layers.set(castManyLayer);
    lifetime.defer(() => { mesh.removeFromParent(); mesh.dispose(); mesh.geometry = empty; mesh.material = plain; });
    scene.draw(mesh);
    return mesh;
  }));
  // 화면에 드는 나무만 그리는 벌, 넘어지는 동안의 그림자, 멈춰서 지도 그림자의 사본에 한 번만 얹는 그림자.
  const view = felledView(lifetime, { most, room: woodRoom }), swinging = makeWoods(), settled = makeWoods();
  const counts = new Int32Array(settled.length), box = new THREE.Box3(), spot = new THREE.Vector3();
  let shadows, lostStill = false, time = 0;
  // 키 1, 폭 1로 세운 나무 모형을 감싸는 상자(world-real/tree-patches.js 의 칸과 같은 여유다).
  const whole = new THREE.Box3(new THREE.Vector3(-1.2, -.1, -1.2), new THREE.Vector3(1.2, 1.06, 1.2)), gone = new Float64Array(6);
  /** 멈춰 있던 나무를 거둔다. 지도의 그림자에서도 그 자리를 지운다. */
  function lift(tree) { lostStill = true; shadows?.clear(worldBox(gone, whole, tree.at)); }
  /** 조각이 받은 나무 모형을 끼운다. */
  function plant(kit) {
    if (settled[0][0].geometry !== empty) return;
    view.plant(kit);
    for (let kind = 0; kind < settled.length; kind++) for (const [trunk, crown] of [swinging[kind], settled[kind]]) {
      trunk.geometry = kit.models[kind].wood; crown.geometry = kit.models[kind].leaves;
      trunk.material = kit.barks[kind]; crown.material = kit.leaves[kind];
    }
  }
  let treesMoved = false;
  /** 심은 줄 하나를 (x, z) 바깥쪽으로 넘긴다. */
  function fell(row, color, [ox, oz], x, z) {
    const tree = treePool.dequeue();
    tree.x = row.x + ox; tree.y = row.y; tree.z = row.z + oz;
    tree.spread = row.spread; tree.height = row.height; tree.turn = row.turn; tree.kind = row.variant;
    tree.color.copy(color); tree.angle = 0; tree.v = .6; tree.still = false; tree.time = undefined;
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
  function send(mesh, count) {
    mesh.count = count; mesh.visible = count > 0;
    if (!count) return;
    // 밑동에서 나무의 키와 폭만큼을 감싼다.
    const { array } = mesh.instanceMatrix;
    let size = 0;
    box.makeEmpty();
    for (let i = 0; i < count * 16; i += 16) {
      box.expandByPoint(spot.set(array[i + 12], array[i + 13], array[i + 14]));
      size = Math.max(size, Math.hypot(array[i], array[i + 1], array[i + 2]) * 1.2 + Math.hypot(array[i + 4], array[i + 5], array[i + 6]) * 1.06);
    }
    box.getBoundingSphere(mesh.boundingSphere).radius += size;
    upload(mesh.instanceMatrix, count * 16);
  }
  const isStill = tree => tree.still, isSwinging = tree => !tree.still;
  /** 넘어지는 나무의 자리를 셈하고 그림자를 나눠 담는다. 종류마다 최근에 쓰러진 `woodRoom` 그루를 남긴다. */
  function draw() {
    if (!treesMoved || settled[0][0].geometry === empty) return;
    treesMoved = false;
    view.moved();
    counts.fill(0);
    let more = false;
    for (let i = felled.length - 1; i >= 0; i--) {
      const tree = felled[i], kept = counts[tree.kind]++ < woodRoom;
      if (tree.kept && !kept && tree.still) { lift(tree); tree.still = false; }
      tree.kept = kept;
      if (!kept || tree.still) continue;
      turn.setFromAxisAngle(tip.set(tree.dir[1], 0, -tree.dir[0]), tree.angle).multiply(spin.setFromAxisAngle(up, tree.turn));
      matrix.compose(tip.set(tree.x, tree.y, tree.z), turn, scale.set(tree.spread, tree.height, tree.spread)).toArray(tree.at);
      if (shadows && tree.angle >= treeRest) tree.still = more = true;
    }
    if (more || lostStill) {
      fill(settled, isStill);
      if (more) for (const pair of settled) for (const mesh of pair) if (mesh.count) shadows.rest(mesh);
      lostStill = false;
    }
    fill(swinging, isSwinging);
  }
  return {
    plant, fell, draw,
    /** 앞 단계와 임포스터가 바뀌는 시간을 전투의 시각으로 잰다. */
    tick(dt) { time += dt; },
    show(camera) { view.show(felled, camera, time); },
    lean() { treesMoved = true; }, foot: tree => tree, rest() {},
    /** 멈춘 나무의 그림자를 맡길 곳. */
    shade(value) { shadows = value; },
    reset() {
      treePool.clear();
      shadows?.clear();
      felled.length = 0; treesMoved = true; lostStill = true; draw();
      view.reset();
    },
    counts: () => treePool.counts(),
  };
}
