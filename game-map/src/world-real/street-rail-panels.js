// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 길가 울타리와 중앙분리대의 난간. 가까이에서는 칸마다 같은 모형 하나를 세우고, 멀리서는 곧은 칸 여럿을 가는 상자 한둘로 잇는다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from './detail-range/boxes.js';
import { painted } from './detail-range/look.js';
import { shaped } from './scenery.js';

const place = new THREE.Matrix4();
/** 두 끝 [x, y, z] 사이에 길이 1m인 모형을 늘여 세운다. 기둥은 곧게 서고 띠는 땅을 따라 기운다. */
function between([ax, ay, az], [bx, by, bz]) {
  const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz) || 1;
  return place.set(dx, 0, -dz / length, ax, by - ay, 1, 0, ay, dz, 0, dx / length, az, 0, 0, 0, 1);
}

/** 멀리서 상자 하나로 잇는 칸의 수와, 곧다고 보는 어긋남(m). */
const most = 5, bent = .06;
function runsOf(panels) {
  const runs = [];
  let first = 0;
  const straight = last => {
    const [a] = panels[first], [, b] = panels[last];
    for (let i = first; i < last; i++) {
      const joint = panels[i][1], next = panels[i + 1][0], part = (i + 1 - first) / (last + 1 - first);
      if (joint !== next || joint.some((value, axis) => Math.abs(a[axis] + (b[axis] - a[axis]) * part - value) > bent)) return false;
    }
    return true;
  };
  for (let last = 1; last <= panels.length; last++) if (last === panels.length || last - first >= most || !straight(last)) { runs.push([panels[first][0], panels[last - 1][1]]); first = last; }
  return runs;
}

function stand(group, geometry, material, ends, userData) {
  const mesh = new THREE.InstancedMesh(geometry, material, ends.length);
  ends.forEach(([a, b], index) => mesh.setMatrixAt(index, between(a, b)));
  mesh.name = 'Guard fences';
  Object.assign(mesh.userData, userData);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

/** `panels` 는 칸의 두 끝 [[x, y, z], [x, y, z]] 의 목록이다. 이어진 칸은 같은 점을 나눠 가진다. `model` 은 칸 하나의 모형, `far` 는 이은 칸의 상자들이다. */
export function standRails(group, { model, far }, material, panels) {
  if (!panels.length) return;
  stand(group, model(), material, panels, { panel: true });
  stand(group, model(), material, runsOf(panels), { far, only: true });
}

const steel = '#53645d', rail = { rough: .52, metal: .44 }, spacing = 2.6;
const bar = (width, height, depth, x, y, hex, finish) => painted(new THREE.BoxGeometry(width, height, depth).translate(x, y, 0), hex, finish);
/** 차로 사이의 난간 한 칸: 두 줄의 봉, 한쪽 끝의 기둥과 노란 머리. */
const median = {
  model: shaped(() => mergeGeometries([bar(1, .055, .056, .5, .3475, steel, rail), bar(1, .055, .056, .5, .6475, steel, rail), bar(.094 / spacing, .81, .094, 0, .405, steel, rail), bar(.098 / spacing, .12, .098, 0, .76, '#e0a52c', { rough: .78 })])),
  far: { middle: true, lod: [box([1, .055, .056], [.5, .3475, 0], steel, rail), box([1, .055, .056], [.5, .6475, 0], steel, rail)], impostor: [box([1, .06, .06], [.5, .6475, 0], steel, rail)] },
};

/** 길 가운데의 선을 2.6m마다 나눈다. 크게 꺾이는 곳에서는 거기서 끊는다. */
function spacedPoints(line) {
  const points = [line[0]];
  let left = spacing;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], length = Math.hypot(bx - ax, bz - az);
    let at = left;
    for (; at < length - .05; at += spacing) points.push([ax + (bx - ax) * at / length, az + (bz - az) * at / length]);
    left = at - length;
    const [cx, cz] = line[i + 1] ?? [bx, bz], next = Math.hypot(cx - bx, cz - bz);
    if (!next || length && (bx - ax) * (cx - bx) + (bz - az) * (cz - bz) < .94 * length * next) { if (Math.hypot(points.at(-1)[0] - bx, points.at(-1)[1] - bz) > .05) points.push([bx, bz]); left = spacing; }
  }
  return points;
}
/** 중앙분리대의 난간. 칸의 가운데가 `inside` 에 들고 어디도 `water` 위에 걸치지 않는 것만 세운다. */
export function standMedians(group, lines, ground, inside, water, material) {
  const panels = [];
  for (const line of lines) {
    const points = spacedPoints(line), known = new Map();
    const at = index => { if (!known.has(index)) { const [x, z] = points[index]; known.set(index, [x, ground(x, z), z]); } return known.get(index); };
    for (let i = 1; i < points.length; i++) {
      const middle = [0, 1].map(axis => (points[i - 1][axis] + points[i][axis]) / 2);
      if (inside(...middle) && ![points[i - 1], middle, points[i]].some(point => water(...point))) panels.push([at(i - 1), at(i)]);
    }
  }
  standRails(group, median, material, panels);
}
