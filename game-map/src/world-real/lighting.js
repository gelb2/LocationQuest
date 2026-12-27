import * as THREE from 'three';
import { skywardLayer } from './detail-range.js';
import './atmosphere.js';
import { environmentLight } from './environment-light.js';
import { shadowArea, shadowDepth } from './shadow-area.js';
import './shadow-filter.js';
import './surface-light.js';
import { farPaint } from './far-light.js';
import { forgetLight, frameLight, giveFrame } from './frame-values.js';
import './cut-away.js';
import { fitShadow, shadowSteps } from './shadow-steps.js';
import { depthOnly } from './depth-target.js';
import { touch } from './picture-size.js';

// While the clock runs a shadow map is started for every eighth of a degree the sun has moved, and drawn over the next `squares` squared frames.
const sunDistance = 900, sunStep = .125 * Math.PI / 180, squares = 2;

/** The sun's shadow map. PCF reads only its depth, two bytes a texel. It has no colour picture; a device that asks for one gets one byte a texel. */
function shadowMap(renderer, size) {
  const map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat });
  map.depthTexture = Object.assign(new THREE.DepthTexture(size, size, THREE.UnsignedShortType),
    { format: THREE.DepthFormat, compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  depthOnly(renderer, map);
  return map;
}

export function mappedLighting(scene, renderer, bounds, ground) {
  const hemisphere = new THREE.HemisphereLight();
  const sun = frameLight(new THREE.DirectionalLight());
  sun.shadow.camera.layers.enable(skywardLayer);
  let texels = 2048;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(texels);
  sun.shadow.map = shadowMap(renderer, texels);
  scene.add(hemisphere, sun, sun.target);
  scene.background = new THREE.Color();
  // Where the light comes from now, and where it came from when the shadow map was drawn.
  const direction = new THREE.Vector3(), cast = new THREE.Vector3();
  const environment = environmentLight(renderer), steps = shadowSteps(renderer, scene, sun, squares, size => shadowMap(renderer, size));
  if (touch) giveFrame({ sky: environment.around, farPaint });
  let mirrored, turned = 0, keyed = false, gathered;
  // A map of tiles has no edge: its shadows follow where the camera looks.
  const around = bounds.around, middle = around ? around() : { x: (bounds[0] + bounds[2]) / 2, z: (bounds[1] + bounds[3]) / 2 };
  let drawn, view, queued = false;

  /** Keeps the whole shadow map on the ground the camera sees. A small move reuses the last one. `step` lets this frame draw a square of the next one. */
  function follow(camera, step = true, staged = false) {
    // Seen from above, the middle of the map stands for the ground. Up close it is what lies under the camera.
    const { x, z } = camera.isPerspectiveCamera ? camera.position : middle;
    const shown = around ? [middle.x - 1600, middle.z - 1600, middle.x + 1600, middle.z + 1600] : bounds;
    const floor = Math.max(6, ground(x, z)), area = shadowArea(camera, shown, floor);
    if (drawn && drawn.reach === area.reach && Math.hypot(drawn.x - area.x, drawn.z - area.z) < area.reach * .12) {
      // Something new stands in the map: it is drawn whole, under the sun as it is now.
      if (staged && renderer.shadowMap.needsUpdate) { queued = true; renderer.shadowMap.needsUpdate = false; }
      if (renderer.shadowMap.needsUpdate) { steps.stop(); fitShadow(sun.shadow, view); cast.copy(direction); }
      else if (!steps.busy && (queued || direction.angleTo(cast) > sunStep)) {
        queued = false;
        cast.copy(direction);
        steps.start(sun.position, view);
      }
      if (step) steps.next();
      return;
    }
    drawn = area;
    const { reach } = area;
    // Whole texels, so an edge does not crawl while the area moves.
    const texel = reach * 2 / texels;
    sun.target.position.set(Math.round(area.x / texel) * texel, floor - 6, Math.round(area.z / texel) * texel);
    sun.position.copy(direction).multiplyScalar(sunDistance).add(sun.target.position);
    const { near, far, bias, normalBias } = shadowDepth(reach, texels, sunDistance);
    view = { left: -reach, right: reach, top: reach, bottom: -reach, near, far, bias, normalBias };
    cast.copy(direction);
    if (staged) {
      queued = false;
      renderer.shadowMap.needsUpdate = false;
      steps.start(sun.position, view);
      if (step) steps.next();
    } else {
      steps.stop();
      fitShadow(sun.shadow, view);
      renderer.shadowMap.needsUpdate = true;
    }
  }

  const next = new THREE.Vector3();
  function apply(time, p, materials, water, sky) {
    // A sun on the clock names its mirrored sky by its height. A light named without one turns its sky with the camera's sun.
    const key = p.key ?? time;
    // While the clock runs a sky is made in four parts, one each time the light moves, so however fast it runs three pictures in four keep the sky they have.
    if (p.flowing && environment.busy) { if (environment.step()) gathered = undefined; }
    else if (key !== mirrored || environment.busy) {
      [mirrored, turned] = [key, p.sun.turn];
      if (p.flowing && p.key && keyed) {
        environment.start(p);
        environment.step();
      } else {
        environment.draw(p);
        scene.environment = environment.texture;
        gathered = undefined;
      }
      keyed = Boolean(p.key);
    }
    scene.environmentRotation.y = p.key ? 0 : turned - p.sun.turn;
    if (touch && gathered !== scene.environmentRotation.y) {
      environment.turn(scene.environmentRotation.y, gathered === undefined);
      gathered = scene.environmentRotation.y;
    }
    scene.environmentIntensity = p.sky.reflect;
    // The light turns with every minute. The shadow map follows a square a frame while the clock runs, and at once for another light or another camera.
    next.set(...p.sun.position).normalize();
    if (!p.flowing && next.angleTo(cast) > sunStep) drawn = undefined;
    direction.copy(next);
    sun.position.copy(direction).multiplyScalar(sunDistance).add(sun.target.position);
    sun.color.set(p.sun.color);
    sun.intensity = p.sun.intensity;
    sun.shadow.intensity = p.shadow ?? 1;
    hemisphere.color.set(p.sky.color);
    hemisphere.groundColor.set(p.sky.ground);
    hemisphere.intensity = p.sky.intensity;
    scene.background.set(p.fog);
    renderer.toneMappingExposure = p.exposure;
    materials.wet.value = p.air.wet;
    for (const material of materials.facades) material.emissiveIntensity = p.glow * .62;
    water.light(p);
    sky.light(p);
  }

  return {
    sun,
    /** The distances past which touch devices light a pixel the short way; a change shows in the next picture. */
    farPaint,
    apply,
    follow,
    /** The last step of the frame budget: a shadow map of half the size. `on` false takes it back. */
    lower(on = true) {
      const wanted = on ? 1024 : 2048;
      if (texels === wanted) return;
      texels = wanted;
      sun.shadow.mapSize.setScalar(texels);
      sun.shadow.map?.dispose();
      sun.shadow.map = shadowMap(renderer, texels);
      drawn = undefined;
    },
    dispose() {
      forgetLight(sun);
      sun.shadow.dispose();
      steps.dispose();
      environment.dispose();
    },
  };
}
