import * as THREE from 'three';
import { skywardLayer } from './detail-range.js';
import './atmosphere.js';
import { environmentLight } from './environment-light.js';
import { shadowArea } from './shadow-area.js';
import './shadow-filter.js';

const sunDistance = 900, sunStep = .5 * Math.PI / 180;

/** The sun's shadow map. PCF reads only its depth, but a three.js target always has a colour picture: here one byte a texel, not four. */
function shadowMap(size) {
  const map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat });
  map.depthTexture = Object.assign(new THREE.DepthTexture(size, size, THREE.UnsignedIntType),
    { format: THREE.DepthFormat, compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  return map;
}

export function mappedLighting(scene, renderer, bounds, ground) {
  const hemisphere = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.shadow.camera.layers.enable(skywardLayer);
  let texels = 2048;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(texels);
  sun.shadow.map = shadowMap(texels);
  scene.add(hemisphere, sun, sun.target);
  scene.background = new THREE.Color();
  const direction = new THREE.Vector3();
  const environments = new Map();
  // A map of tiles has no edge: its shadows follow where the camera looks.
  const around = bounds.around, middle = around ? around() : { x: (bounds[0] + bounds[2]) / 2, z: (bounds[1] + bounds[3]) / 2 };
  let drawn;

  /** Keeps the whole shadow map on the ground the camera sees. A small move reuses the last one. */
  function follow(camera) {
    // Seen from above, the middle of the map stands for the ground. Up close it is what lies under the camera.
    const { x, z } = camera.isPerspectiveCamera ? camera.position : middle;
    const shown = around ? [middle.x - 1600, middle.z - 1600, middle.x + 1600, middle.z + 1600] : bounds;
    const floor = Math.max(6, ground(x, z)), area = shadowArea(camera, shown, floor);
    if (drawn && drawn.reach === area.reach && Math.hypot(drawn.x - area.x, drawn.z - area.z) < area.reach * .12) return;
    drawn = area;
    const { reach } = area, frame = sun.shadow.camera;
    // Whole texels, so an edge does not crawl while the area moves.
    const texel = reach * 2 / texels;
    sun.target.position.set(Math.round(area.x / texel) * texel, floor - 6, Math.round(area.z / texel) * texel);
    sun.position.copy(direction).multiplyScalar(sunDistance).add(sun.target.position);
    Object.assign(frame, { left: -reach, right: reach, top: reach, bottom: -reach,
      near: Math.max(10, sunDistance - reach - 160), far: sunDistance + reach + 160 });
    frame.updateProjectionMatrix();
    sun.shadow.bias = -texel * 1.1 / (frame.far - frame.near);
    sun.shadow.normalBias = .02 + texel * .7;
    renderer.shadowMap.needsUpdate = true;
  }

  const next = new THREE.Vector3();
  function apply(time, p, materials, water, sky) {
    // A sun that follows the clock names its mirrored sky by its height; the last few are kept and the oldest freed.
    const key = p.key ?? time;
    if (!environments.has(key)) {
      environments.set(key, { target: environmentLight(renderer, p), turn: p.sun.turn });
      if (environments.size > 6) { const [oldest, { target }] = environments.entries().next().value; target.dispose(); environments.delete(oldest); }
    }
    const environment = environments.get(key);
    scene.environment = environment.target.texture;
    scene.environmentRotation.y = environment.turn - p.sun.turn;
    scene.environmentIntensity = p.sky.reflect;
    // The shadow map is drawn again only when the sun has moved half a degree (two minutes of the clock) or the camera's ground moved.
    next.set(...p.sun.position).normalize();
    if (!drawn || next.angleTo(direction) > sunStep) { direction.copy(next); drawn = undefined; }
    sun.color.set(p.sun.color);
    sun.intensity = p.sun.intensity;
    sun.shadow.intensity = p.shadow ?? 1;
    hemisphere.color.set(p.sky.color);
    hemisphere.groundColor.set(p.sky.ground);
    hemisphere.intensity = p.sky.intensity;
    scene.background.set(p.fog);
    renderer.toneMappingExposure = p.exposure;
    materials.wet.value = p.air.wet;
    for (const material of materials.facades) material.emissiveIntensity = p.lamps ? .62 : 0;
    water.light(p);
    sky.light(p);
  }

  return {
    sun,
    apply,
    follow,
    /** The last step of the frame budget: a shadow map of half the size. */
    lower() {
      texels = 1024;
      sun.shadow.mapSize.setScalar(texels);
      sun.shadow.map?.dispose();
      sun.shadow.map = shadowMap(texels);
      drawn = undefined;
    },
    dispose() {
      sun.shadow.dispose();
      for (const { target } of environments.values()) target.dispose();
    },
  };
}
