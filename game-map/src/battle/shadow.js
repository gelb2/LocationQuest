// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';
import { copyDepth, depthOnly } from '../world-real/depth-target.js';
import { patchLamp, shadowPatches } from './shadow-patch.js';
import { unitWarm } from './unit-warm.js';
import { openShadowSight } from './shadow-sight.js';
import { castLayer, castManyLayer, freshLayer, freshManyLayer, stillLayer, stillManyLayer } from '../shared/unit-layers.js';

/** 움직이는 그림자를 이번 장에 다시 얹을지 정하는 자리. `spare(해의 그림자, 전투의 장면, 꼭 얹어야 하는지)` 가 참이면 앞서 얹은 그림자를 그대로 쓴다. 비어 있으면 매 장 얹는다.
 * `patching` 은 부서진 자리의 네모만 다시 그리는 동안 참이다. 지도를 통째로 다시 그린 장과 가르는 쪽(cheat/gate/meter.js)이 읽는다. */
export const composing = { spare: undefined, patching: false };

/** 지도의 해 그림자 맵은 서 있는 것만 담고 카메라가 옮겨 갈 때만 다시 그린다. 움직이는 전투 물체는 그 깊이의 사본 위에 프레임마다 덧그린다.
 * 그래서 탱크가 달려도 건물·나무의 그림자를 다시 그리지 않고, 지도의 모든 재질이 같은 그림자 맵 하나로 탱크 그림자를 받는다.
 * 무너져 멈춘 조각은 사본에 한 번만 얹는다. 서 있던 것이나 멈췄던 것이 사라지면 사본에서 그 자리의 네모만 지우고, 네모에 걸친 것만 다시 그린다(shadow-patch.js). `eye` 는 본 화면의 카메라다. */
export function unitShadows(renderer, sun, units, eye) {
  const { shadowMap } = renderer, draw = shadowMap.render;
  const passes = [castLayer, castManyLayer].map(layer => ({ layer, material: new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false }) }));
  const stills = [stillLayer, stillManyLayer], freshes = [freshLayer, freshManyLayer], waiting = [];
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  // 부모를 바꾸지 않고 같은 물체를 그리는 장면이다. 움직이는 그림자는 화면에 닿는 것만 골라 담은 목록을 그린다.
  const whole = scene.children = [units], picked = [], sight = openShadowSight(), befores = [];
  // 조명 해상도 변경 때도 같은 전투용 깊이 사본과 카메라를 쓴다.
  const still = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat });
  still.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
  const patches = shadowPatches(sun), lamp = patchLamp(sun, still);
  const warmCamera = new THREE.Camera(), warmScene = new THREE.Scene();
  warmCamera.layers.enable(castLayer);
  warmCamera.layers.enable(castManyLayer);
  let ready = false, stale = true, busy = false, seen;
  const lamps = [lamp.light];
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
  /** 이번 장에 그림자를 드리울 것을 고르게 한다. 한 장에 한 번만 부른다. `patch` 는 네모만 다시 그릴 때 그 네모의 카메라다. */
  function ahead(redrawn, patch) { for (let i = 0; i < befores.length; i++) befores[i](sight, redrawn, patch); }
  /** 사본의 네모 하나를 지우고, 거기에 걸친 서 있는 것과 멈춘 것을 다시 그린다. 타깃을 바꾸지 않아 한 번의 그리기 패스로 끝난다. */
  function redraw(rect, world, camera) {
    lamp.narrow(rect);
    composing.patching = true;
    try {
      ahead(false, lamp.camera);
      renderer.setRenderTarget(still);
      shadowMap.needsUpdate = true;
      draw.call(shadowMap, lamps, world, camera);
      for (let i = 0; i < passes.length; i++) {
        // three.js 는 물체를 고른 뒤 그림자 패스를 부른다. 고를 때만 네모의 투영을 쓰고, 그리기 전에 지도의 투영으로 되돌린다(아래의 shadowMap.render).
        frame.projectionMatrix.copy(lamp.camera.projectionMatrix);
        frame.layers.set(stills[i]); scene.overrideMaterial = passes[i].material;
        renderer.render(scene, frame);
      }
    } finally { lamp.widen(); composing.patching = false; }
  }
  function compose(redrawn, rect, world, from) {
    const { map, camera } = sun.shadow;
    if (!map) return;
    if (!ready || still.width !== map.width || still.height !== map.height ||
        still.depthTexture.type !== map.depthTexture.type || still.depthTexture.format !== map.depthTexture.format) {
      if (!redrawn) { ready = false; sun.userData.still = undefined; return; }
      if (ready && still.width === map.width && still.height === map.height) still.dispose();
      still.setSize(map.width, map.height);
      still.depthTexture.type = map.depthTexture.type;
      still.depthTexture.format = map.depthTexture.format;
      depthOnly(renderer, still);
      ready = true;
      // 눈이 다가가 끝 안에 든 칸을 지도가 여기에 덧붙인다(world-real/shadow-steps.js).
      sun.userData.still = still;
    }
    const target = renderer.getRenderTarget(), { autoClear } = renderer;
    if (redrawn) copyDepth(renderer, map, still);
    seen = camera;
    frame.near = camera.near; frame.far = camera.far;
    frame.projectionMatrix.copy(camera.projectionMatrix);
    frame.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    frame.matrixWorldAutoUpdate = false;
    frame.matrixWorld.copy(camera.matrixWorld);
    frame.matrixWorldInverse.copy(camera.matrixWorldInverse);
    renderer.autoClear = false;
    sight.take(eye, frame, map.width);
    if (rect) redraw(rect, world, from); else ahead(redrawn);
    // 가위를 끈 타깃을 다시 건다. 켜 둔 채 옮기면 네모 밖에 앞 장의 그림자가 남는다.
    if (rect || redrawn || waiting.length) {
      renderer.setRenderTarget(still);
      if (redrawn || waiting.length) put(redrawn ? stills : freshes);
      for (let i = 0; i < waiting.length; i++) waiting[i].layers.disable(waiting[i].isInstancedMesh ? freshManyLayer : freshLayer);
      waiting.length = 0;
    }
    copyDepth(renderer, still, map);
    renderer.setRenderTarget(map);
    pick();
    try { put(moving); } finally { scene.children = whole; }
    renderer.setRenderTarget(target);
    renderer.autoClear = autoClear;
  }
  shadowMap.render = (lights, from, camera) => {
    // 전투의 장면을 그리는 중이다. 물체는 이미 골랐으므로 여기서부터 지도의 투영으로 그린다.
    if (busy) { frame.projectionMatrix.copy(seen.projectionMatrix); return; }
    if (!lights.length) return;
    let redrawn = shadowMap.needsUpdate;
    if (redrawn) patches.flush();
    if (camera.userData.seoulFlight || camera.userData.flightPreparation) return draw.call(shadowMap, lights, from, camera);
    draw.call(shadowMap, lights, from, camera);
    // 시간이 흐르는 동안에는 지도가 그림자 맵을 나눠 그려 다 되었을 때 갈아 끼운다(world-real/shadow-steps.js).
    if (sun.userData.recast) { redrawn = true; sun.userData.recast = false; patches.recast(); }
    const rect = redrawn || !ready ? undefined : patches.take(camera);
    // 사본에 서 있는 칸이 덧붙었으면 유닛이 멈춰 있어도 지도로 옮긴다.
    const added = sun.userData.added === true;
    sun.userData.added = false;
    if (!redrawn && !stale && !rect && !added) return;
    stale = false;
    if (composing.spare?.(sun.shadow, units, redrawn || added || rect !== undefined || waiting.length > 0)) return;
    busy = true;
    try { compose(redrawn, rect, from, camera); } finally { busy = false; }
  };
  const each = {
    /** 그림자를 그리기 직전에 부를 것을 맡는다. 그림자가 닿는지 가리는 눈(shadow-sight.js)과, 서 있는 그림자부터 새로 그리는지와, 네모만 다시 그릴 때 그 네모의 카메라를 넘긴다. 되돌리는 함수를 준다. */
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
    /** 멈췄던 물체가 사라지거나 다시 움직인다. `casts` 면 움직이는 그림자로 되돌린다. `box` 는 멈춰 있던 자리의 상자다. */
    stir(mesh, casts = true, box = undefined) {
      const many = mesh.isInstancedMesh ? 1 : 0;
      mesh.layers.disable(stills[many]);
      if (casts) mesh.layers.enable(moving[many]);
      patches.ask(box);
    },
    /** 지도나 멈춘 묶음에서 그림자를 드리우던 것이 상자 [작은 x, y, z, 큰 x, y, z] 에서 사라졌다. 상자를 주지 않으면 그림자 지도를 다시 그린다. */
    clear(box) { patches.ask(box); },
    /** 전투의 한 걸음마다 부른다. 그림자 지도를 다시 그려야 하면 참이다. */
    due: now => patches.due(now),
    /** 서 있는 그림자를 다시 그린 횟수. 지도 전체와 네모를 함께 센다. */
    get turns() { return patches.turns; },
    /** 상자의 그림자가 `since` 번째로 다시 그린 뒤에 지도에서 지워졌을 수 있는가. */
    lost: (box, since) => patches.lost(box, since),
    /** 전투 물체가 움직였다. 다음 그림에서 그림자를 다시 얹는다. */
    moved() { stale = true; },
    dispose() { shadowMap.render = draw; sun.userData.still = undefined; sun.userData.added = false; still.dispose(); for (const { material } of passes) material.dispose(); },
  };
  return each;
}
