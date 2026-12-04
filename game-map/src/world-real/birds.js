import * as THREE from 'three';
import { isBrook } from '../mapped/water-level.js';

/** White herons circling over the river. The wings beat in the vertex shader, so each bird is one instance. */
export function makeBirds(group, { surface, elevation: { waterY } }, compact) {
  const river = surface.water.filter(water => !isBrook(water));
  if (!river.length) return () => {};
  const count = compact ? 6 : 16, spots = river.flatMap(shape => shape.ring).filter((_, index, all) => index % Math.ceil(all.length / 5) === 0);
  const geometry = new THREE.BufferGeometry();
  // Body, neck and two wings of two panels each. The second attribute is how far out on the wing a vertex sits.
  const vertices = [], beat = [], normals = [];
  const triangle = (points, lifts) => {
    for (const order of [[0, 1, 2], [0, 2, 1]]) for (const index of order) {
      vertices.push(...points[index]);
      beat.push(lifts[index]);
      normals.push(0, 1, 0);
    }
  };
  triangle([[.72, .02, 0], [-.55, 0, .09], [-.55, 0, -.09]], [0, 0, 0]);
  triangle([[.5, .05, 0], [.1, -.12, 0], [-.5, .02, 0]], [0, 0, 0]);
  for (const side of [1, -1]) {
    triangle([[.22, 0, 0], [-.22, 0, 0], [.16, 0, .55 * side]], [0, 0, .55]);
    triangle([[-.22, 0, 0], [-.16, 0, .6 * side], [.16, 0, .55 * side]], [0, .6, .55]);
    triangle([[.16, 0, .55 * side], [-.16, 0, .6 * side], [-.12, 0, 1.15 * side]], [.55, .6, 1.5]);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('beat', new THREE.Float32BufferAttribute(beat, 1));
  const material = new THREE.MeshLambertMaterial({ color: '#fbfaf4', emissive: '#6f7478' }), time = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.wingTime = time;
    shader.vertexShader = 'attribute float beat; uniform float wingTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float wingPhase = wingTime * 7.5 + float(gl_InstanceID) * 2.1;
      transformed.y += beat * (.16 + .42 * sin(wingPhase)) * step(-.35, sin(wingTime * .5 + float(gl_InstanceID)));
    `);
  };
  const mesh = new THREE.InstancedMesh(geometry, material, count), model = new THREE.Object3D();
  mesh.name = 'Herons';
  mesh.frustumCulled = false;
  group.add(mesh);
  return seconds => {
    time.value = seconds;
    for (let index = 0; index < count; index++) {
      const [x, z] = spots[index % spots.length], radius = 26 + index * 7 % 34, turn = seconds * (3.6 / radius) + index * 1.9, way = index % 2 ? 1 : -1;
      model.position.set(x + Math.cos(turn) * radius * 1.5, waterY + 9 + index * 5 % 17 + Math.sin(turn * 2 + index) * 2, z + Math.sin(turn) * way * radius);
      model.rotation.set(way * .18, Math.atan2(-Math.cos(turn) * way * radius, -Math.sin(turn) * radius * 1.5), 0, 'YXZ');
      model.scale.setScalar(1.15);
      model.updateMatrix();
      mesh.setMatrixAt(index, model.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}
