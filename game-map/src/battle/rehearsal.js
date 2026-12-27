// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 로딩에서 유닛·파편·조각을 한 번씩 그려 셰이더와 버퍼를 GPU에 올린다. 대역과 미리 엮은 표는 여기서만 갖고, 전투를 열 때 대역을 치운다.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { exposedCoreMat, rubbleMat } from '../../../game-mode/src/world/buildings.js';
import { tier } from '../world-real/picture-size.js';
import { spanView } from '../world-real/part-spans.js';
import { spare } from './cut.js';
import { pieceDraws } from './piece-draws.js';
import { repeatDraw } from './repeat-draw.js';
import { batches, camera, drawn, layer, scene, sprites } from './scene.js';
import { unitWarm, warmTankShadows } from './unit-warm.js';

/** `smoke` 는 먼지·불길·대공포·순항 미사일·쇠막대·도하(smoke.js)이고 `escort` 는 호위전차의 그림이다. 부품을 합치지 않는 검수판에는 `escort` 가 없다. */
export function battleRehearsal({ renderer, world, field, units, shadows, gunCamera, escort, smoke: { dust, flames, flak, salvo, rods, ford }, prepare, lifetime, apart }) {
  let mainWarm, gunWarm, shadowWarm;
  lifetime.defer(() => mainWarm?.dispose());
  lifetime.defer(() => gunWarm?.dispose());
  lifetime.defer(() => shadowWarm?.dispose());
  const samples = new THREE.Group(), { facades } = world.mats;
  let cuts;
  if (!apart && tier === 'phone' && renderer.extensions?.has('WEBGL_multi_draw')) {
    const { roof, roofTile, bridge } = world.mats, walls = [...new Set(facades)];
    const shapes = new Map(), forms = [];
    scene.traverse(object => {
      const shape = object.geometry;
      if (shape?.userData.cutSlot) shapes.set(shape.userData.kind ?? 'core', shape);
    });
    // 구간은 잘린 길이만큼만 차지한다. 다 찬 장의 나머지 조각은 원본이 그린다.
    const plans = [
      ['wall', 48000, walls], ['detail', 42000, walls.filter(mat => mat.userData.skinned)],
      ['painted', 72000, [field.trims(), roof, roofTile]], ['plain', 12000, [bridge]],
      ['core', 64 * 36, [exposedCoreMat, rubbleMat]],
    ];
    for (const [kind, room, sources] of plans) {
      const shape = shapes.get(kind);
      if (!shape || !sources.length) continue;
      const geometry = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(shape.attributes)) {
        if (kind === 'detail' && (name === 'color' || name === 'finish' || name === 'slot')) continue;
        const { itemSize, normalized } = attr, n = room * itemSize;
        const buffer = attr.isFloat16BufferAttribute ? new THREE.Float16BufferAttribute(n, itemSize) :
          new THREE.BufferAttribute(new attr.array.constructor(n), itemSize, normalized);
        geometry.setAttribute(name, buffer.setUsage(THREE.DynamicDrawUsage));
      }
      geometry.boundingSphere = new THREE.Sphere();
      lifetime.defer(() => geometry.dispose());
      const faces = sources.filter(source => source && !source.transparent).map(source => ({ source }));
      forms.push({ kind, geometry, faces });
    }
    if (forms.length) {
      const plans = forms.flatMap(page => [...page.faces, ...page.kind === 'core' ? [] : [null]].map(face => ({ page, face })));
      const pool = new ReusePool(plans.length, i => {
        const { face, page } = plans[i];
        // 표면 값과 시각별 빛은 원본에서 읽는다. 프로그램과 행렬표만 독립시킨다.
        const base = face ? new THREE.Material() : new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
        const material = face ? Object.create(face.source, {
          id: { value: base.id }, uuid: { value: base.uuid }, _listeners: { value: undefined, writable: true },
        }) : base;
        lifetime.defer(() => material.dispose());
        return new THREE.Mesh(page.geometry, material);
      });
      for (const { page, face } of plans) {
        if (face) face.mesh = pool.dequeue();
        else page.caster = pool.dequeue();
      }
      const rows = 384;
      const tables = [11, 4].map(width => {
        const table = new THREE.DataTexture(new Float32Array(width * 4 * rows), width, rows, THREE.RGBAFormat, THREE.FloatType);
        table.needsUpdate = true;
        lifetime.defer(() => table.dispose());
        return table;
      });
      cuts = pieceDraws(scene, camera, forms, ...tables);
      lifetime.defer(() => { if (drawn.cuts === cuts) drawn.cuts = undefined; cuts.dispose(); pool.clear(); });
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
      if (cuts) {
        for (const [pass, entries] of [[mainWarm, cuts.mainWarm], [shadowWarm, cuts.shadowWarm]]) {
          await prepare(() => pass.draw(entries, true));
          await prepare(() => pass.draw(entries));
        }
        drawn.cuts = cuts;
      }
      await Promise.all([
        units.initial(mainWarm, gunWarm, shadowWarm),
        warmTankShadows([tankRoot, ...weaponModules], shadowWarm, prepare),
        ford.warm(field.weave),
      ]);
      if (!apart && tier === 'phone' && renderer.getContext && !drawn.spans) {
        const spans = spanView(camera);
        drawn.spans = spans;
        lifetime.defer(() => { if (drawn.spans === spans) drawn.spans = undefined; spans.dispose(); });
        const repeat = repeatDraw(renderer, camera, drawn);
        drawn.repeat = repeat;
        lifetime.defer(() => { if (drawn.repeat === repeat) drawn.repeat = undefined; repeat?.dispose(); });
      }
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
