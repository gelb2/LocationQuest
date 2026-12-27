// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 로딩에서 유닛·파편·조각을 한 번씩 그려 셰이더와 버퍼를 GPU에 올린다. 대역과 미리 엮은 표는 여기서만 갖고, 전투를 열 때 대역을 치운다.
import * as THREE from 'three';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { spanView } from '../world-real/part-spans.js';
import { tier } from '../world-real/picture-size.js';
import { spare } from './cut.js';
import { batches, camera, drawn, layer, scene, sprites } from './scene.js';
import { unitWarm, warmTankShadows } from './unit-warm.js';

/** `smoke` 는 먼지·불길·대공포·순항 미사일·쇠막대·도하(smoke.js)이고 `escort` 는 호위전차의 그림이다. 부품을 합치지 않는 검수판에는 `escort` 가 없다. */
export function battleRehearsal({ renderer, world, field, units, shadows, gunCamera, escort, smoke: { dust, flames, flak, salvo, rods, ford }, prepare, lifetime }) {
  let mainWarm, gunWarm, shadowWarm;
  lifetime.defer(() => mainWarm?.dispose());
  lifetime.defer(() => gunWarm?.dispose());
  lifetime.defer(() => shadowWarm?.dispose());
  const samples = new THREE.Group(), { facades } = world.mats;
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
      await Promise.all([
        units.initial(mainWarm, gunWarm, shadowWarm),
        warmTankShadows([tankRoot, ...weaponModules], shadowWarm, prepare),
        ford.warm(field.weave),
      ]);
      if (tier !== 'phone') return;
      const view = drawn.view = spanView(camera);
      lifetime.defer(() => { view.dispose(); drawn.view = undefined; });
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
