import * as THREE from 'three';
import { skywardLayer } from '../detail-range.js';

export function streetReflection(renderer, surroundings, skyMesh, { point, groundY, glazing }) {
  const position = new THREE.Vector3(...point);
  const screen = new THREE.Vector3();
  let rig;

  const scene = new THREE.Scene();
  const sky = skyMesh.clone();
  sky.position.copy(position);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(850, 850), new THREE.MeshBasicMaterial());
  floor.rotation.x = -Math.PI * .5;
  floor.position.set(position.x, groundY, position.z);
  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  scene.add(...surroundings.map(group => group.clone()), sky, floor, ambient, sun);

  let pending = true;
  return {
    light(profile, dusk) {
      ambient.color.set(profile.sky.color);
      ambient.groundColor.set(profile.sky.ground);
      ambient.intensity = dusk ? 1.2 : 1.75;
      sun.position.set(...profile.sun.position);
      sun.color.set(profile.sun.color);
      sun.intensity = dusk ? 1.15 : 2.2;
      floor.material.color.set(dusk ? '#4b4b4d' : '#89867b');
      for (const material of glazing) material.envMapIntensity = dusk ? 1 : 2.1;
      pending = true;
    },
    distance(camera) {
      if (!pending) return Infinity;
      const distance = camera.position.distanceToSquared(position);
      if (distance > 210 ** 2) return Infinity;
      screen.copy(position).project(camera);
      return screen.z >= -1 && screen.z <= 1 && Math.abs(screen.x) <= 1.3 && Math.abs(screen.y) <= 1.3
        ? distance : Infinity;
    },
    capture() {
      if (!rig) {
        const target = new THREE.WebGLCubeRenderTarget(128);
        rig = new THREE.CubeCamera(.4, 430, target);
        for (const side of rig.children) side.layers.enable(skywardLayer);
        rig.position.copy(position);
      }
      rig.update(renderer, scene);
      for (const material of glazing) {
        if (material.envMap) continue;
        material.envMap = rig.renderTarget.texture;
        material.needsUpdate = true;
      }
      pending = false;
    },
    dispose() {
      for (const material of glazing) material.envMap = null;
      rig?.renderTarget.dispose();
      floor.material.dispose();
      floor.geometry.dispose();
    },
  };
}

export function updateStreetReflections(probes, camera) {
  if (!probes.length || !camera.isPerspectiveCamera) return false;
  camera.updateMatrixWorld();
  let nearest, distance = Infinity;
  for (const probe of probes) {
    const candidate = probe.distance(camera);
    if (candidate >= distance) continue;
    nearest = probe;
    distance = candidate;
  }
  if (!nearest) return false;
  nearest.capture();
  return true;
}
