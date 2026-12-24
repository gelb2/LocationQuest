// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 거리에 선 것과 다니는 것. 나무·가로등·전신주·신호등·표지판은 탱크에 닿거나 포탄이 옆에서 터지면 지도의 그 모형 그대로 쓰러진다.
// 세워 둔 차와 달리던 차는 원본의 차량 압사 효과로 납작해지고, 사람은 탱크와 적 차량이 오면 물러난다.
import * as THREE from 'three';
import { readable } from '../gpu-arrays.js';
import { carKinds, coachTones, crushedCoach, unpackCar } from './arrival-cars.js';
import { carMaterial, carModel } from '../world-real/car-model.js';
import { paints } from '../world-real/parked-cars.js';
import { pole, hydrant, cabinet, subwayEntrance, bench, boxKind } from '../world-real/street-fixtures.js';
import { lampPost, lampHead, signalPost, signalLight } from '../world-real/street-objects.js';
import { partsMaterial } from '../world-real/parts.js';
import { skeletons } from '../world-real/tree-model.js';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { hooks } from './hooks.js';
import { liveLimit } from './waves.js';
import { crumple, wayOf, ways } from './flat-car.js';
import { litAs } from './merge.js';
import { batches, scene } from './scene.js';
import { castManyLayer, unitLayer } from './host.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { spawnImpactExplosion, spawnSprite } from '../../../game-mode/src/effects/spawn.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { spawnWreckDebris } from '../../../game-mode/src/enemies/combat.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';

const standing = new Set(['Utility poles', 'Street posts', 'Street lamps', 'Signal light', 'Street boxes']), thin = new Set(['Guard fences', 'Street signs', 'Street walls']);
const treeRest = 1.46, zero = [0, 0], noOp = () => {};
// 전투보다 먼저 연 조각은 이미 정점 배열을 해제했을 수 있다. 원형의 식별 정보만 쓴다.
const fixtureKey = (name, geometry, material) => [name, boxKind(geometry) ?? geometry.attributes.position.count, material.emissive.getHex()].join();

/** 지도와 같은 종류·치수·재질로 파괴 가능한 거리 시설을 한 번만 만든다. */
function stockFixtures(stock) {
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

export function wireStreets(renderer, world, cars, lifetime) {
  const models = new Map(), fallen = new Map(), tipping = [], laid = new Set(), slots = new Map();
  const roots = [], materials = new Set(), geometries = new Set(), down = new Map();
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), spin = new THREE.Quaternion(), tip = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), white = new THREE.Color('#fff');
  const impact = new THREE.Vector3(), velocity = new THREE.Vector3(), paint = [0, 0, 0];
  const buffers = new ReusePool(2, () => ({ matrix: new Float32Array(16), color: new Float32Array(3), tint: new THREE.Color(), receive: null }));
  function take(source, method, test, bounds, receive = noOp) {
    if (!source) return;
    const buffer = buffers.dequeue();
    buffer.receive = receive;
    try { source[method](test, bounds, buffer); }
    finally { buffer.receive = null; buffers.release(buffer); }
  }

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
    laid.clear(); fallen.clear(); down.clear(); tipping.length = 0;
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
  const fixtures = new WeakMap();
  let coachDusk;
  const keep = mesh => {
    if (mesh.isInstancedMesh && standing.has(mesh.name) && !(mesh.userData.range?.[0] >= 100)) {
      const key = fixtureKey(mesh.name, mesh.geometry, mesh.material);
      fixtures.set(mesh, key);
      const model = models.get(key);
      if (model) {
        if (!model.source) litAs(model.material, () => model.source);
        model.source = mesh.material;
      }
    }
    if (mesh.name === 'Coach') coachDusk = mesh.material.userData.dusk;
    if (mesh.geometry?.attributes.position && thin.has(mesh.name)) mesh.geometry.userData.kept = true;
  };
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
  const remember = (tile, what) => { if (!fallen.has(tile.id)) fallen.set(tile.id, []); fallen.get(tile.id).push(what); };

  // 나무 하나는 줄기와 잎 두 인스턴스다. 지도의 나무 재질이 거리에 따라 옅어지는 것까지 그대로 쓴다.
  const felled = [];
  const treePool = new ReusePool(480, () => ({ tree: true, color: new THREE.Color(), dir: [0, 0], at: new Float32Array(16), kept: false, still: false }), old => {
    felled.shift();
    if (old.still) lostStill = true;
    old.still = old.kept = false;
    const index = tipping.indexOf(old);
    if (index >= 0) tipping.splice(index, 1);
  });
  function ungroup(group) {
    for (const slot of group.meshes) slot.group = null;
    group.meshes.length = 0;
  }
  const falling = new ReusePool(32 * 11, () => ({ tree: false, meshes: [], dir: [0, 0] }), old => {
    const index = tipping.indexOf(old);
    if (index >= 0) tipping.splice(index, 1);
    if (down.get(old.key) === old) down.delete(old.key);
    ungroup(old);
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
  function plantPool(kit) {
    if (woods[0][0].geometry !== empty) return;
    for (let kind = 0; kind < woods.length; kind++) {
      const [wood, leaves] = woods[kind];
      wood.material = kit.barks[kind]; leaves.material = kit.leaves[kind];
      for (const pair of [woods[kind], swinging[kind], settled[kind]]) { pair[0].geometry = kit.models[kind].wood; pair[1].geometry = kit.models[kind].leaves; }
    }
  }
  let treesMoved = false;
  function away(dir, x, z) {
    const d = Math.hypot(x, z);
    dir[0] = d > .1 ? x / d : 1;
    dir[1] = d > .1 ? z / d : 0;
  }
  function layTree(row, color, [ox, oz], x, z) {
    const tree = treePool.dequeue();
    tree.x = row.x + ox; tree.y = row.y; tree.z = row.z + oz;
    tree.spread = row.spread; tree.height = row.height; tree.turn = row.turn; tree.kind = row.variant;
    tree.color.copy(color); tree.angle = 0; tree.v = .6; tree.still = false;
    away(tree.dir, tree.x - x, tree.z - z);
    felled.push(tree); tipping.push(tree);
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
  function drawTrees() {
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
  function showTrees(camera) {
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

  /** 원본의 차량 압사 효과: 찌그러지는 소리, 터지는 불꽃과 연기, 튀는 쇳조각. 차체는 눌려 남는다. */
  function crush(kind, at, offset, color, { mine = true, large = false } = {}) {
    const [ox, oz] = offset;
    const mesh = lay('flat ' + kind + ' ' + wayOf(tankRoot.rotation.y, at, large), at, offset, color).mesh;
    const x = at[12] + ox, y = at[13], z = at[14] + oz;
    audio.playVehicleCrush(large);
    spawnImpactExplosion(impact.set(x, y + .9, z), large ? .49 : .42);
    spawnWreckDebris(impact.set(x, y, z), large);
    field.add(large ? '고속버스' : '차');
    if (!mine) return mesh;
    const side = Math.sign(Math.cos(tankRoot.rotation.y) * (x - tankRoot.position.x) - Math.sin(tankRoot.rotation.y) * (z - tankRoot.position.z)) || 1;
    late.steeringPolicy.pitchVel -= .12;
    late.steeringPolicy.rollVel += side * .08;
    late.camShake = Math.min(.45, late.camShake + (large ? .18 : .1));
    return mesh;
  }

  /** (x, z) 둘레 `reach` 안의 나무·가로등·전신주·신호등·표지판을 바깥쪽으로 쓰러뜨린다. */
  function knock(x, z, reach, cars = false, wanted = (a, b) => Math.hypot(a - x, b - z) < reach, mine = true) {
    for (const tile of field.tiles.values()) {
      if (!tile.details || Math.abs(tile.offset[0] - x) >= world.frame.half + reach || Math.abs(tile.offset[1] - z) >= world.frame.half + reach) continue;
      const { offset: [ox, oz] } = tile, hit = (a, b) => wanted(a + ox, b + oz);
      take(tile.planting, 'fell', hit, [x - ox, z - oz, reach + 1], (row, color) => {
        layTree(row, color, tile.offset, x, z);
        remember(tile, { x: row.x, z: row.z, tree: true });
        field.add('나무');
      });
      down.clear();
      const touches = (a, b, mesh, matrices, i) => (standing.has(mesh.name) || cars && mesh.name === 'Car paint')
        ? hit(a, b) : cars && mesh.name === 'Coach' && [-4.4, -1.5, 1.5, 4.4].some(t => hit(a + matrices[i + 8] * t, b + matrices[i + 10] * t));
      take(tile.details, 'take', touches, [x - ox, z - oz, reach + 6], (mesh, at, color) => {
        remember(tile, { x: at[12], z: at[14] });
        if (mesh.userData.range?.[0] >= 100) return;
        if (mesh.name === 'Car paint' || mesh.name === 'Coach') {
          const large = mesh.name === 'Coach';
          crush(large ? 'coach ' + mesh.userData.look : mesh.userData.look, at, tile.offset, large ? undefined : color, { large, mine });
          return;
        }
        const key = at[12].toFixed(1) + ',' + at[14].toFixed(1);
        let group = down.get(key);
        if (!group) {
          group = falling.dequeue();
          group.key = key; group.angle = 0; group.v = .5;
          away(group.dir, at[12] + ox - x, at[14] + oz - z);
          down.set(key, group);
          field.add(mesh.name === 'Utility poles' ? '전신주' : mesh.name === 'Street boxes' ? '거리 시설' : mesh.name === 'Street lamps' || mesh.geometry.attributes.position.count < 100 ? '가로등' : '신호등');
        }
        const slot = lay(fixtures.get(mesh) ?? fixtureKey(mesh.name, mesh.geometry, mesh.material), at, tile.offset);
        slot.group = group;
        slot.from.copy(slot.mesh.quaternion);
        group.meshes.push(slot);
      });
      if (cars) for (const [cx, cy, cz, facing, color, kind] of tile.pilotis?.take(hit) ?? []) {
        remember(tile, { x: cx, z: cz });
        crush(kind, matrix.compose(tip.set(cx, cy, cz), turn.setFromAxisAngle(up, facing), scale.set(1, 1, 1)).elements, tile.offset, paints[color].toArray(paint), { mine });
      }
      for (const each of down.values()) tipping.push(each);
      down.clear();
      cutWires(tile, hit);
      flatten(tile, x - ox, z - oz, reach, hit);
    }
  }
  /** 전신주가 쓰러지면 그 전신주에 걸린 전선을 걷는다. */
  function cutWires(tile, hit, group = tile.group) {
    group.traverse(({ geometry }) => {
      for (const run of geometry?.userData.runs ?? []) {
        if (run.cut || !run.ends.some(([a, b]) => hit(a, b))) continue;
        run.cut = true;
        const at = geometry.attributes.position;
        if (!at.array) continue;
        at.array.fill(0, run.start * 3, (run.start + run.count) * 3);
        at.addUpdateRange(run.start * 3, run.count * 3);
        at.needsUpdate = true;
      }
    });
  }
  /** 가드레일·중앙분리대·표지판의 삼각형 가운데 궤도에 닿은 것을 땅에 눌러 붙인다. */
  const grids = new WeakMap(), seen = new Set(), cell = 4;
  function flatten(tile, x, z, reach, hit, group = tile.group) {
    seen.clear();
    group.traverse(mesh => {
      const { geometry } = mesh, at = geometry?.attributes.position;
      if (!thin.has(mesh.name) || !readable(at) || seen.has(at) || !geometry.userData.kept) return;
      seen.add(at);
      let grid = grids.get(at);
      if (!grid) {
        grids.set(at, grid = new Map());
        for (let i = 0; i < at.count; i += 3) { const key = Math.floor(at.array[i * 3] / cell) * 4096 + Math.floor(at.array[i * 3 + 2] / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(i); }
      }
      const n = Math.ceil(reach / cell);
      for (let u = -n; u <= n; u++) for (let v = -n; v <= n; v++) {
        const key = (Math.floor(x / cell) + u) * 4096 + Math.floor(z / cell) + v, list = grid.get(key);
        if (!list?.length) continue;
        let left = 0;
        for (const i of list) {
          const px = at.array[i * 3], pz = at.array[i * 3 + 2];
          if (!hit(px, pz)) { list[left++] = i; continue; }
          for (let k = 0; k < 3; k++) { const a = (i + k) * 3, floor = tile.roadAt(at.array[a], at.array[a + 2]); at.array[a + 1] = floor + .03 + Math.min(.12, Math.max(0, at.array[a + 1] - floor) * .08); }
          at.addUpdateRange(i * 3, 9);
        }
        if (left !== list.length) { list.length = left; at.needsUpdate = true; }
      }
    });
    seen.clear();
  }

  const tracks = [[2.55, 4.15, 1.5, 4.1], [-2.55, 4.15, 1.5, 4.1], [5.05, -1.65, 1.6, 5.2], [-5.05, -1.65, 1.6, 5.2]];
  /** 탱크의 발밑(궤도 네 개와 차체 폭)에 드는지. */
  const under = (x, z, more = .3) => {
    const { x: tx, z: tz } = tankRoot.position, sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y), dx = x - tx, dz = z - tz, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    return Math.abs(lx) < (lz > 2.8 ? 3.6 : 6.2) + more && lz > -6.9 - more && lz < 8.3 + more;
  };
  // 플레이어와 현재 활동 중인 적의 회피 반경만 보행자에게 넘긴다.
  const heavies = [];
  const obstacles = new ReusePool(5 + liveLimit, () => ({ x: 0, z: 0, r: 0 }), () => heavies.shift());
  // 호위전차의 발밑(폭 4.8m, 길이 8m).
  let treading;
  const underSquad = (a, b) => {
    const { x, z } = treading.root.position, yaw = treading.root.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), dx = a - x, dz = b - z;
    return Math.abs(dx * cos - dz * sin) < 2.4 && Math.abs(dx * sin + dz * cos) < 4.1;
  };
  function treadSquad() {
    const { units } = field.squad;
    for (let i = 0; i < units.length; i++) if (units[i].live) avoidAt(units[i].root.position.x, units[i].root.position.z, 3.4);
    // 한 걸음에 많아야 한 대씩, 한 대는 여덟 걸음에 한 번 본다.
    const unit = field.tick % 2 ? undefined : units[field.tick / 2 % 4];
    if (!unit?.live || Math.abs(unit.speed) < .3) return;
    treading = unit;
    knock(unit.root.position.x, unit.root.position.z, 5, true, underSquad, false);
  }
  function avoidAt(x, z, r) {
    const row = obstacles.dequeue();
    row.x = x; row.z = z; row.r = r;
    heavies.push(row);
  }
  const burnt = [.028, .026, .025], lean = new THREE.Euler();
  /** 달리던 차를 눌러 남기거나(`mine` 은 우리 탱크가 밟은 것), 터진 차체로 남긴다(`burnt`). */
  const flattenCar = (car, { mine, burnt: blown, hit } = {}) => {
    const at = matrix.compose(tip.set(car.x, car.y, car.z), turn.setFromEuler(lean.set(0, car.yaw, car.pitch, 'YZX')), scale.set(1, 1, 1)).elements;
    if (!blown) return crush(car.kind, at, zero, paints[car.color].toArray(paint), { mine });
    const { mesh } = lay('moving ' + car.kind, at, zero, burnt);
    mesh.scale.y *= .8;
    mesh.rotateX((Math.random() - .5) * .2); mesh.rotateZ((Math.random() - .5) * .12);
    spawnImpactExplosion(impact.set(car.x, car.y + .9, car.z), 1);
    field.wreckDust(car, true);
    spawnWreckDebris(car, false);
    if (hit) { late.hullRock = Math.min(.06, late.hullRock + .012); late.camShake = Math.min(.45, late.camShake + .08); audio.playArmorRicochet(true); field.add('달려든 차'); } else field.add('터진 차');
    return mesh;
  };
  /** 터진 차체를 탱크가 밟았다. */
  const pressWreck = (mesh, car) => {
    // 오래된 운전 기록이 같은 칸을 쓰는 새 차체를 반납하지 못하게 한다.
    const slot = slots.get(mesh);
    if (!laid.has(slot) || slot.model !== models.get('moving ' + car.kind)
      || mesh.position.x !== car.x || mesh.position.z !== car.z) return;
    discard(slot);
    slot.model.pool.release(slot);
    const at = matrix.compose(tip.set(car.x, car.y, car.z), turn.setFromEuler(lean.set(0, car.yaw, car.pitch, 'YZX')), scale.set(1, 1, 1)).elements;
    lay('flat ' + car.kind + ' ' + wayOf(tankRoot.rotation.y, at), at, zero, burnt);
    audio.playVehicleCrush(false);
  };
  /** 비켜설 자리와 방향을 `out`에 적고 참을 돌려준다. 끊긴 다리나 건물 안이면 자리를 1e6m로 적어 그리지 않게 한다. */
  const avoid = (tile, x, z, out) => {
    const ox = tile.offset[0], oz = tile.offset[1], here = field.cellOf(x + ox, z + oz);
    for (let i = 0; i < here.length; i++) if (here[i].isDeck && here[i].state !== 'intact' && field.gap(here[i], x + ox, z + oz) < 1) { out[0] = 1e6; out[1] = 0; out[2] = 0; return true; }
    let moved = false;
    for (let i = 0; i < heavies.length; i++) {
      const h = heavies[i], dx = x + ox - h.x, dz = z + oz - h.z, d = Math.sqrt(dx * dx + dz * dz), keep = h.r + 5, far = keep * 2.2;
      if (d >= far) continue;
      // 가까울수록 크게 물러나 언제나 궤도 밖에 선다. 물러난 사람은 탱크를 등진다.
      const to = keep + d * (far - keep) / far, ux = d > .1 ? dx / d : 1, uz = d > .1 ? dz / d : 0;
      x = h.x + ux * to - ox; z = h.z + uz * to - oz;
      out[0] = x; out[1] = z; out[2] = -Math.atan2(uz, ux);
      moved = true;
    }
    if (!moved) return false;
    const there = field.cellOf(x + ox, z + oz);
    for (let i = 0; i < there.length; i++) if (!there[i].isDeck && field.gap(there[i], x + ox, z + oz) < .3) { out[0] = 1e6; out[1] = 0; out[2] = 0; break; }
    return true;
  };
  const planted = tile => {
    plantPool(tile.planting.kit);
    const gone = (fallen.get(tile.id) ?? []).filter(each => each.tree);
    if (gone.length) take(tile.planting, 'fell', (x, z) => gone.some(each => Math.abs(each.x - x) < .05 && Math.abs(each.z - z) < .05));
  };
  stockFixtures(stock);
  // 사람 탄 차 한 벌. 달리던 차는 바퀴까지 있는 모형이다.
  for (const kind of carKinds) stock('moving ' + kind, carModel(kind), carMaterial('Crushed cars'), 16, true);
  const coachMaterial = partsMaterial('Crushed coach', world.mats.detail, [1.8, 2.44, -1.28]);
  materials.add(coachMaterial);
  {
    const worn = Object.assign(carMaterial('Crushed paint'), { roughness: .74, metalness: .18 });
    materials.add(worn);
    for (const [n, kind] of carKinds.entries()) ways.forEach((way, i) => {
      const shape = cars?.[n]?.[i];
      const geometry = shape ? unpackCar(shape) : crumple(models.get('moving ' + kind).geometry, way, { seed: n * 5 + i + 1 });
      stock('flat ' + kind + ' ' + i, geometry, worn, 24, true);
    });
    for (const [n, tone] of coachTones.entries()) {
      const shapes = cars?.[carKinds.length + n]?.map(unpackCar) ?? crushedCoach(tone);
      shapes.forEach((shape, i) => stock('flat coach ' + tone + ' ' + i, shape, coachMaterial, 2, false));
    }
  }
  /** 쓰러지는 나무와 기둥을 `dt` 초만큼 눕힌다. 다 누운 것은 멈춘 묶음으로 옮긴다. */
  function tilt(dt, dusty = true) {
    for (let i = tipping.length - 1; i >= 0; i--) {
      const it = tipping[i], rest = it.tree ? treeRest : 1.5;
      it.v += 5.5 * Math.sin(Math.max(.15, it.angle)) * dt;
      it.angle = Math.min(rest, it.angle + it.v * dt);
      if (it.tree) treesMoved = true;
      else {
        turn.setFromAxisAngle(tip.set(it.dir[1], 0, -it.dir[0]), it.angle);
        for (const { mesh, from } of it.meshes) mesh.quaternion.copy(turn).multiply(from);
      }
      if (it.angle < rest) continue;
      const bx = (it.tree ? it.x : it.meshes[0]?.mesh.position.x) + it.dir[0] * 4, bz = (it.tree ? it.z : it.meshes[0]?.mesh.position.z) + it.dir[1] * 4;
      if (dusty && Number.isFinite(bx)) for (let p = 0; p < 4; p++) spawnSprite({ pos: impact.set(bx + (Math.random() - .5) * 3, field.land(bx, bz) + .4, bz + (Math.random() - .5) * 3), vel: velocity.set((Math.random() - .5) * 3, 1 + Math.random(), (Math.random() - .5) * 3), color: it.tree ? 0x5f5a44 : 0x7c7770, size0: 1, size1: 3.6, life: 1.1, drag: .92, grav: .3, opacity: .4, useCloud: true });
      if (!it.tree) { ungroup(it); falling.release(it); }
      tipping.splice(i, 1);
    }
  }
  const again = new Set();
  function reset() {
    for (const group of falling.items) ungroup(group);
    for (const slot of laid) { slot.mesh.visible = false; slot.shelf = undefined; }
    for (const model of models.values()) model.pool.clear();
    treePool.clear(); falling.clear(); down.clear(); laid.clear(); seen.clear();
    obstacles.clear(); heavies.length = 0;
    fallen.clear(); tipping.length = felled.length = 0; treesMoved = true; lostStill = true; drawTrees();
    for (const pair of woods) for (const mesh of pair) send(mesh, 0);
    seenTrees = 0;
  }
  lifetime.defer(reset);
  const api = {
    under, flattenCar, pressWreck,
    streetPoolCounts() {
      const result = { trees: treePool.counts(), falling: falling.counts(), buffers: buffers.counts(), obstacles: obstacles.counts() };
      for (const [key, model] of models) result[key] = model.pool.counts();
      return result;
    },
    closeStreets(tile) {
      for (const slot of laid) {
        const { mesh } = slot;
        if (mesh.visible && world.frame.at(mesh.position.x, mesh.position.z) === tile.id) {
          slot.shelf = tile.id;
          mesh.visible = false;
        }
      }
    },
    openStreets(tile) {
      for (const slot of laid) if (slot.shelf === tile.id) { slot.shelf = undefined; slot.mesh.visible = true; }
    },
    knock, showTrees,
    /** 멈춘 나무의 그림자를 맡길 곳. */
    shadeTrees(value) { shadows = value; },
    /** 끊긴 다리 칸 위에 선 것을 지운다. */
    clearStreet(inside) {
      for (const tile of field.tiles.values()) {
        const [ox, oz] = tile.offset, hit = (a, b) => inside(a + ox, b + oz);
        take(tile.planting, 'fell', hit, undefined, row => remember(tile, { x: row.x, z: row.z, tree: true }));
        take(tile.details, 'take', hit, undefined, (_, at) => remember(tile, { x: at[12], z: at[14] }));
        cutWires(tile, hit);
      }
    },
    /** 조각에 새로 들어온 것 가운데 이미 쓰러뜨린 자리의 것을 뺀다. */
    joinStreets(tile, group) {
      if (group.userData.pilotis) tile.pilotis = group.userData.pilotis;
      const gone = fallen.get(tile.id);
      if (!gone?.length) return;
      const hit = (x, z) => gone.some(each => Math.abs(each.x - x) < .05 && Math.abs(each.z - z) < .05);
      take(tile.details, 'take', hit);
      tile.pilotis?.take(hit);
      cutWires(tile, (x, z) => gone.some(each => Math.hypot(each.x - x, each.z - z) < .4), group);
    },
    updateStreets(dt) {
      const { x, z } = tankRoot.position;
      if (coachDusk) coachMaterial.userData.dusk.value = coachDusk.value;
      obstacles.clear(); heavies.length = 0;
      avoidAt(x, z, 7);
      for (const e of enemies) if (e.alive && e.root.visible !== false && e.kind !== 'air') avoidAt(e.root.position.x, e.root.position.z, 3.4);
      if (field.squad) treadSquad();
      const speed = Math.abs(late.steeringPolicy.vL) + Math.abs(late.steeringPolicy.vR);
      if (speed > .3 && field.tick % 3 === 0) knock(x, z, 10, true, (a, b) => under(a, b));
      tilt(dt);
      drawTrees();
    },
    /** 탐색으로 나갈 때 부른다. 쓰러지던 것은 마저 눕고, 사람은 보이지 않는 전차를 피하지 않는다. */
    leaveStreets() {
      tilt(60, false);
      drawTrees();
      obstacles.clear(); heavies.length = 0;
    },
    restoreStreets() {
      again.clear();
      for (const id of fallen.keys()) again.add(id);
      reset();
      return again;
    },
  };
  const links = { keep, avoid, planted };
  const previous = { keep: hooks.keep, avoid: hooks.avoid, planted: hooks.planted };
  Object.assign(field, api);
  Object.assign(hooks, links);
  lifetime.defer(() => {
    // 타일 종료 콜백은 파괴 모형을 회수한 뒤 호출될 수 있다.
    for (const key of Object.keys(links)) if (hooks[key] === links[key]) hooks[key] = previous[key];
    for (const key of Object.keys(api)) if (field[key] === api[key]) {
      if (key === 'closeStreets') field[key] = noOp;
      else delete field[key];
    }
  });
  return { tracks };
}

/** 궤도와 바퀴가 닿는 곳의 접촉 그림자. 지도의 달리는 차가 쓰는 것과 같은 방식이다: 가장자리가 부드러운 어두운 판을 땅에 붙인다(traffic.js). */
export function contactShades() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 64, 64);
  for (let edge = 0; edge < 20; edge++) { ctx.fillStyle = `rgba(255,255,255,${edge / 110})`; ctx.beginPath(); ctx.roundRect(edge, edge, 64 - edge * 2, 64 - edge * 2, 20 - edge); ctx.fill(); }
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#0b0e11', alphaMap: new THREE.CanvasTexture(canvas), transparent: true, opacity: .8, depthWrite: false, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), 64);
  mesh.name = 'Battle contact'; mesh.frustumCulled = false; mesh.layers.set(unitLayer); mesh.count = 0;
  const place = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4();
  /** (cx, cz) 에 방향 yaw 로 폭 w, 길이 l 의 판을 땅의 기울기에 맞춰 놓는다. */
  function put(cx, cz, yaw, w, l, near) {
    if (mesh.count >= 64) return;
    const sin = Math.sin(yaw), cos = Math.cos(yaw), h = (a, b) => field.height(cx + b * sin + a * cos, cz + b * cos - a * sin, near + 1);
    const front = h(0, l * .4), back = h(0, -l * .4), left = h(w * .4, 0), right = h(-w * .4, 0);
    z.set(sin * l * .8, front - back, cos * l * .8).normalize(); x.set(cos * w * .8, left - right, -sin * w * .8).normalize(); y.crossVectors(z, x).normalize(); x.crossVectors(y, z);
    q.setFromRotationMatrix(basis.makeBasis(x, y, z));
    place.compose(p.set(cx, (front + back) / 2 + .05, cz), q, s.set(w, 1, l));
    mesh.setMatrixAt(mesh.count++, place);
  }
  return {
    mesh,
    update(tracks) {
      mesh.count = 0;
      const { x: tx, y: ty, z: tz } = tankRoot.position, yaw = tankRoot.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
      if (!(tankRoot.userData.fall > 0)) for (const [lx, lz, half, long] of tracks) put(tx + lx * cos + lz * sin, tz - lx * sin + lz * cos, yaw, half * 2 + 1.1, long * 2 + 1.2, ty);
      put(tx + .4 * sin, tz + .4 * cos, yaw, 9.4, 15, ty);
      for (const e of enemies) if (e.kind !== 'air' && e.root.parent && e.root.visible !== false && mesh.count < 63 && !e.fall) { const r = e.root.position; put(r.x, r.z, e.root.rotation.y, 4.2, 8.4, r.y); }
      field.escort?.shades(put);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
