// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import * as THREE from 'three';
import { rehearseBlock } from './block-rehearsal.js';
import { stopShapes } from './bus-stops.js';
import { withSolid } from './cover-split.js';
import { lastProgram, programHold, programsReady, shaderKind, standIns, unmade, withOwnShadow } from './program-ready.js';
import { rehearseBridge, rehearseLandmarks, rehearseShadows, rehearseSites, rehearseStreet, rehearseWaterside } from './street-rehearsal.js';
import { unitLayer } from '../shared/unit-layers.js';
import { borrowBounds, lookAtMesh } from '../shared/warm-view.js';
import { withStages } from './stage-paint.js';
import { warmTurns } from './warm-turns.js';

/** 조각의 땅 재질 넷과 물가의 흙. 물 칸과 물가의 재질은 물이 있는 조각에서만, 먼 칸의 재질과 원에 걸친 칸의 재질은 카메라가 물러날 때만 쓰여 첫 화면에 없을 수 있다. 재질은 조각이 돌려 쓰므로 지우지 않는다.
 * `kerb` 는 경계석의 재질이다. 터치 기기에서는 셰이더가 같은 다른 재질이 없어, 경계석이 있는 칸이 처음 설 때 엮인다. 땅의 도형을 함께 쓴다. */
export function rehearseGround({ terrain, terrainSolid, terrainPlain, terrainSolidPlain, wetBank }, kerb) {
  const group = new THREE.Group(), geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
  geometry.setIndex([0, 1, 2]);
  group.add(...[terrain, terrainSolid, terrainPlain, terrainSolidPlain].map(material => Object.assign(new THREE.Mesh(geometry, material), { receiveShadow: true })));
  // 물가의 흙은 젖은 정도(bank-join.js)를 하나 더 읽는다.
  const bank = geometry.clone().setAttribute('bankMoisture', new THREE.BufferAttribute(new Float32Array(3), 1));
  group.add(Object.assign(new THREE.Mesh(bank, wetBank), { name: 'Wet banks', receiveShadow: true }));
  for (const mesh of group.children.slice(2)) mesh.userData.ringed = true;
  // 경계석은 원에 걸친 재질로 그리지 않는다. `ringed` 를 적으면 쓰지 않을 셰이더가 하나 더 나온다.
  if (kerb) group.add(Object.assign(new THREE.Mesh(geometry, kerb), { name: 'Road kerbs', receiveShadow: true }));
  group.visible = false;
  return { group, dispose() { geometry.dispose(); bank.dispose(); } };
}

/** 물체를 한 번씩 작게 그려 셰이더를 미리 준비한다. 이미 그린 물체, 아직 만들지 않은 소품의 대역 도형, 준비할 때만 쓰는 그림자 등을 혼자 갖는다.
 * `standing` 은 조각이 서 있는지 보는 표(warm-turns.js), `sunLayers` 는 해가 그림자를 만드는 층, `land` 는 맨흙의 재질, `grounds` 는 조각의 땅 재질(materials.js `groundOf`), `mirror` 는 강 거울, `street(group)` 는 거리 소품과 다리, 공사장, 터널, 물가, 선로, 명소, 그림자용 셰이더, 거리 한 구획의 대역을 장면에 넣는 일이다. `seoul` 이면 N서울타워의 대역도 둔다. */
export function tileWarmth({ renderer, scene, standing, sunLayers, lifetime, mats, land, grounds, mirror, kept, street, seoul }) {
  const lamp = new THREE.DirectionalLight();
  lamp.castShadow = true;
  lamp.shadow.mapSize.setScalar(1);
  lamp.shadow.camera.layers.mask = sunLayers;
  lifetime.defer(() => lamp.shadow.dispose());
  // 첫 화면에서 전투 시점으로 한 번 그린 물체는 투입할 때 다시 그리지 않는다. 형상이나 재질이 바뀐 것만 다시 그린다.
  const battleDrawn = new WeakMap(), noChildren = [], warmedVariants = new Set(), view = new THREE.Scene(), tracksVariants = renderer.isWebGLRenderer === true;
  view.matrixWorldAutoUpdate = false;
  let shapes, knownPrograms = renderer.info.programs.length;
  lifetime.defer(() => shapes?.dispose());
  const held = programHold(renderer);
  lifetime.defer(held.dispose);

  function syncWarmed() {
    const now = renderer.info.programs.length;
    if (now < knownPrograms) warmedVariants.clear();
    knownPrograms = now;
  }
  const matKey = m => Array.isArray(m) ? m.map(matKey).join('|') : [
    m.customProgramCacheKey?.() || (m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ? m.type : m.id),
    m.isShaderMaterial ? m.id : '', m.type,
    Number(Boolean(m.wireframe)), Number(Boolean(m.transparent)), m.alphaTest > 0 ? 1 : 0, Number(Boolean(m.alphaHash)),
    Number(Boolean(m.premultipliedAlpha)), Number(Boolean(m.alphaToCoverage)),
    m.side, m.shadowSide ?? '', Number(Boolean(m.flatShading)), Number(Boolean(m.vertexColors)),
    Number(Boolean(m.fog)), Number(Boolean(m.toneMapped)), Number(Boolean(m.dithering)),
    Number(Boolean(m.clipping)), Number(Boolean(m.clipIntersection)), Number(Boolean(m.clipShadows)), m.clippingPlanes?.length ?? 0,
    Number(Boolean(m.map)), Number(Boolean(m.alphaMap)), Number(Boolean(m.aoMap)), Number(Boolean(m.lightMap)),
    Number(Boolean(m.bumpMap)), Number(Boolean(m.displacementMap)), Number(Boolean(m.normalMap)),
    Number(Boolean(m.roughnessMap)), Number(Boolean(m.metalnessMap)), Number(Boolean(m.emissiveMap)),
    Number(Boolean(m.envMap)), m.envMap?.mapping ?? '', m.combine ?? '',
    Number(Boolean(m.specularMap)), Number(Boolean(m.specularColorMap)), Number(Boolean(m.specularIntensityMap)),
    Number(Boolean(m.clearcoatMap)), Number(Boolean(m.clearcoatNormalMap)), Number(Boolean(m.clearcoatRoughnessMap)),
    Number(Boolean(m.iridescenceMap)), Number(Boolean(m.iridescenceThicknessMap)),
    Number(Boolean(m.sheenColorMap)), Number(Boolean(m.sheenRoughnessMap)),
    Number(Boolean(m.transmissionMap)), Number(Boolean(m.thicknessMap)), Number(Boolean(m.anisotropyMap)),
    Number(Boolean(m.gradientMap)), Number(Boolean(m.matcap)),
    m.clearcoat > 0 ? 1 : 0, m.iridescence > 0 ? 1 : 0, m.sheen > 0 ? 1 : 0, m.transmission > 0 ? 1 : 0, m.anisotropy > 0 ? 1 : 0,
    m.normalMapType ?? '', Number(Boolean(m.objectSpaceNormalMap)), Number(Boolean(m.tangentSpaceNormalMap)),
    m.blending, Number(Boolean(m.depthWrite)), Number(Boolean(m.colorWrite)), m.precision ?? '',
    Number(Boolean(m.sizeAttenuation)),
    m.defines ? Object.entries(m.defines).sort().join(',') : '',
  ].join(':');
  const stageContext = (camera, view, lights, output) => [
    view.fog ? (view.fog.isFogExp2 ? 'exp2' : 'lin') : 'no',
    Number(Boolean(view.environment)),
    output?.isWebGLRenderTarget ? (output.depthBuffer ? 'rtD' : 'rt') + ':' + (output.count ?? 1) : 'scr',
    camera.layers.mask,
    renderer.clippingPlanes?.length ?? 0, Number(Boolean(renderer.localClippingEnabled)),
    renderer.shadowMap?.enabled ? renderer.shadowMap.type : -1, renderer.toneMapping ?? 0,
    lights.map(l => l.type + ':' + Number(l.castShadow)).join(','),
  ].join('/');
  function variantKey(mesh, material, geometry, context) {
    return [
      context, matKey(material), mesh.type,
      Number(Boolean(mesh.isInstancedMesh)), Number(Boolean(mesh.instanceColor)), Number(Boolean(mesh.isBatchedMesh)),
      Number(Boolean(mesh.castShadow)), Number(Boolean(mesh.receiveShadow)),
      Object.keys(geometry.attributes).sort().map(k => `${k}:${geometry.attributes[k].itemSize}:${Number(Boolean(geometry.attributes[k].normalized))}`).join('+'),
      Number(Boolean(mesh.userData.ringed)), Number(Boolean(geometry.userData.cutSlot)),
    ].join('#');
  }

  /** 준비할 때만 쓰는 장면. 지도의 빛과 안개를 그대로 비춘다. */
  function stage(source, output) {
    const camera = source.clone();
    camera.userData.flightPreparation = true;
    const lights = view.children;
    lights.length = 0;
    view.fog = scene.fog;
    view.environment = scene.environment;
    view.environmentIntensity = scene.environmentIntensity;
    view.environmentRotation.copy(scene.environmentRotation);
    scene.updateMatrixWorld();
    scene.traverseVisible(object => { if (object.isLight) lights.push(object); });
    const context = stageContext(camera, view, lights, output);
    return { camera, view, lights, context };
  }
  function compile(mesh, { camera, view, context }, output, tells) {
    syncWarmed();
    const before = renderer.getRenderTarget(), { children, geometry } = mesh, active = shapes?.of(mesh) ?? geometry;
    try {
      mesh.geometry = active;
      // 아래 메쉬도 목록에 있다. 부모를 준비할 때 자식 전체를 다시 엮지 않는다.
      mesh.children = noChildren;
      renderer.setRenderTarget(output);
      const runs = [];
      const runIfNew = () => {
        if (tracksVariants && warmedVariants.has(variantKey(mesh, mesh.material, active, context))) return;
        const job = tells ? renderer.compileAsync(mesh, camera, view) : void renderer.compile(mesh, camera, view);
        if (job) runs.push(job);
      };
      runIfNew();
      withSolid(mesh, runIfNew);
      withStages(mesh, runIfNew);
      if (runs.length) return Promise.all(runs);
    } finally {
      renderer.setRenderTarget(before);
      mesh.children = children;
      mesh.geometry = geometry;
      knownPrograms = Math.max(knownPrograms, renderer.info.programs.length);
    }
  }
  function draw(mesh, { camera, view, lights, context }, output) {
    syncWarmed();
    const target = renderer.getRenderTarget(), shadow = renderer.shadowMap, sort = renderer.sortObjects;
    const { render: drawShadow, needsUpdate: shadows } = shadow;
    const { visible, geometry: own, children } = mesh, shape = shapes?.of(mesh), geometry = shape ?? own, { start, count } = geometry.drawRange, few = Math.min(count, 3);
    const instances = mesh.isInstancedMesh ? mesh.count : geometry.instanceCount;
    let giveBack;
    try {
      lights.push(mesh);
      mesh.children = noChildren;
      mesh.geometry = geometry;
      mesh.visible = true;
      giveBack = borrowBounds(mesh);
      geometry.setDrawRange(start, few);
      if (mesh.isInstancedMesh) {
        // 차량과 전투 직전에 만든 묶음은 첫 화면을 갱신할 때까지 표시 수가 0이다. 그래도 하나는 그려야 GPU의 그리기 준비까지 끝난다.
        const reserved = geometry.attributes.position && mesh.instanceMatrix.count;
        mesh.count = shape || reserved || mesh.userData.reserved ? 1 : Math.min(1, instances);
      }
      else if (geometry.isInstancedBufferGeometry) geometry.instanceCount = Math.min(1, instances);
      const center = lookAtMesh(camera, mesh);
      if (mesh.castShadow && lamp.shadow.camera.layers.test(mesh.layers)) {
        // 그림자는 등의 카메라로 따로 거른다. 등도 메시 앞에 세운다.
        lamp.target.matrixWorld.setPosition(center);
        lamp.matrixWorld.setPosition(center.x, center.y, center.z + 10);
        shadow.render = () => {
          shadow.needsUpdate = true;
          withOwnShadow(mesh, () => drawShadow.call(shadow, [lamp], mesh, camera));
        };
      }
      shadow.needsUpdate = false;
      renderer.sortObjects = false;
      renderer.setRenderTarget(output);
      renderer.render(view, camera);
      if (tracksVariants) warmedVariants.add(variantKey(mesh, mesh.material, geometry, context));
      shadow.render = () => {};
      const again = () => {
        const key = variantKey(mesh, mesh.material, geometry, context);
        if (tracksVariants && warmedVariants.has(key)) return;
        renderer.render(view, camera);
        if (tracksVariants) warmedVariants.add(key);
      };
      withSolid(mesh, again);
      withStages(mesh, again);
      knownPrograms = Math.max(knownPrograms, renderer.info.programs.length);
    } finally {
      renderer.setRenderTarget(target);
      renderer.sortObjects = sort;
      shadow.needsUpdate = shadows;
      shadow.render = drawShadow;
      // 보이는 것만 골라 보내는 메시는 그리면서 구간을 다시 정한다. 그것은 그대로 둔다.
      if (geometry.drawRange.start === start && geometry.drawRange.count === few) geometry.setDrawRange(start, count);
      if (mesh.isInstancedMesh) mesh.count = instances;
      else if (geometry.isInstancedBufferGeometry) geometry.instanceCount = instances;
      giveBack?.();
      mesh.visible = visible;
      mesh.children = children;
      mesh.geometry = own;
      lights.pop();
    }
  }
  async function warm(roots, source, output, schedule, stopped, { onlyVisible = false, layer, drawn, once, onBatch } = {}) {
    const set = stage(source, output), { camera } = set;
    const meshes = flightDrawables(roots, camera, onlyVisible, layer).filter(mesh => {
      const last = drawn?.get(mesh);
      return !(last && last[0] === mesh.geometry && last[1] === mesh.material);
    });
    const gone = standing.watch(meshes);
    // 셰이더는 재질과 물체의 종류마다 하나다. 같은 것을 물체마다 다시 준비하지 않는다.
    const byKind = new Map();
    for (const mesh of meshes) {
      const kind = once && !gone(mesh) ? shaderKind(mesh) : mesh;
      if (byKind.has(kind)) byKind.get(kind).push(mesh); else byKind.set(kind, [mesh]);
    }
    const kinds = [...byKind.values()];
    // 완료를 알려 주지 않는 GPU(갤럭시의 Xclipse)에서 compileAsync는 준비된 재질도 10ms씩 기다린다. 이어지는 draw가 어차피 끝을 기다린다.
    const tells = renderer.extensions?.has('KHR_parallel_shader_compile') !== false;
    await warmTurns(kinds, {
      gone, stopped, schedule, onBatch,
      compile: mesh => stopped() ? undefined : compile(mesh, set, output, tells),
      ready() { const made = lastProgram(renderer); return async () => { if (tells) await programsReady(renderer, made, stopped); }; },
      draw(mesh) { if (stopped()) return; draw(mesh, set, output); if (!stopped()) drawn?.set(mesh, [mesh.geometry, mesh.material]); },
    });
  }
  return {
    warm,
    /** 전투 시점으로 그린다. 앞서 그대로 그린 물체는 건너뛴다. 엮은 셰이더는 조각이 닫혀도 지워지지 않게 붙든다. */
    async battle(roots, camera, output, schedule, stopped, onBatch) {
      await warm(roots, camera, output, schedule, stopped, { drawn: battleDrawn, onBatch });
      if (!stopped()) held.hold(camera, scene);
    },
    /** 전투를 준비한 뒤 엮인 셰이더도 붙든다. */
    keep: camera => held.keep(camera, scene),
    /** 전투에 나오는 거리 소품과 다리, 공사장, 터널, 물가, 선로, 땅, 그림자용 셰이더, 거리 한 구획의 대역을 한 번 만들어 둔다. */
    rehearse() {
      if (shapes) return;
      shapes = standIns(stopShapes);
      for (const { group, dispose } of [rehearseStreet(mats.detail, stopShapes, { kept, packed: true }), rehearseBridge(mats, { kept, packed: true }), rehearseSites({ land, concrete: mats.bridge, detail: mats.detail, kept, packed: true }),
        rehearseWaterside({ mirror, riverbed: mats.riverbed, detail: mats.detail, kept, packed: true }), ...(seoul ? [rehearseLandmarks(mats.detail)] : []), rehearseGround(grounds, mats.kerb), rehearseShadows(), rehearseBlock(mats, { kept, packed: true })]) {
        lifetime.defer(dispose);
        street(group);
      }
    },
  };
}

// Three는 재질을 준비할 때 카메라가 그리지 않는 층도 순회한다.
// 비행과 착지 준비에서만 전투 전용 물체를 건너뛴다. 모형이 아직 없는 소품은 늘 건너뛴다.
export function compileTileScene(renderer, scene, camera) {
  const whole = (!camera.userData.seoulFlight && !camera.userData.mapAerial) || camera.layers.isEnabled(unitLayer);
  // 조명과 환경은 원래 장면에서 한 번만 모은다. 물체를 새 부모로 옮기지 않는다.
  const subject = new THREE.Group();
  subject.traverse = visit => scene.traverse(object => {
    if (!unmade(object) && (whole || !object.layers.isEnabled(unitLayer) || camera.layers.test(object.layers))) visit(object);
  });
  return renderer.compileAsync(subject, camera, scene);
}

export function flightDrawables(roots, camera, onlyVisible, layer) {
  const meshes = [];
  const collect = object => {
    // 포탑의 빛 번짐은 전차에 붙은 Sprite다. 컴파일만 하면 첫 실전 그림에서 GPU를 기다린다.
    if ((object.isMesh || object.isLine || object.isPoints || object.isSprite) && camera.layers.test(object.layers) &&
        (layer === undefined || object.layers.isEnabled(layer))) meshes.push(object);
  };
  for (const root of roots) root[onlyVisible ? 'traverseVisible' : 'traverse'](collect);
  return meshes;
}
