// 정본: [걷는 사람](../../../design/GRAPHICS-RENDERING-CANON.md#걷는-사람)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { areaIndex } from '../mapped/area-index.js';
import { aside } from '../mapped/aside.js';
import { walkLines } from '../mapped/walk-lines.js';
import { detailLayer } from './detail-range.js';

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

const reach = 180, fade = 12, turnRoom = .8;
const middleOf = (from, to, share) => from + (to - from) * share;

/** 선을 [x, y, z, 처음부터 잰 거리]의 숫자 배열로 바꾼다. 높이를 미리 재 두어 매 프레임 지면을 묻지 않는다. */
function walkOf(line, ground, { loop = false, plaza = false, room = 1.2 } = {}) {
  const points = new Float32Array(line.length * 4);
  let length = 0, west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
  line.forEach(([x, z], i) => {
    if (i) length += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]);
    points.set([x, ground(x, z), z, length], i * 4);
    west = Math.min(west, x); east = Math.max(east, x); north = Math.min(north, z); south = Math.max(south, z);
  });
  return { points, length, loop, plaza, room, west, north, east, south, people: [] };
}

/** 한 조각의 걷는 길과 사람. 사람은 꾸밈이고 그 거리의 유동 인구를 나타내지 않는다. */
export function* walkSteps(data, ground, { pavilion, terrain = ground, streets = false, blocked } = {}) {
  const walks = [];
  if (streets) {
    const lines = yield* walkLines(data, blocked);
    for (const [index, { line, room }] of lines.entries()) {
      const walk = walkOf(line, ground, { room });
      const count = Math.max(1, Math.round(walk.length / 14));
      for (let one = 0; one < count; one++) {
        const seed = (index * 7919 + one * 104729 + 17) % 9973, start = (one + seed % 89 / 89) * walk.length * 2 / count, speed = 1 + seed % 11 * .045;
        // 오른쪽으로 걸어 마주 오는 사람과 겹치지 않는다. 넓은 보도에서는 셋에 하나가 둘이 나란히 걷는다.
        const wide = Math.min(room, .15 + seed % 7 * .15);
        walk.people.push({ start, speed, wide, seed });
        if (seed % 3 === 0 && room >= .7) walk.people.push({ start: start + .12, speed, wide: wide >= .65 ? wide - .62 : wide + .62, seed: seed + 5 });
      }
      walks.push(walk);
      if (index % 16 === 15) yield;
    }
  } else {
    const footway = areaIndex(data.street.roadSurfaces.filter(shape => shape.role === 'sidewalk'));
    let index = 0;
    for (const road of data.mobility.roads) for (const { path, widthM } of road.middles ?? []) for (const side of [-1, 1]) {
      const line = aside(path, side * (widthM / 2 + 1));
      if (line.filter(([x, z]) => footway(x, z)).length < line.length * .8) continue;
      const walk = walkOf(line, ground);
      if (walk.length <= 22) continue;
      for (let one = 0; one < Math.ceil(walk.length / 60); one++) walk.people.push({ start: one * 41 + index * 17 % 60, speed: 1.05 + (index + one) % 5 * .09, wide: ((index * 3 + one) % 5 - 2) * .16, seed: index * 3 + one });
      walks.push(walk);
      index++;
    }
  }
  if (pavilion) {
    const [x, z] = pavilion.point, floor = (u, v) => terrain(u, v) + .15;
    const loop = walkOf(Array.from({ length: 41 }, (_, i) => [x + 9.1 * Math.cos(i * Math.PI / 20), z + 9.1 * Math.sin(i * Math.PI / 20)]), floor, { loop: true, plaza: true });
    const east = walkOf([[x + 11, z + 5], [x + 16.5, z + 5], [x + 22, z + 5]], floor, { plaza: true });
    for (const wide of [-.4, .4]) {
      for (const start of [0, 17, 38]) loop.people.push({ start, speed: 1.1, wide, seed: start + (wide > 0) });
      for (const start of [1, 12]) east.people.push({ start, speed: .94, wide: 1.1 + wide, seed: start + 3 + (wide > 0) });
    }
    walks.push(loop, east);
  }
  return walks;
}

/** 지도 전체의 걷는 사람을 한 묶음으로 그린다. 눈에서 180m 안이고 화면의 좌우에 드는 사람만 앞자리에 모아, 그 수만큼만 올리고 그린다.
 * 2026-12-25에 서울 762조각의 사람 334,478명을 놓아 세면 180m 원 안의 가장 많은 수는 305명이다. 걸어 옮겨 갈 몫을 더해 자리를 잡았다. */
export function makeCrowd(capacity = 384) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), time = { value: 0 };
  material.name = 'Walkers';
  material.onBeforeCompile = shader => {
    shader.uniforms.stepTime = time;
    shader.vertexShader = 'attribute vec3 limb; attribute float gait; uniform float stepTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float stride = limb.x * sin(stepTime * 6.2 + gait);
      vec2 hung = vec2(transformed.x, transformed.y - limb.y);
      if (limb.x != 0.) transformed.xy = vec2(hung.x * cos(stride) - hung.y * sin(stride), hung.x * sin(stride) + hung.y * cos(stride) + limb.y);`)
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(color.rgb, instanceColor.rgb, limb.z);\n#endif');
  };
  const geometry = figure(), mesh = new THREE.InstancedMesh(geometry, material, capacity);
  const gait = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1), tints = clothes.map(hex => new THREE.Color(hex));
  geometry.setAttribute('gait', gait);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  // 앞자리에서 쓴 만큼만 올린다. 범위 객체는 처음에 하나씩 만들어 계속 쓴다.
  const sent = [mesh.instanceMatrix, mesh.instanceColor, gait].map(attribute => { attribute.setUsage(THREE.DynamicDrawUsage); return { attribute, range: { start: 0, count: 0 } }; });
  const places = mesh.instanceMatrix.array, colors = mesh.instanceColor.array;
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.name = 'Walkers';
  mesh.layers.set(detailLayer);
  const parts = [], sight = new THREE.Frustum(), view = new THREE.Matrix4(), moved = new Float64Array(3);
  let count = 0;

  function stand({ points, length, loop }, person, part, seconds, eye) {
    const { ground, avoid, x: ox, z: oz } = part, { start, speed, wide, seed } = person;
    const round = (start + seconds * speed) % (loop ? length : length * 2), back = !loop && round >= length, at = back ? length * 2 - round : round;
    let low = 1, high = points.length / 4 - 1;
    while (low < high) { const half = low + high >> 1; if (points[half * 4 + 3] >= at) high = half; else low = half + 1; }
    const b = low * 4, a = b - 4, span = points[b + 3] - points[a + 3] || 1, share = (at - points[a + 3]) / span;
    const dx = (points[b] - points[a]) / span, dz = (points[b + 2] - points[a + 2]) / span;
    // 길 끝에서는 0.8m 안에서 반 바퀴를 돌아 반대쪽 보행선으로 옮긴다.
    let way = back ? -1 : 1, heading = Math.atan2(dz * way, dx * way);
    if (!loop && length > turnRoom * 4) {
      const past = round < turnRoom ? round : round > length * 2 - turnRoom ? round - length * 2 : Math.abs(round - length) < turnRoom ? round - length : undefined;
      if (past !== undefined) { way *= Math.abs(past) / turnRoom; heading -= (past < 0 ? past + turnRoom : past - turnRoom) / turnRoom * Math.PI / 2; }
    }
    let x = middleOf(points[a], points[b], share) - dz * wide * way, y = middleOf(points[a + 1], points[b + 1], share), z = middleOf(points[a + 2], points[b + 2], share) + dx * wide * way;
    if (avoid?.(x, z, moved)) {
      if (moved[0] > 1e5) return;
      x = moved[0]; z = moved[1]; heading = -moved[2]; y = ground(x, z);
    }
    x += ox; z += oz;
    // Math.hypot은 부를 때마다 메모리를 쓴다.
    const ex = x - eye.x, ey = y - eye.y, ez = z - eye.z, away = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (away >= reach || count >= capacity) return;
    // 위아래로 벗어난 사람은 강 반사에 들 수 있어 남긴다.
    for (let k = 0; k < 2; k++) { const { normal: n, constant } = sight.planes[k]; if (n.x * x + n.y * y + n.z * z + constant < -2) return; }
    const size = (.92 + seed % 7 * .022) * Math.min(1, (reach - away) / fade), c = Math.cos(heading) * size, s = Math.sin(heading) * size, row = count * 16;
    places[row] = c; places[row + 1] = 0; places[row + 2] = s; places[row + 3] = 0;
    places[row + 4] = 0; places[row + 5] = size; places[row + 6] = 0; places[row + 7] = 0;
    places[row + 8] = -s; places[row + 9] = 0; places[row + 10] = c; places[row + 11] = 0;
    places[row + 12] = x; places[row + 13] = y; places[row + 14] = z; places[row + 15] = 1;
    const tint = tints[seed * 7 % tints.length];
    colors[count * 3] = tint.r; colors[count * 3 + 1] = tint.g; colors[count * 3 + 2] = tint.b;
    gait.array[count++] = seed * 1.7 % 6.283;
  }

  return {
    mesh,
    /** `avoid(x, z, out)`는 비켜설 자리와 방향을 `out`에 적고 참을 돌려준다. 자리가 1e5m를 넘으면 그 사람을 그리지 않는다. */
    add(key, [x, z], walks, ground, avoid) { parts.push({ key, x, z, walks, ground, avoid }); },
    remove(key) { const at = parts.findIndex(part => part.key === key); if (at >= 0) parts.splice(at, 1); },
    update(seconds, camera) {
      count = 0;
      if (camera.isPerspectiveCamera) {
        time.value = seconds;
        camera.updateMatrixWorld();
        sight.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const eye = camera.position;
        for (let p = 0; p < parts.length; p++) {
          const part = parts[p], x = eye.x - part.x, z = eye.z - part.z, { walks } = part;
          for (let i = 0; i < walks.length; i++) {
            const walk = walks[i], { people } = walk;
            if (walk.west - x > reach || x - walk.east > reach || walk.north - z > reach || z - walk.south > reach) continue;
            for (let k = 0; k < people.length; k++) stand(walk, people[k], part, seconds, eye);
          }
        }
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (!count) return;
      for (let i = 0; i < sent.length; i++) {
        const { attribute, range } = sent[i];
        range.start = 0; range.count = count * attribute.itemSize;
        attribute.updateRanges.length = 0;
        attribute.updateRanges.push(range);
        attribute.needsUpdate = true;
      }
    },
    counts: () => ({ drawn: count, capacity, people: parts.reduce((sum, { walks }) => sum + walks.reduce((all, { people }) => all + people.length, 0), 0) }),
    dispose() { parts.length = 0; mesh.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose(); },
  };
}

/** 구역 하나만 여는 지도의 걷는 사람. */
export function makeWalkers(group, data, ground, pavilion, terrain = ground) {
  const steps = walkSteps(data, ground, { pavilion, terrain });
  let made = steps.next();
  while (!made.done) made = steps.next();
  const people = made.value.reduce((sum, walk) => sum + walk.people.length, 0);
  if (!people) return () => {};
  const crowd = makeCrowd(people);
  crowd.add(group, [0, 0], made.value, ground);
  group.add(crowd.mesh);
  return crowd.update;
}
