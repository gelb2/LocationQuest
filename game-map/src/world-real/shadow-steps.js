// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';

/** Turns the shadow camera to the ground of `view`. */
export function fitShadow(shadow, { bias, normalBias, ...box }) {
  Object.assign(shadow.camera, box);
  shadow.camera.updateProjectionMatrix();
  Object.assign(shadow, { bias, normalBias });
}

/** Draws the sun's shadow map for a new place of the sun a square at a time, one square a frame, beside the map in use,
 * and puts it in place whole. Until then the map in use keeps the camera it was drawn with: the battle draws its units into it. `side` squares along each edge; `make` makes a shadow map of a size. */
export function shadowSteps(renderer, scene, sun, side, make) {
  const { shadowMap } = renderer, draw = shadowMap.render, { shadow } = sun;
  const square = new THREE.DirectionalLight(), from = new THREE.Vector3(), corner = new THREE.Vector2();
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
    renderer.initRenderTarget(whole);
    renderer.initRenderTarget(shadow.map);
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
    renderer.copyTextureToTexture(square.shadow.map.depthTexture, whole.depthTexture, null, corner.set(x, y).multiplyScalar(texels / side));
    if (++at < steps) return;
    steps = 0;
    renderer.copyTextureToTexture(whole.depthTexture, shadow.map.depthTexture);
    fitShadow(shadow, view);
    shadow.updateMatrices(place);
    // The battle keeps its own copy of the map under its units (battle/shadow.js).
    sun.userData.recast = true;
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
    },
    /** Lets the next picture draw one square. */
    next() { turn = true; },
    /** The whole map is about to be drawn at once. */
    stop() { steps = 0; },
    dispose() {
      shadowMap.render = draw;
      whole?.dispose();
      square.shadow.dispose();
    },
  };
}
