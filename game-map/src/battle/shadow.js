// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';
import { copyDepth, depthOnly } from '../world-real/depth-target.js';
import { unitWarm } from './unit-warm.js';
import { openShadowSight } from './shadow-sight.js';
import { castLayer, castManyLayer, freshLayer, freshManyLayer, stillLayer, stillManyLayer } from '../shared/unit-layers.js';

/** 움직이는 그림자를 이번 장에 다시 얹을지 정하는 자리. `spare(해의 그림자, 전투의 장면, 꼭 얹어야 하는지)` 가 참이면 앞서 얹은 그림자를 그대로 쓴다. 비어 있으면 매 장 얹는다. */
export const composing = { spare: undefined };

/** 지도의 해 그림자 맵은 서 있는 것만 담고 카메라가 옮겨 갈 때만 다시 그린다. 움직이는 전투 물체는 그 깊이의 사본 위에 프레임마다 덧그린다.
 * 그래서 탱크가 달려도 건물·나무의 그림자를 다시 그리지 않고, 지도의 모든 재질이 같은 그림자 맵 하나로 탱크 그림자를 받는다.
 * 무너져 멈춘 조각은 사본에 한 번만 얹는다. 멈췄던 것이 사라지거나 다시 움직이면 지도의 그림자부터 새로 그린다. `eye` 는 본 화면의 카메라다. */
export function unitShadows(renderer, sun, units, eye) {
  const { shadowMap } = renderer, draw = shadowMap.render;
  const passes = [castLayer, castManyLayer].map(layer => ({ layer, material: new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false }) }));
  const stills = [stillLayer, stillManyLayer], freshes = [freshLayer, freshManyLayer], waiting = [];
  let owed = false, renewed = -Infinity;
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  // 부모를 바꾸지 않고 같은 물체를 그리는 장면이다. 움직이는 그림자는 화면에 닿는 것만 골라 담은 목록을 그린다.
  const whole = scene.children = [units], picked = [], sight = openShadowSight(), befores = [];
  // 조명 해상도 변경 때도 같은 전투용 깊이 사본과 카메라를 쓴다.
  const still = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat });
  still.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
  const warmCamera = new THREE.Camera(), warmScene = new THREE.Scene();
  warmCamera.layers.enable(castLayer);
  warmCamera.layers.enable(castManyLayer);
  let ready = false, stale = true, busy = false;
  const frame = new THREE.OrthographicCamera(), moving = passes.map(({ layer }) => layer), casts = 1 << castLayer | 1 << castManyLayer;
  function put(layers) {
    for (let i = 0; i < passes.length; i++) { frame.layers.set(layers[i]); scene.overrideMaterial = passes[i].material; renderer.render(scene, frame); }
  }
  /** 그리는 동안 `units.children` 은 보이는 물체의 납작한 목록이다(shown.js). 자식을 단 물체는 그대로 넘긴다. */
  function pick() {
    const { children, visible } = units;
    let count = 0;
    if (visible) for (let i = 0; i < children.length; i++) {
      const each = children[i];
      if (!each.visible) continue;
      if (each.children.length || each.layers.mask & casts && sight.meets(each)) picked[count++] = each;
    }
    picked.length = count;
    scene.children = picked;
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
      depthOnly(renderer, still);
      ready = true;
    }
    const target = renderer.getRenderTarget(), { autoClear } = renderer;
    if (redrawn) copyDepth(renderer, map, still);
    frame.near = camera.near; frame.far = camera.far;
    frame.projectionMatrix.copy(camera.projectionMatrix);
    frame.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    frame.matrixWorldAutoUpdate = false;
    frame.matrixWorld.copy(camera.matrixWorld);
    frame.matrixWorldInverse.copy(camera.matrixWorldInverse);
    renderer.autoClear = false;
    sight.take(eye, frame, map.width);
    for (let i = 0; i < befores.length; i++) befores[i](sight, redrawn);
    if (redrawn || waiting.length) {
      renderer.setRenderTarget(still);
      put(redrawn ? stills : freshes);
      for (let i = 0; i < waiting.length; i++) waiting[i].layers.disable(waiting[i].isInstancedMesh ? freshManyLayer : freshLayer);
      waiting.length = 0;
    }
    if (redrawn) owed = false;
    copyDepth(renderer, still, map);
    renderer.setRenderTarget(map);
    pick();
    try { put(moving); } finally { scene.children = whole; }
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
    if (composing.spare?.(sun.shadow, units, redrawn || waiting.length > 0)) return;
    busy = true;
    try { compose(redrawn); } finally { busy = false; }
  };
  const each = {
    /** 그림자를 그리기 직전에 부를 것을 맡는다. 그림자가 닿는지 가리는 눈(shadow-sight.js)과, 서 있는 그림자부터 새로 그리는지를 넘긴다. 되돌리는 함수를 준다. */
    ahead(call) { befores.push(call); return () => { befores.splice(befores.indexOf(call), 1); }; },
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
    /** 이번에 새로 멈춘 줄만 담은 묶음(unit-draw.js)을 사본에 얹는다. */
    lay(mesh) {
      if (mesh.layers.isEnabled(freshLayer)) return;
      mesh.layers.enable(freshLayer);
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
    dispose() { shadowMap.render = draw; still.dispose(); for (const { material } of passes) material.dispose(); },
  };
  return each;
}
