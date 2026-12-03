import * as THREE from 'three';

export function streetReflection(renderer, buildings, skyMesh, plan, glass, compact) {
  const target = new THREE.WebGLCubeRenderTarget(compact ? 64 : 128);
  const rig = new THREE.CubeCamera(.4, 430, target);
  const { west } = plan.sides;
  rig.position.fromArray(west.at(west.length * .62, plan.floor + 10, .8));

  const scene = new THREE.Scene();
  const sky = skyMesh.clone();
  sky.position.copy(rig.position);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(850, 850), new THREE.MeshBasicMaterial());
  floor.rotation.x = -Math.PI * .5;
  floor.position.set(rig.position.x, plan.floor - .6, rig.position.z);
  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  scene.add(buildings.clone(), sky, floor, ambient, sun);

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
      glass.envMapIntensity = dusk ? .77 : 1.1;
      pending = true;
    },
    update(camera) {
      if (!pending || !camera.isPerspectiveCamera || camera.position.distanceToSquared(rig.position) > 210 ** 2) return;
      rig.update(renderer, scene);
      if (!glass.envMap) {
        glass.envMap = target.texture;
        glass.needsUpdate = true;
      }
      pending = false;
    },
    dispose() {
      glass.envMap = null;
      target.dispose();
      floor.material.dispose();
      floor.geometry.dispose();
    },
  };
}
