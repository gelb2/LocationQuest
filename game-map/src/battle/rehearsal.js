// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 로딩에서 유닛·파편·조각을 한 번씩 그려 셰이더와 버퍼를 GPU에 올린다. 대역과 미리 엮은 표는 여기서만 갖고, 전투를 열 때 대역을 치운다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { exposedCoreMat, rubbleMat } from '../../../game-mode/src/world/buildings.js';
import { spare } from './cut.js';
import { rows, separate } from './far-pose.js';
import { farDraws } from './far-draws.js';
import { farUnits } from './far-units.js';
import { farStreets, streetPlans } from './far-streets.js';
import { dropVertices } from '../webgl-resources.js';
import { farInstances, instancePlans } from './far-instances.js';
import { pieceGeos } from './ruin-paint.js';
import { touch } from '../world-real/picture-size.js';
import { batches, camera, drawn, layer, scene, sprites } from './scene.js';
import { unitWarm, warmTankShadows } from './unit-warm.js';

/** `smoke` 는 먼지·불길·대공포·순항 미사일·쇠막대·도하(smoke.js)이고 `escort` 는 호위전차의 그림이다. 부품을 합치지 않는 검수판에는 `escort` 가 없다. */
export function battleRehearsal({ renderer, world, field, units, shadows, gunCamera, escort, smoke: { dust, flames, flak, salvo, rods, ford }, prepare, lifetime, distance }) {
  let mainWarm, gunWarm, shadowWarm, actors;
  lifetime.defer(() => mainWarm?.dispose());
  lifetime.defer(() => gunWarm?.dispose());
  lifetime.defer(() => shadowWarm?.dispose());
  const samples = new THREE.Group(), { facades } = world.mats;
  const far = [], debris = [];
  if (touch && distance) {
    actors = farUnits((data, wreck) => {
      const geometry = new THREE.InstancedBufferGeometry();
      if (wreck) geometry.attributes = data.joined.attributes;
      else for (const [name, attribute] of Object.entries(data.attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(attribute.array, attribute.itemSize));
      geometry.setIndex(new THREE.BufferAttribute(wreck ? data.burnt : data.live, 1));
      geometry.boundingSphere = new THREE.Sphere();
      const mesh = new THREE.Mesh(dropVertices(geometry), null);
      lifetime.defer(() => { for (const paint of [mesh.material].flat()) paint?.dispose(); geometry.dispose(); });
      return { mesh, ids: wreck ? [new THREE.Material(), new THREE.Material()] : [new THREE.Material()] };
    });
    lifetime.defer(() => actors.dispose());
    const shapes = spare(), plans = [];
    for (const [source, kind, pages] of [[facades.at(-1), 'wall', 7], [facades.at(-1), 'detail', 5],
      [field.trims(), 'painted', 4], [world.mats.roof, 'painted', 2], [world.mats.bridge, 'plain', 2]]) {
      const shape = shapes.find(geometry => geometry.userData.kind === kind);
      if (!shape || !source || source.transparent || kind === 'detail' && !source.userData.skinned) continue;
      for (let i = 0; i < pages; i++) plans.push({ source, kind, shape });
    }
    for (const source of [exposedCoreMat, rubbleMat, rubbleMat, rubbleMat]) plans.push({ source, kind: 'core' });
    const roads = streetPlans(field.tiles, batches.meshes());
    let streets;
    if (roads.length) {
      const limit = 512;
      const pool = new ReusePool(roads.length, i => {
        const { source, shape } = roads[i], geometry = shape.clone();
        geometry.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(limit), 1).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('pieceNumber', new THREE.InstancedBufferAttribute(new Uint8Array(limit), 1).setUsage(THREE.DynamicDrawUsage));
        const material = separate(source, new THREE.Material());
        const mesh = new THREE.InstancedMesh(geometry, material, limit);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.boundingSphere = new THREE.Sphere();
        lifetime.defer(() => { mesh.dispose(); geometry.dispose(); material.dispose(); });
        return mesh;
      });
      for (const road of roads) { road.mesh = pool.dequeue(); debris.push(road); }
      streets = field.farStreets = farStreets(roads, field.tiles);
      lifetime.defer(() => { if (field.farStreets === streets) delete field.farStreets; pool.clear(); });
    }
    const groups = instancePlans(batches.meshes(), pieceGeos);
    if (groups.length) {
      const pool = new ReusePool(groups.length, i => {
        const group = groups[i], { shape, source, box, limit } = group;
        let geometry = shape, material = source;
        if (box) {
          material = separate(source, new THREE.Material());
          geometry = shape.clone();
          geometry.setAttribute('pieceWidth', new THREE.InstancedBufferAttribute(new Float32Array(limit), 1).setUsage(THREE.DynamicDrawUsage));
          lifetime.defer(() => { geometry.dispose(); material.dispose(); });
        }
        const mesh = group.mesh = new THREE.InstancedMesh(geometry, material, limit);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.boundingSphere = new THREE.Sphere();
        lifetime.defer(() => mesh.dispose());
        return group;
      });
      for (let i = 0; i < groups.length; i++) debris.push(pool.dequeue());
      lifetime.defer(() => pool.clear());
    }
    if (plans.length) {
      const limit = 4800;
      const pool = new ReusePool(plans.length, i => {
        const { source, shape, kind } = plans[i];
        const geometry = kind === 'core' ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
        if (kind === 'core') {
          const box = new THREE.BoxGeometry();
          geometry.attributes = box.attributes;
          geometry.setIndex(box.index);
          geometry.setAttribute('pieceNumber', new THREE.InstancedBufferAttribute(Uint8Array.from({ length: rows }, (_, k) => k), 1));
          geometry.setAttribute('coverOwner', new THREE.InstancedBufferAttribute(new Uint16Array(rows), 1).setUsage(THREE.DynamicDrawUsage));
          geometry.instanceCount = 1;
        } else for (const [name, attr] of Object.entries(shape.attributes)) {
          if (kind === 'detail' && ['color', 'finish', 'slot'].includes(name)) continue;
          const { itemSize, normalized } = attr, n = itemSize * limit;
          const buffer = attr.isFloat16BufferAttribute ? new THREE.Float16BufferAttribute(n, itemSize) :
            new THREE.BufferAttribute(new attr.array.constructor(n), itemSize, normalized);
          geometry.setAttribute(name, buffer.setUsage(THREE.DynamicDrawUsage));
        }
        if (kind !== 'core') {
          geometry.setAttribute('pieceNumber', new THREE.BufferAttribute(new Uint8Array(limit), 1).setUsage(THREE.DynamicDrawUsage));
          geometry.setDrawRange(0, 0);
        }
        geometry.boundingSphere = new THREE.Sphere();
        // 원본과 같은 빛·시각·가림 값을 읽되 프로그램과 행렬표는 따로 쓴다.
        const material = separate(source, new THREE.Material());
        const mesh = new THREE.Mesh(geometry, material);
        lifetime.defer(() => { material.dispose(); geometry.dispose(); });
        return { source, kind, mesh };
      });
      for (let i = 0; i < plans.length; i++) far.push(pool.dequeue());
      const project = farDraws(camera, far, farInstances(groups), actors, streets);
      const submit = flat => distance() >= 72 ? project(flat) : flat;
      submit.restore = project.restore;
      drawn.project = submit;
      lifetime.defer(() => { if (drawn.project === submit) drawn.project = undefined; pool.clear(); });
    }
  }
  return {
    stand() {
      scene.draw(samples);
      lifetime.defer(() => samples.removeFromParent());
    },
    /** 카메라 앞 40m에 조각마다 하나씩 둔다. 벽 칸은 팔레트 재질과 마감 배열 재질로 번갈아 그린다. */
    fill() {
      const front = new THREE.Vector3(), at = camera.getWorldDirection(front).multiplyScalar(40).add(camera.position);
      for (const [i, geometry] of spare().entries()) { geometry.setDrawRange(0, 3); geometry.boundingSphere ??= new THREE.Sphere(new THREE.Vector3(), 1); const mesh = new THREE.Mesh(geometry, geometry.userData.kind === 'wall' ? facades.at(i % 2 ? -1 : 0) : geometry.userData.kind === 'painted' ? field.trims() : world.mats.bridge); mesh.position.copy(at); mesh.castShadow = true; samples.add(mesh); }
      if (world.partsWall) {
        const geometry = new THREE.BufferGeometry();
        for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['slot', 4]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
        geometry.setAttribute('coverOwner', new THREE.BufferAttribute(new Uint16Array(3), 1));
        const mesh = new THREE.Mesh(geometry, world.partsWall);
        mesh.position.copy(at); mesh.castShadow = mesh.receiveShadow = true;
        samples.add(mesh);
        lifetime.defer(() => geometry.dispose());
      }
      layer(samples);
      for (const mesh of batches.meshes()) { mesh.visible = true; mesh.count = 1; mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); }
      sprites.mesh.visible = flames.mesh.visible = flak.mesh.visible = dust.mesh.visible = dust.grit.visible = true;
      salvo.warm(true);
      rods.warm(true);
      escort?.rehearse(at);
      const mark = dust.cracks[0].clone();
      samples.add(mark); mark.position.copy(at);
    },
    /** 전차와 첫 유닛을 화면, 포신 카메라, 그림자용으로 엮는다. */
    async weave() {
      mainWarm = unitWarm(renderer, world.scene, world.film.picture, camera);
      gunWarm = gunCamera.unitWarm();
      shadowWarm = shadows.warm(world.film.picture);
      if (far.length) {
        const entries = [...far, ...debris].map(({ mesh }) => ({ object: mesh, geometry: mesh.geometry, material: mesh.material, start: 0 }));
        await prepare(() => mainWarm.draw(entries, true));
        await prepare(() => mainWarm.draw(entries));
      }
      await Promise.all([
        units.initial(mainWarm, gunWarm, shadowWarm, actors),
        warmTankShadows([tankRoot, ...weaponModules], shadowWarm, prepare),
        ford.warm(field.weave),
      ]);
    },
    clear() {
      for (const root of [...samples.children]) root.removeFromParent();
      samples.removeFromParent();
      batches.rewrite();
      escort?.opened();
      dust.update(field.clock); flames.update(field.clock); flak.update(field.clock); salvo.warm(false); rods.warm(false);
    },
  };
}
