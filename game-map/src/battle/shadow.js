// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';
import { unitWarm } from './unit-warm.js';
import { castLayer, castManyLayer } from './host.js';

/** 지도의 해 그림자 맵은 서 있는 것만 담고 카메라가 옮겨 갈 때만 다시 그린다. 움직이는 전투 물체는 그 깊이의 사본 위에 프레임마다 덧그린다.
 * 그래서 탱크가 달려도 건물·나무의 그림자를 다시 그리지 않고, 지도의 모든 재질이 같은 그림자 맵 하나로 탱크 그림자를 받는다. */
export function unitShadows(renderer, sun, units) {
  const { shadowMap } = renderer, draw = shadowMap.render;
  const passes = [castLayer, castManyLayer].map(layer => ({ layer, material: new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false }) }));
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  // 부모를 바꾸지 않고 같은 물체를 그리는 장면이다.
  scene.children = [units];
  // 조명 해상도 변경 때도 같은 전투용 깊이 사본과 카메라를 쓴다.
  const still = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat });
  still.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
  const warmCamera = new THREE.Camera(), warmScene = new THREE.Scene();
  warmCamera.layers.enable(castLayer);
  warmCamera.layers.enable(castManyLayer);
  let ready = false, stale = true, busy = false;
  const frame = new THREE.OrthographicCamera();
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
    else renderer.copyTextureToTexture(still.depthTexture, map.depthTexture);
    frame.near = camera.near; frame.far = camera.far;
    frame.projectionMatrix.copy(camera.projectionMatrix);
    frame.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    frame.matrixWorldAutoUpdate = false;
    frame.matrixWorld.copy(camera.matrixWorld);
    frame.matrixWorldInverse.copy(camera.matrixWorldInverse);
    renderer.autoClear = false;
    renderer.setRenderTarget(map);
    for (const { layer, material } of passes) { frame.layers.set(layer); scene.overrideMaterial = material; renderer.render(scene, frame); }
    renderer.setRenderTarget(target);
    renderer.autoClear = autoClear;
  }
  shadowMap.render = (lights, from, camera) => {
    if (busy || !lights.length) return;
    if (camera.userData.seoulFlight || camera.userData.flightPreparation) return draw.call(shadowMap, lights, from, camera);
    let redrawn = shadowMap.needsUpdate;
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
    /** 전투 물체가 움직였다. 다음 그림에서 그림자를 다시 얹는다. */
    moved() { stale = true; },
    dispose() { shadowMap.render = draw; still.dispose(); for (const { material } of passes) material.dispose(); },
  };
}
