// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';
import { copyDepth } from './depth-target.js';

/** Turns the shadow camera to the ground of `view`. */
export function fitShadow(shadow, { bias, normalBias, ...box }) {
  Object.assign(shadow.camera, box);
  shadow.camera.updateProjectionMatrix();
  Object.assign(shadow, { bias, normalBias });
}

const steppedMaps = sun => sun.userData.stepped ?? 0;
/** 첫 화면의 하늘에서 내려온 지도는 그림자 지도를 네 조각으로 나눠 그린다. 전투에서는 내려선 뒤 한 장을 다 그릴 때까지만 그렇게 한다.
 * 그 뒤로도 나누면 부술 때마다 네 장씩 다시 그려, 거의 두 장에 한 장꼴로 서 있는 것의 그림자가 나간다. */
export function landingShadow(sun) {
  let landed;
  return { land() { landed = steppedMaps(sun); }, staged: fighting => landed !== undefined && !(fighting && steppedMaps(sun) > landed) };
}

/** Draws the sun's shadow map for a new place of the sun a square at a time, one square a frame, beside the map in use,
 * and puts it in place whole. Until then the map in use keeps the camera it was drawn with: the battle draws its units into it. `side` squares along each edge; `make` makes a shadow map of a size, ready to draw into. */
export function shadowSteps(renderer, scene, sun, side, make) {
  const { shadowMap } = renderer, draw = shadowMap.render, { shadow } = sun;
  const square = new THREE.DirectionalLight(), from = new THREE.Vector3();
  // What three.js asks of a light when it places a shadow camera.
  const place = { matrixWorld: new THREE.Matrix4(), target: { matrixWorld: new THREE.Matrix4() } };
  square.castShadow = true;
  let whole, view, at = 0, steps = 0, turn = false, texels;

  function size() {
    if (texels === shadow.map.width) return;
    texels = shadow.map.width;
    whole?.dispose();
    square.shadow.map?.dispose();
    whole = make(texels);
    square.shadow.mapSize.setScalar(texels / side);
    square.shadow.map = make(texels / side);
  }

  function step(camera) {
    const own = square.shadow.camera, x = at % side, y = Math.floor(at / side);
    const width = (view.right - view.left) / side, height = (view.top - view.bottom) / side;
    Object.assign(own, { left: view.left + width * x, right: view.left + width * (x + 1), bottom: view.bottom + height * y, top: view.bottom + height * (y + 1), near: view.near, far: view.far });
    own.layers.mask = shadow.camera.layers.mask;
    own.updateProjectionMatrix();
    square.matrixWorld.copy(place.matrixWorld);
    square.target.matrixWorld.copy(place.target.matrixWorld);
    shadowMap.needsUpdate = true;
    draw.call(shadowMap, [square], scene, camera);
    copyDepth(renderer, square.shadow.map, whole, x * texels / side, y * texels / side);
    if (++at < steps) return;
    steps = 0;
    sun.userData.casting = false;
    copyDepth(renderer, whole, shadow.map);
    fitShadow(shadow, view);
    shadow.updateMatrices(place);
    // The battle keeps its own copy of the map under its units (battle/shadow.js).
    sun.userData.recast = true;
    sun.userData.stepped = steppedMaps(sun) + 1;
  }

  // Inside the picture's own call for shadows three.js has its state ready for the casters.
  shadowMap.render = (lights, root, camera) => {
    draw.call(shadowMap, lights, root, camera);
    if (!turn || !steps || root !== scene || !lights.includes(sun)) return;
    turn = false;
    // Copying a depth picture leaves no target bound: the picture being drawn takes its own back.
    const target = renderer.getRenderTarget();
    step(camera);
    renderer.setRenderTarget(target);
  };

  return {
    get busy() { return steps > 0; },
    /** The sun stands at `position`, looking at its target as it is now, and draws the ground of `next`. */
    start(position, next) {
      view = next;
      size();
      place.matrixWorld.makeTranslation(from.copy(position));
      place.target.matrixWorld.makeTranslation(sun.target.position);
      at = 0;
      steps = side * side;
      // 그리는 동안 부서진 것은 갈아 끼운 뒤에 다시 지운다(battle/shadow-patch.js).
      sun.userData.casting = true;
    },
    /** Lets the next picture draw one square. */
    next() { turn = true; },
    /** The whole map is about to be drawn at once. */
    stop() { steps = 0; sun.userData.casting = false; },
    dispose() {
      shadowMap.render = draw;
      whole?.dispose();
      square.shadow.dispose();
    },
  };
}
