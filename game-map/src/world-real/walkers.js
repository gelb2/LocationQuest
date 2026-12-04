import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { areaIndex } from '../mapped/area-index.js';
import { aside } from '../mapped/aside.js';

const skin = '#c79a7c', hair = '#231d1a', trousers = '#2b3038', shoes = '#d8d6cf';
const clothes = ['#d9d6cc', '#2f3b52', '#8c2f2b', '#4f6b57', '#c2a15a', '#1f2226', '#7c8fa6', '#b7b0a2', '#5a4a6b'];

/** One figure. `swing` turns a limb about its joint, `paint` marks the clothes that take the colour of the person. */
function figure() {
  const part = (width, height, depth, x, y, z, hex, { swing = 0, joint = 0, paint = 0, round } = {}) => {
    const geometry = (round ? new THREE.IcosahedronGeometry(.5, 1) : new THREE.BoxGeometry(1, 1, 1).toNonIndexed()).scale(width, height, depth).translate(x, y, z);
    const count = geometry.attributes.position.count, tone = new THREE.Color(hex).toArray();
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => tone).flat(), 3));
    geometry.setAttribute('limb', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [swing, joint, paint]).flat(), 3));
    return geometry;
  };
  return mergeGeometries([
    ...[-1, 1].flatMap(side => [
      part(.15, .76, .13, 0, .44, side * .09, trousers, { swing: side * .55, joint: .82 }), part(.26, .08, .11, .04, .05, side * .09, shoes, { swing: side * .55, joint: .82 }),
      part(.10, .56, .09, 0, 1.12, side * .25, '#fff', { swing: -side * .45, joint: 1.38, paint: 1 }), part(.08, .10, .07, 0, .80, side * .25, skin, { swing: -side * .45, joint: 1.38 })]),
    part(.21, .60, .36, 0, 1.10, 0, '#fff', { paint: 1 }), part(.09, .10, .10, 0, 1.45, 0, skin), part(.19, .24, .17, .01, 1.58, 0, skin, { round: true }), part(.22, .19, .20, -.02, 1.645, 0, hair, { round: true })]);
}

/** People on the footways. They are dressing and do not show how busy a street is. */
export function makeWalkers(group, data, ground, compact) {
  const footway = areaIndex(data.street.roadSurfaces.filter(shape => shape.role === 'sidewalk')), walks = [];
  for (const road of data.mobility.roads) for (const { path, widthM } of road.middles ?? []) for (const side of [-1, 1]) {
    const line = aside(path, side * (widthM / 2 + 1)), marks = [0];
    if (line.filter(([x, z]) => footway(x, z)).length < line.length * .8) continue;
    line.slice(1).forEach(([x, z], index) => marks.push(marks[index] + Math.hypot(x - line[index][0], z - line[index][1])));
    if (marks.at(-1) > 22) walks.push({ line, marks, length: marks.at(-1) });
  }
  const people = walks.flatMap((walk, index) => Array.from({ length: Math.ceil(walk.length / (compact ? 130 : 60)) }, (_, one) => ({ walk, start: one * 41 + index * 17 % 60, speed: 1.05 + (index + one) % 5 * .09, wide: ((index * 3 + one) % 5 - 2) * .16 })));
  if (!people.length) return () => {};
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), time = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.stepTime = time;
    shader.vertexShader = 'attribute vec3 limb; uniform float stepTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float stride = limb.x * sin(stepTime * 6.2 + float(gl_InstanceID) * 1.7);
      vec2 hung = vec2(transformed.x, transformed.y - limb.y);
      if (limb.x != 0.) transformed.xy = vec2(hung.x * cos(stride) - hung.y * sin(stride), hung.x * sin(stride) + hung.y * cos(stride) + limb.y);`)
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(color.rgb, instanceColor.rgb, limb.z);\n#endif');
  };
  const mesh = new THREE.InstancedMesh(figure(), material, people.length), model = new THREE.Object3D(), tint = new THREE.Color();
  people.forEach((_, index) => mesh.setColorAt(index, tint.set(clothes[index * 7 % clothes.length])));
  mesh.frustumCulled = false;
  mesh.name = 'Walkers';
  mesh.layers.set(1);
  group.add(mesh);
  let placed = false;
  return (seconds, camera) => {
    mesh.visible = camera.isPerspectiveCamera;
    if (!mesh.visible) return;
    time.value = seconds;
    people.forEach(({ walk: { line, marks, length }, start, speed, wide }, index) => {
      // People too far away to be seen walking stand still.
      const { array } = mesh.instanceMatrix, row = index * 16;
      if (placed && Math.hypot(array[row + 12] - camera.position.x, array[row + 14] - camera.position.z) > 150) return;
      // Back and forth along one stretch.
      const round = (start + seconds * speed) % (length * 2), at = round < length ? round : length * 2 - round, way = round < length ? 1 : -1;
      const part = Math.max(1, marks.findIndex(mark => mark >= at)), [[ax, az], [bx, bz]] = [line[part - 1], line[part]], span = marks[part] - marks[part - 1] || 1;
      const t = (at - marks[part - 1]) / span, dx = (bx - ax) / span, dz = (bz - az) / span, x = ax + (bx - ax) * t - dz * wide * way, z = az + (bz - az) * t + dx * wide * way;
      model.position.set(x, ground(x, z), z);
      model.rotation.y = -Math.atan2(dz * way, dx * way);
      model.scale.setScalar(.92 + index % 7 * .022);
      model.updateMatrix();
      mesh.setMatrixAt(index, model.matrix);
    });
    placed = true;
    mesh.instanceMatrix.needsUpdate = true;
  };
}
