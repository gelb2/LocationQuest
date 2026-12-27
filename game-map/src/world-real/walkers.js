import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { areaIndex } from '../mapped/area-index.js';
import { aside } from '../mapped/aside.js';

const skin = '#c79a7c', hair = '#231d1a', trousers = '#2b3038', shoes = '#d8d6cf';
const clothes = ['#d9d6cc', '#2f3b52', '#8c2f2b', '#4f6b57', '#c2a15a', '#1f2226', '#7c8fa6', '#b7b0a2', '#5a4a6b'];

/** One figure. `swing` turns a limb about its joint, `paint` marks the clothes that take the colour of the person. */
function figure() {
  const part = (shape, [width, height, depth], [x, y, z], hex, { swing = 0, joint = 0, paint = 0 } = {}) => {
    const geometry = shape.clone().scale(width, height, depth).translate(x, y, z);
    const count = geometry.attributes.position.count, tone = new THREE.Color(hex).toArray();
    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => tone).flat(), 3));
    geometry.setAttribute('limb', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [swing, joint, paint]).flat(), 3));
    return geometry;
  };
  const limb = new THREE.CylinderGeometry(.5, .36, 1, 6, 1, true), ball = new THREE.SphereGeometry(.5, 8, 5), small = new THREE.SphereGeometry(.5, 5, 3);
  const body = new THREE.LatheGeometry([[0, -.5], [.46, -.5], [.48, -.2], [.42, 0], [.5, .34], [.34, .46], [0, .5]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
  return mergeGeometries([
    ...[-1, 1].flatMap(side => [
      part(limb, [.17, .80, .16], [0, .45, side * .09], trousers, { swing: side * .55, joint: .84 }), part(small, [.27, .10, .11], [.04, .05, side * .09], shoes, { swing: side * .55, joint: .84 }),
      part(limb, [.11, .58, .11], [0, 1.12, side * .235], '#fff', { swing: -side * .45, joint: 1.38, paint: 1 }), part(small, [.09, .10, .08], [0, .81, side * .235], skin, { swing: -side * .45, joint: 1.38 })]),
    part(body, [.25, .62, .40], [0, 1.13, 0], '#fff', { paint: 1 }), part(limb, [.10, .12, .10], [0, 1.46, 0], skin), part(ball, [.20, .24, .18], [.015, 1.60, 0], skin), part(ball, [.21, .20, .20], [-.018, 1.645, 0], hair)]);
}

// 2026-12-28부터 지도는 걷는 사람을 세우지 않는다. 이 파일을 부르는 자리가 없어 빌드에 들어가지 않는다.
// 다시 세우려면 shared/draw-rules.js에 종류를 더하고 LOD, 임포스터, 끝, 가림을 갖춘다.
/** People on the footways. They are dressing and do not show how busy a street is. */
/** `avoid` 는 전투를 켠 지도가 준다: 탱크가 다가오면 물러설 자리를 답한다(battle/street-avoid.js). */
export function makeWalkers(group, data, ground, pavilion, terrain = ground, avoid) {
  const footway = areaIndex(data.street.roadSurfaces.filter(shape => shape.role === 'sidewalk')), walks = [];
  for (const road of data.mobility.roads) for (const { path, widthM } of road.middles ?? []) for (const side of [-1, 1]) {
    const line = aside(path, side * (widthM / 2 + 1)), marks = [0];
    if (line.filter(([x, z]) => footway(x, z)).length < line.length * .8) continue;
    line.slice(1).forEach(([x, z], index) => marks.push(marks[index] + Math.hypot(x - line[index][0], z - line[index][1])));
    if (marks.at(-1) > 22) walks.push({ line, marks, length: marks.at(-1) });
  }
  const people = walks.flatMap((walk, index) => Array.from({ length: Math.ceil(walk.length / 60) }, (_, one) => ({ walk, start: one * 41 + index * 17 % 60, speed: 1.05 + (index + one) % 5 * .09, wide: ((index * 3 + one) % 5 - 2) * .16 })));
  if (pavilion) {
    const [x, z] = pavilion.point;
    const line = Array.from({ length: 41 }, (_, i) => {
      const a = i * Math.PI / 20;
      return [x + 9.1 * Math.cos(a), z + 9.1 * Math.sin(a)];
    });
    const step = 18.2 * Math.sin(Math.PI / 40);
    const loop = { line, marks: line.map((_, i) => i * step), length: 40 * step, loop: true, plaza: true };
    const east = { line: [[x + 11, z + 5], [x + 22, z + 5]], marks: [0, 11], length: 11, plaza: true };
    for (const wide of [-.4, .4]) {
      for (const start of [0, 17, 38]) people.push({ walk: loop, start, speed: 1.1, wide });
      for (const start of [1, 12]) people.push({ walk: east, start, speed: .94, wide: 1.1 + wide });
    }
  }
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
  mesh.name = 'Walkers';
  mesh.layers.set(1);
  group.add(mesh);
  let placed = false;
  return (seconds, camera) => {
    mesh.visible = camera.isPerspectiveCamera && !camera.userData.mapHigh;
    if (!mesh.visible) return;
    time.value = seconds;
    people.forEach(({ walk: { line, marks, length, loop, plaza }, start, speed, wide }, index) => {
      // People too far away to be seen walking stand still.
      const { array } = mesh.instanceMatrix, row = index * 16;
      if (placed && Math.hypot(array[row + 12] - camera.position.x, array[row + 14] - camera.position.z) > 150) return;
      // Back and forth along one stretch.
      const round = (start + seconds * speed) % (loop ? length : length * 2), at = round < length ? round : length * 2 - round, way = round < length ? 1 : -1;
      const part = Math.max(1, marks.findIndex(mark => mark >= at)), [[ax, az], [bx, bz]] = [line[part - 1], line[part]], span = marks[part] - marks[part - 1] || 1;
      const t = (at - marks[part - 1]) / span, dx = (bx - ax) / span, dz = (bz - az) / span; let x = ax + (bx - ax) * t - dz * wide * way, z = az + (bz - az) * t + dx * wide * way;
      const aside = avoid?.(x, z);
      if (aside) [x, z] = aside;
      model.position.set(x, plaza ? terrain(x, z) + .15 : ground(x, z), z);
      model.rotation.y = aside ? aside[2] : -Math.atan2(dz * way, dx * way);
      model.scale.setScalar(.92 + index % 7 * .022);
      model.updateMatrix();
      mesh.setMatrixAt(index, model.matrix);
    });
    placed = true;
    mesh.computeBoundingSphere();
    mesh.instanceMatrix.needsUpdate = true;
  };
}
