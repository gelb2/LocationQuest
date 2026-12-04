import * as THREE from 'three';
import { regionLight } from '../lighting.js';
import './atmosphere.js';
import { environmentLight } from './environment-light.js';
import { shadowArea } from './shadow-area.js';

const sunDistance = 900;

export function mappedLighting(scene, renderer, bounds, compact, ground) {
  const hemisphere = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  const texels = compact ? 1024 : 2048;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(texels);
  scene.add(hemisphere, sun, sun.target);
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(scene.background, 300, 2500);
  const direction = new THREE.Vector3();
  const environments = new Map();
  const middle = { x: (bounds[0] + bounds[2]) / 2, z: (bounds[1] + bounds[3]) / 2 };
  let drawn;

  /** Keeps the whole shadow map on the ground the camera sees. A small move reuses the last one. */
  function follow(camera) {
    // Seen from above, the middle of the map stands for the ground. Up close it is what lies under the camera.
    const { x, z } = camera.isPerspectiveCamera ? camera.position : middle;
    const floor = Math.max(6, ground(x, z)), area = shadowArea(camera, bounds, compact, floor);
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
    sun.shadow.bias = -.00012;
    sun.shadow.normalBias = .06 + texel * .9;
    renderer.shadowMap.needsUpdate = true;
  }

  function apply(dusk, materials, water, sky) {
    const p = regionLight(dusk);
    if (!environments.has(dusk)) environments.set(dusk, environmentLight(p));
    scene.environment = environments.get(dusk);
    scene.environmentIntensity = dusk ? .40 : .46;
    direction.set(...p.sun.position).normalize();
    sun.color.set(p.sun.color);
    sun.intensity = p.sun.intensity;
    hemisphere.color.set(p.sky.color);
    hemisphere.groundColor.set(p.sky.ground);
    hemisphere.intensity = p.sky.intensity;
    scene.background.set(p.fog);
    scene.fog.color.set(p.fog);
    scene.fog.near = dusk ? 85 : 150;
    scene.fog.far = dusk ? 900 : 1500;
    renderer.toneMappingExposure = p.exposure;
    for (const material of materials.facades) material.emissiveIntensity = dusk ? .62 : 0;
    drawn = undefined;
    water.light(p);
    sky.light(p);
  }

  return {
    apply,
    follow,
    dispose() {
      sun.shadow.dispose();
      for (const texture of environments.values()) texture.dispose();
    },
  };
}
