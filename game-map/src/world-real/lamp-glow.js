import * as THREE from 'three';

// Light the lamps throw at dusk: a pool on the road and a halo at each head. Two draws for the whole map and no light sources.
function radial(stops) {
  const size = 64, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d'), glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, level] of stops) glow.addColorStop(at, `rgb(${level},${level},${level})`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function makeLampGlow(group, lamps, ground, shelters = []) {
  const shared = { color: '#ffc27a', blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 };
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ name: 'Lamp pools', ...shared, map: radial([[0, 104], [.22, 62], [.5, 22], [.8, 5], [1, 0]]) }), lamps.length + shelters.length);
  const halos = new THREE.Points(new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ name: 'Lamp halos', ...shared, map: radial([[0, 255], [.12, 170], [.4, 34], [1, 0]]), size: 3.6, opacity: .8 }));
  const model = new THREE.Object3D(), heads = [];
  const pool = (index, px, pz, reach) => {
    // The pool lies along the slope of the road, so it does not sink into it.
    const rise = [ground(px + 4, pz) - ground(px - 4, pz), ground(px, pz + 4) - ground(px, pz - 4)];
    model.position.set(px, ground(px, pz) + .12, pz);
    model.rotation.set(Math.atan2(rise[1], 8), 0, Math.atan2(rise[0], 8));
    model.scale.set(reach, 1, reach);
    model.updateMatrix();
    pools.setMatrixAt(index, model.matrix);
  };
  lamps.forEach(({ point: [x, z], toRoad: [dx, dz], heightM = 7 }, index) => {
    pool(index, x + dx * 2.2, z + dz * 2.2, heightM * 2.5);
    heads.push(x + dx * 1.75, ground(x, z) + heightM * .975, z + dz * 1.75);
  });
  shelters.forEach(({ point: [x, z], toRoad: [dx, dz] }, index) => pool(lamps.length + index, x - dx, z - dz, 8));
  halos.geometry.setAttribute('position', new THREE.Float32BufferAttribute(heads, 3));
  halos.onBeforeRender = (renderer, scene, camera) => { halos.material.size = camera.isPerspectiveCamera ? 3.6 : 2.4; };
  pools.name = 'Lamp pools';
  halos.name = 'Lamp halos';
  pools.visible = halos.visible = false;
  group.add(pools, halos);
  return glow => {
    pools.visible = halos.visible = glow > 0;
    pools.material.opacity = glow;
    halos.material.opacity = glow * .8;
  };
}
