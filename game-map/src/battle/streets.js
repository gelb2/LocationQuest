// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 거리에 선 것과 다니는 것. 나무·가로등·전신주·신호등·표지판은 탱크에 닿거나 포탄이 옆에서 터지면 지도의 그 모형 그대로 쓰러진다.
// 세워 둔 차와 달리던 차는 원본의 차량 압사 효과로 납작해지고, 사람은 탱크와 적 차량이 오면 물러난다.
import * as THREE from 'three';
import { carKinds, unpackCar } from './arrival-cars.js';
import { carMaterial, carModel } from '../world-real/car-model.js';
import { paints } from '../world-real/parked-cars.js';
import { hooks } from './hooks.js';
import { crumple, wayOf, ways } from './flat-car.js';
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
const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), tip = new THREE.Vector3();

export function wireStreets(renderer, world, cars, lifetime) {
  const models = new Map(), fallen = new Map(), tipping = [];
  const redraw = () => field.shade();
  // 조각이 닫히면 그 조각이 만든 모형도 사라진다. 쓰러진 것은 같은 이름의 모형 한 벌을 따로 들고 그린다.
  hooks.keep = mesh => {
    if (!mesh.geometry?.attributes.position) return;
    if (thin.has(mesh.name)) mesh.geometry.userData.kept = true;
    if (!mesh.isInstancedMesh) return;
    const key = modelKey(mesh);
    if (!models.has(key)) { const geometry = mesh.geometry.clone(); geometry.userData = { pooled: true }; if (mesh.name === 'Coach') { const worn = Object.assign(mesh.material.clone(), { onBeforeCompile: mesh.material.onBeforeCompile, name: 'Crushed coach' }); ways.forEach((way, i) => stockFlat('coach ' + mesh.userData.look, i, crumple(geometry, way, { edge: .55, wheel: .5, seed: 31 + i, turned: true }), worn, 2, false)); } models.set(key, { geometry, material: mesh.material.clone() }); Object.assign(models.get(key).material, { onBeforeCompile: mesh.material.onBeforeCompile, name: mesh.material.name }); batches.reserve(geometry, models.get(key).material, 32, true, Boolean(mesh.instanceColor)); }
  };
  // 승합차와 트럭은 버텍스 수가 같다. 종류(look)까지 봐야 갈린다.
  /** 밟힌 모양 한 벌을 묶음에 올려 둔다. 밟는 순간에는 고르기만 한다. */
  function stockFlat(kind, i, geometry, material, size, tint = true) { models.set('flat ' + kind + ' ' + i, { geometry, material }); batches.reserve(geometry, material, size, true, tint); }
  const modelKey = mesh => [mesh.name, mesh.geometry.attributes.position.count, mesh.material.color?.getHex(), mesh.material.emissive?.getHex(), mesh.userData.look].join();

  /** 쓰러지거나 눌린 것 하나. `matrix` 는 조각 좌표의 자리다. */
  function lay(key, matrix, [ox, oz], color, shape) {
    const model = models.get(key);
    if (!model) return undefined;
    const mesh = new THREE.Mesh(model.geometry, model.material);
    new THREE.Matrix4().fromArray(matrix).decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.position.x += ox; mesh.position.z += oz;
    shape?.(mesh); // 묶음에 들어간 뒤에는 자리를 다시 읽지 않으므로 먼저 모양을 잡는다.
    mesh.castShadow = true;
    mesh.userData.still = true;
    if (color) mesh.userData.color = color;
    scene.add(mesh);
    laid.add(mesh);
    return mesh;
  }
  // 누운 것은 그 조각이 열려 있는 동안만 그린다. 닫히면 묶음에서 빼 두었다가 다시 열리면 넣는다.
  const laid = new Set(), shelf = new Map();
  const remember = (tile, what) => { if (!fallen.has(tile.id)) fallen.set(tile.id, []); fallen.get(tile.id).push(what); };
  const near = reach => [...field.tiles.values()].filter(tile => tile.details && Math.abs(tile.offset[0] - reach.x) < world.frame.half + reach.r && Math.abs(tile.offset[1] - reach.z) < world.frame.half + reach.r);

  // 나무 하나는 줄기와 잎 두 인스턴스다. 지도의 나무 재질이 거리에 따라 옅어지는 것까지 그대로 쓴다.
  const felled = [];
  let woods;
  function plantPool(kit) {
    if (woods) return;
    woods = kit.models.map(({ wood, leaves }, kind) => [[wood, kit.barks[kind]], [leaves, kit.leaves[kind]]].map(([geometry, material]) => {
      const mesh = new THREE.InstancedMesh(geometry, material, 96);
      mesh.setColorAt(0, new THREE.Color('#fff'));
      mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
      mesh.layers.set(unitLayer); mesh.layers.enable(castManyLayer);
      scene.draw(mesh);
      // 나무의 도형과 재질은 지도 소유다. 전투가 만든 인스턴스 버퍼만 닫는다.
      lifetime.defer(() => { mesh.removeFromParent(); mesh.dispose(); });
      return mesh;
    }));
  }
  let treesMoved = false;
  function layTree(row, [ox, oz], angle, dir, v) {
    const tree = { x: row.x + ox, y: row.y, z: row.z + oz, spread: row.spread, height: row.height, turn: row.turn, kind: row.variant, color: row.color, angle, dir, v };
    felled.push(tree);
    if (felled.length > 480) felled.shift();
    treesMoved = true;
    return tree;
  }
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), white = new THREE.Color('#fff');
  function drawTrees() {
    if (!treesMoved || !woods) return;
    treesMoved = false;
    const counts = woods.map(() => 0);
    for (let i = felled.length - 1; i >= 0; i--) {
      const tree = felled[i], [wood, leaves] = woods[tree.kind], at = counts[tree.kind];
      if (at >= wood.instanceMatrix.count) continue;
      counts[tree.kind]++;
      turn.setFromAxisAngle(tip.set(tree.dir[1], 0, -tree.dir[0]), tree.angle).multiply(new THREE.Quaternion().setFromAxisAngle(up, tree.turn));
      matrix.compose(tip.set(tree.x, tree.y, tree.z), turn, scale.set(tree.spread, tree.height, tree.spread));
      wood.setMatrixAt(at, matrix); leaves.setMatrixAt(at, matrix);
      wood.setColorAt(at, white); leaves.setColorAt(at, tree.color);
    }
    woods.forEach((pair, kind) => pair.forEach(mesh => { mesh.count = counts[kind]; mesh.visible = counts[kind] > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }));
  }

  /** 원본의 차량 압사 효과: 찌그러지는 소리, 터지는 불꽃과 연기, 튀는 쇳조각. 차체는 눌려 남는다. */
  function crush(kind, at, [ox, oz], color, { mine = true, large = false } = {}) {
    const mesh = lay('flat ' + kind + ' ' + wayOf(tankRoot.rotation.y, at, large), at, [ox, oz], color);
    const x = at[12] + ox, y = at[13], z = at[14] + oz;
    audio.playVehicleCrush(large);
    spawnImpactExplosion(new THREE.Vector3(x, y + .9, z), large ? .49 : .42);
    spawnWreckDebris({ x, y, z }, large);
    field.add(large ? '고속버스' : '차');
    if (!mine) return mesh;
    const side = Math.sign(Math.cos(tankRoot.rotation.y) * (x - tankRoot.position.x) - Math.sin(tankRoot.rotation.y) * (z - tankRoot.position.z)) || 1;
    late.steeringPolicy.pitchVel -= .12;
    late.steeringPolicy.rollVel += side * .08;
    late.camShake = Math.min(.45, late.camShake + (large ? .18 : .1));
    return mesh;
  }

  /** (x, z) 둘레 `reach` 안의 나무·가로등·전신주·신호등·표지판을 바깥쪽으로 쓰러뜨린다. */
  function knock(x, z, reach, cars = false, wanted = (a, b) => Math.hypot(a - x, b - z) < reach) {
    for (const tile of near({ x, z, r: reach })) {
      const { offset: [ox, oz] } = tile, hit = (a, b) => wanted(a + ox, b + oz), away = (a, b) => { const dx = a - x, dz = b - z, d = Math.hypot(dx, dz); return d > .1 ? [dx / d, dz / d] : [1, 0]; };
      for (const row of tile.planting?.fell(hit, [x - ox, z - oz, reach + 1]) ?? []) {
        const tree = layTree(row, tile.offset, 0, away(row.x + ox, row.z + oz), .6);
        tipping.push({ tree }); remember(tile, { x: row.x, z: row.z, tree: true });
        field.add('나무');
      }
      const down = new Map();
      for (const { mesh, matrix: at, color } of tile.details.take((a, b, mesh, matrices, i) => (standing.has(mesh.name) || cars && mesh.name === 'Car paint') ? hit(a, b) : cars && mesh.name === 'Coach' && [-4.4, -1.5, 1.5, 4.4].some(t => hit(a + matrices[i + 8] * t, b + matrices[i + 10] * t)), [x - ox, z - oz, reach + 6])) {
        remember(tile, { x: at[12], z: at[14] });
        // 가까이서만 보이는 모형과 멀리서만 보이는 모형이 한 자리에 있다. 가까운 것만 쓰러뜨린다.
        if (mesh.userData.range?.[0] > 0 && mesh.userData.range[0] >= 100) continue;
        if (mesh.name === 'Car paint' || mesh.name === 'Coach') { crush(mesh.name === 'Coach' ? 'coach ' + mesh.userData.look : mesh.userData.look, at, tile.offset, mesh.name === 'Coach' ? undefined : color, { large: mesh.name === 'Coach' }); continue; }
        const key = at[12].toFixed(1) + ',' + at[14].toFixed(1);
        if (!down.has(key)) { down.set(key, { meshes: [], angle: 0, v: .5, dir: away(at[12] + ox, at[14] + oz) }); field.add(mesh.name === 'Utility poles' ? '전신주' : mesh.name === 'Street boxes' ? '거리 시설' : mesh.name === 'Street lamps' || mesh.geometry.attributes.position.count < 100 ? '가로등' : '신호등'); }
        const laid = lay(modelKey(mesh), at, tile.offset, color);
        if (laid) { laid.userData.still = false; down.get(key).meshes.push({ mesh: laid, from: laid.quaternion.clone() }); }
      }
      if (cars) for (const [cx, cy, cz, facing, color, kind] of tile.pilotis?.take(hit) ?? []) {
        remember(tile, { x: cx, z: cz });
        crush(kind, matrix.compose(tip.set(cx, cy, cz), turn.setFromAxisAngle(up, facing), scale.set(1, 1, 1)).toArray(), tile.offset, paints[color].toArray());
      }
      for (const each of down.values()) tipping.push(each);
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
  const grids = new WeakMap(), cell = 4;
  function flatten(tile, x, z, reach, hit, group = tile.group) {
    const seen = new Set();
    group.traverse(mesh => {
      const { geometry } = mesh, at = geometry?.attributes.position;
      if (!thin.has(mesh.name) || !at?.array || seen.has(at) || !geometry.userData.kept) return;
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
        const left = list.filter(i => {
          const px = at.array[i * 3], pz = at.array[i * 3 + 2];
          if (!hit(px, pz)) return true;
          for (let k = 0; k < 3; k++) { const a = (i + k) * 3, floor = tile.roadAt(at.array[a], at.array[a + 2]); at.array[a + 1] = floor + .03 + Math.min(.12, Math.max(0, at.array[a + 1] - floor) * .08); }
          at.addUpdateRange(i * 3, 9);
          return false;
        });
        if (left.length !== list.length) { grid.set(key, left); at.needsUpdate = true; }
      }
    });
  }

  const tracks = [[2.55, 4.15, 1.5, 4.1], [-2.55, 4.15, 1.5, 4.1], [5.05, -1.65, 1.6, 5.2], [-5.05, -1.65, 1.6, 5.2]];
  /** 탱크의 발밑(궤도 네 개와 차체 폭)에 드는지. */
  const under = (x, z, more = .3) => {
    const { x: tx, z: tz } = tankRoot.position, sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y), dx = x - tx, dz = z - tz, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    return Math.abs(lx) < (lz > 2.8 ? 3.6 : 6.2) + more && lz > -6.9 - more && lz < 8.3 + more;
  };
  let heavies = [];
  const burnt = [.028, .026, .025], lean = new THREE.Euler();
  /** 달리던 차를 눌러 남기거나(`mine` 은 우리 탱크가 밟은 것), 터진 차체로 남긴다(`burnt`). */
  field.flattenCar = (car, { mine, burnt: blown, hit } = {}) => {
    const key = 'moving ' + car.kind, at = matrix.compose(tip.set(car.x, car.y, car.z), turn.setFromEuler(lean.set(0, car.yaw, car.pitch, 'YZX')), scale.set(1, 1, 1)).toArray();
    if (!blown) return crush(car.kind, at, [0, 0], paints[car.color].toArray(), { mine });
    const mesh = lay(key, at, [0, 0], burnt, each => { each.scale.y *= .8; each.rotateX((Math.random() - .5) * .2); each.rotateZ((Math.random() - .5) * .12); });
    const pos = new THREE.Vector3(car.x, car.y + .9, car.z);
    spawnImpactExplosion(pos, 1);
    field.wreckDust(car, true);
    spawnWreckDebris(car, false);
    if (hit) { late.hullRock = Math.min(.06, late.hullRock + .012); late.camShake = Math.min(.45, late.camShake + .08); audio.playArmorRicochet(true); field.add('달려든 차'); } else field.add('터진 차');
    return mesh;
  };
  /** 터진 차체를 탱크가 밟았다. */
  field.pressWreck = (mesh, car) => { scene.remove(mesh); laid.delete(mesh); const at = matrix.compose(tip.set(car.x, car.y, car.z), turn.setFromEuler(lean.set(0, car.yaw, car.pitch, 'YZX')), scale.set(1, 1, 1)).toArray(); lay('flat ' + car.kind + ' ' + wayOf(tankRoot.rotation.y, at), at, [0, 0], burnt); audio.playVehicleCrush(false); };
  field.under = under;
  hooks.avoid = (tile, x, z) => {
    const [ox, oz] = tile.offset;
    for (const b of field.cellOf(x + ox, z + oz)) if (b.isDeck && b.state !== 'intact' && field.gap(b, x + ox, z + oz) < 1) return [1e6, 0, 0];
    let moved;
    for (const h of heavies) {
      const dx = x + ox - h.x, dz = z + oz - h.z, d = Math.hypot(dx, dz), keep = h.r + 5, far = keep * 2.2;
      if (d >= far) continue;
      // 가까울수록 크게 물러나 언제나 궤도 밖에 선다. 물러난 사람은 탱크를 등진다.
      const to = keep + d * (far - keep) / far, ux = d > .1 ? dx / d : 1, uz = d > .1 ? dz / d : 0;
      [x, z] = [h.x + ux * to - ox, h.z + uz * to - oz];
      moved = [x, z, -Math.atan2(uz, ux)];
    }
    if (moved && field.cellOf(x + ox, z + oz).some(b => !b.isDeck && field.gap(b, x + ox, z + oz) < .3)) return [1e6, 0, 0];
    return moved;
  };
  hooks.planted = tile => {
    plantPool(tile.planting.kit);
    const gone = (fallen.get(tile.id) ?? []).filter(each => each.tree);
    if (gone.length) tile.planting.fell((x, z) => gone.some(each => Math.abs(each.x - x) < .05 && Math.abs(each.z - z) < .05));
  };
  // 사람 탄 차 한 벌: 달리던 차는 바퀴까지 있는 모형이다.
  for (const kind of carKinds) { const geometry = carModel(kind), material = carMaterial('Crushed cars'); models.set('moving ' + kind, { geometry, material }); batches.reserve(geometry, material, 16, true, true); }
  {
    const worn = Object.assign(carMaterial('Crushed paint'), { roughness: .74, metalness: .18 });
    for (const [n, kind] of carKinds.entries()) ways.forEach((way, i) => {
      const shape = cars?.[n]?.[i];
      const geometry = shape ? unpackCar(shape) : crumple(models.get('moving ' + kind).geometry, way, { seed: n * 5 + i + 1 });
      stockFlat(kind, i, geometry, worn, 24);
    });
  }

  Object.assign(field, {
    closeStreets(tile) {
      const away = [...laid].filter(mesh => world.frame.at(mesh.position.x, mesh.position.z) === tile.id);
      for (const mesh of away) { scene.remove(mesh); laid.delete(mesh); }
      if (away.length) shelf.set(tile.id, [...shelf.get(tile.id) ?? [], ...away]);
    },
    openStreets(tile) {
      for (const mesh of shelf.get(tile.id) ?? []) { mesh.userData.still = true; scene.add(mesh); laid.add(mesh); }
      shelf.delete(tile.id);
    },
    knock,
    /** 끊긴 다리 칸 위에 선 것을 지운다. */
    clearStreet(inside) {
      for (const tile of field.tiles.values()) {
        const [ox, oz] = tile.offset, hit = (a, b) => inside(a + ox, b + oz);
        for (const row of tile.planting?.fell(hit) ?? []) remember(tile, { x: row.x, z: row.z, tree: true });
        for (const { matrix: at } of tile.details?.take(hit) ?? []) remember(tile, { x: at[12], z: at[14] });
        cutWires(tile, hit);
      }
    },
    /** 조각에 새로 들어온 것 가운데 이미 쓰러뜨린 자리의 것을 뺀다. */
    joinStreets(tile, group) {
      if (group.userData.pilotis) tile.pilotis = group.userData.pilotis;
      const gone = fallen.get(tile.id);
      if (!gone?.length) return;
      const hit = (x, z) => gone.some(each => Math.abs(each.x - x) < .05 && Math.abs(each.z - z) < .05);
      tile.details?.take(hit);
      tile.pilotis?.take(hit);
      cutWires(tile, (x, z) => gone.some(each => Math.hypot(each.x - x, each.z - z) < .4), group);
    },
    updateStreets(dt) {
      const { x, z } = tankRoot.position;
      heavies = [{ x, z, r: 7 }];
      for (const e of enemies) if (e.alive && e.kind !== 'air') heavies.push({ x: e.root.position.x, z: e.root.position.z, r: 3.4 });
      const speed = Math.abs(late.steeringPolicy.vL) + Math.abs(late.steeringPolicy.vR);
      if (speed > .3 && field.tick % 3 === 0) knock(x, z, 10, true, (a, b) => under(a, b));
      let moved = false;
      for (let i = tipping.length - 1; i >= 0; i--) {
        const each = tipping[i], it = each.tree ?? each, rest = each.tree ? 1.46 : 1.5;
        it.v += 5.5 * Math.sin(Math.max(.15, it.angle)) * dt;
        it.angle = Math.min(rest, it.angle + it.v * dt);
        if (each.tree) treesMoved = moved = true;
        else {
          turn.setFromAxisAngle(tip.set(it.dir[1], 0, -it.dir[0]), it.angle);
          for (const { mesh, from } of it.meshes) { mesh.quaternion.copy(turn).multiply(from); if (it.angle >= rest) mesh.userData.still = true; }
        }
        if (it.angle < rest) continue;
        const bx = (each.tree ? it.x : it.meshes[0]?.mesh.position.x) + it.dir[0] * 4, bz = (each.tree ? it.z : it.meshes[0]?.mesh.position.z) + it.dir[1] * 4;
        if (Number.isFinite(bx)) for (let p = 0; p < 4; p++) spawnSprite({ pos: new THREE.Vector3(bx + (Math.random() - .5) * 3, field.land(bx, bz) + .4, bz + (Math.random() - .5) * 3), vel: new THREE.Vector3((Math.random() - .5) * 3, 1 + Math.random(), (Math.random() - .5) * 3), color: each.tree ? 0x5f5a44 : 0x7c7770, size0: 1, size1: 3.6, life: 1.1, drag: .92, grav: .3, opacity: .4, useCloud: true });
        if (!each.tree) batches.settle();
        tipping.splice(i, 1);
      }
      drawTrees();
    },
    restoreStreets() {
      const again = new Set(fallen.keys());
      laid.clear(); shelf.clear();
      fallen.clear(); tipping.length = felled.length = 0; treesMoved = true; drawTrees();
      batches.removeStill(mesh => mesh.userData.still && mesh.isMesh);
      return again;
    },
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
      for (const e of enemies) if (e.kind !== 'air' && e.root.parent && mesh.count < 63 && !e.fall) { const r = e.root.position; put(r.x, r.z, e.root.rotation.y, 4.2, 8.4, r.y); }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
