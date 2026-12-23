// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';
import { unitWarm } from './unit-warm.js';
import { rigidSet } from './rigid.js';
import { castLayer, castManyLayer, freshLayer, freshManyLayer, stillLayer, stillManyLayer } from './host.js';

/** 지도의 해 그림자 맵은 서 있는 것만 담고 카메라가 옮겨 갈 때만 다시 그린다. 움직이는 전투 물체는 그 깊이의 사본 위에 프레임마다 덧그린다.
 * 그래서 탱크가 달려도 건물·나무의 그림자를 다시 그리지 않고, 지도의 모든 재질이 같은 그림자 맵 하나로 탱크 그림자를 받는다.
 * 무너져 멈춘 조각은 사본에 한 번만 얹는다. 멈췄던 것이 사라지거나 다시 움직이면 지도의 그림자부터 새로 그린다. */
export function unitShadows(renderer, sun, children) {
  const { shadowMap } = renderer, draw = shadowMap.render;
  const passes = [castLayer, castManyLayer].map(layer => ({ layer, material: new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false }) }));
  // 한 번에 그리는 부품 묶음의 깊이 재질.
  const packedDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false }), parts = rigidSet(16, [castLayer, castManyLayer], { depth: true });
  const stills = [stillLayer, stillManyLayer], freshes = [freshLayer, freshManyLayer], waiting = [];
  let owed = false, renewed = -Infinity;
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  // 부모를 바꾸지 않고 같은 물체를 그리는 장면이다. 그릴 때마다 물체 나무를 한 번 훑어 그림자를 드리우는 것만 담는다.
  const lists = [[parts.single, passes[0].material], [parts.many, passes[1].material], [parts.packed, packedDepth]];
  // 조명 해상도 변경 때도 같은 전투용 깊이 사본과 카메라를 쓴다.
  const still = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat });
  still.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
  const warmCamera = new THREE.Camera(), warmScene = new THREE.Scene();
  warmCamera.layers.enable(castLayer);
  warmCamera.layers.enable(castManyLayer);
  let ready = false, stale = true, busy = false;
  const frame = new THREE.OrthographicCamera(), moving = passes.map(({ layer }) => layer);
  function put(layers) {
    parts.gather(children(), frame, layers[0], layers[1]);
    frame.layers.set(layers[0]);
    frame.layers.enable(layers[1]);
    for (let i = 0; i < lists.length; i++) {
      const list = lists[i];
      if (!list[0].length) continue;
      scene.children = list[0];
      scene.overrideMaterial = list[1];
      renderer.render(scene, frame);
    }
  }
  function compose(redrawn) {
    const { map, camera } = sun.shadow;
    if (!map) return;
    if (!ready || still.width !== map.width || still.height !== map.height ||
        still.depthTexture.type !== map.depthTexture.type || still.depthTexture.format !== map.depthTexture.format) {
      if (!redrawn) { ready = false; return; }
      if (ready && still.width === map.width && still.height === map.height) still.dispose();
      still.setSize(map.width, map.height);
      still.depthTexture.type = map.depthTexture.type;
      still.depthTexture.format = map.depthTexture.format;
      renderer.initRenderTarget(still);
      ready = true;
    }
    const target = renderer.getRenderTarget(), { autoClear } = renderer;
    if (redrawn) renderer.copyTextureToTexture(map.depthTexture, still.depthTexture);
    frame.near = camera.near; frame.far = camera.far;
    frame.projectionMatrix.copy(camera.projectionMatrix);
    frame.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    frame.matrixWorldAutoUpdate = false;
    frame.matrixWorld.copy(camera.matrixWorld);
    frame.matrixWorldInverse.copy(camera.matrixWorldInverse);
    renderer.autoClear = false;
    if (redrawn || waiting.length) {
      renderer.setRenderTarget(still);
      put(redrawn ? stills : freshes);
      for (let i = 0; i < waiting.length; i++) waiting[i].layers.disable(waiting[i].isInstancedMesh ? freshManyLayer : freshLayer);
      waiting.length = 0;
    }
    if (redrawn) owed = false;
    renderer.copyTextureToTexture(still.depthTexture, map.depthTexture);
    renderer.setRenderTarget(map);
    put(moving);
    renderer.setRenderTarget(target);
    renderer.autoClear = autoClear;
  }
  shadowMap.render = (lights, from, camera) => {
    if (busy || !lights.length) return;
    if (camera.userData.seoulFlight || camera.userData.flightPreparation) return draw.call(shadowMap, lights, from, camera);
    // 사라진 그림자는 1초에 한 번까지 지운다.
    if (owed && performance.now() - renewed > 1000) shadowMap.needsUpdate = true;
    let redrawn = shadowMap.needsUpdate;
    if (redrawn) renewed = performance.now();
    draw.call(shadowMap, lights, from, camera);
    // 시간이 흐르는 동안에는 지도가 그림자 맵을 나눠 그려 다 되었을 때 갈아 끼운다(world-real/shadow-steps.js).
    if (sun.userData.recast) { redrawn = true; sun.userData.recast = false; }
    if (!redrawn && !stale) return;
    stale = false;
    busy = true;
    try { compose(redrawn); } finally { busy = false; }
  };
  return {
    warm(picture) {
      const pass = unitWarm(renderer, warmScene, sun.shadow.map ?? picture, warmCamera);
      return { ...pass, material: mesh => passes[mesh.isInstancedMesh ? 1 : 0].material };
    },
    /** 멈춘 물체. 그림자를 사본으로 옮긴다. */
    rest(mesh) {
      const many = mesh.isInstancedMesh ? 1 : 0;
      mesh.layers.disable(moving[many]);
      mesh.layers.enable(stills[many]);
      if (mesh.layers.isEnabled(freshes[many])) return;
      mesh.layers.enable(freshes[many]);
      waiting.push(mesh);
    },
    /** 멈췄던 물체가 사라지거나 다시 움직인다. `casts` 면 움직이는 그림자로 되돌린다. */
    stir(mesh, casts = true) {
      const many = mesh.isInstancedMesh ? 1 : 0;
      mesh.layers.disable(stills[many]);
      if (casts) mesh.layers.enable(moving[many]);
      owed = true;
    },
    /** 멈춘 묶음에서 일부가 빠졌다. */
    owe() { owed = true; },
    /** 전투 물체가 움직였다. 다음 그림에서 그림자를 다시 얹는다. */
    moved() { stale = true; },
    dispose() { shadowMap.render = draw; still.dispose(); for (const { material } of passes) material.dispose(); packedDepth.dispose(); parts.dispose(); },
    counts: parts.counts,
  };
}
