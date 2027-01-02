import { drain } from './steps.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { areaIndex } from '../mapped/area-index.js';
import { box } from './detail-range/boxes.js';
import { fixturePaint, glows, painted } from './detail-range/look.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { makeLampGlow } from './lamp-glow.js';
import { wallSteps } from './street-walls.js';
import { crossingPaint } from './road-marks.js';
import { shaped } from './scenery.js';
import { standRails } from './street-rail-panels.js';

const post = { rough: .5, metal: .4 }, dark = '#6f7a78', red = '#d8352c', green = '#25b35c';
const bar = (width, height, depth, x, y, z, hex = dark, finish = post) => painted(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), hex, finish);
const stem = (top, low, height, sides) => painted(new THREE.CylinderGeometry(top, low, height, sides).translate(0, height / 2, 0), dark, post);
/** 신호등의 불: 차가 보는 것과, `walk` 를 주면 사람이 보는 것. 켜지는 것은 신호의 시계가 정한다(detail-range/look.js). */
const signalLight = (slot, hex, glow, walk) => [bar(.38, .24, .24, 0, 5.7, 3.12 + slot * .38, hex, { rough: 1, glow }), ...walk ? [bar(.34, .22, .2, 0, 3.1 - (slot ? .4 : 0), .22, hex, { rough: 1, glow: walk })] : []];
const yellowLens = '#f0a428';

/** 가로등은 기둥, 팔, 등이 한 도형이고 신호등은 기둥과 두 불이 한 도형이다. 색과 빛은 꼭짓점에 있어 드로우콜이 하나씩이다. */
const lampModel = shaped(() => mergeGeometries([stem(.06, .11, 1, 7), bar(.07, .012, 1.9, 0, .985, .9), bar(.26, .014, .62, 0, .975, 1.75, '#e9e6d8', { rough: 1, glow: glows.lamp })]));
const signalModel = shaped(() => mergeGeometries([stem(.09, .12, 6.2, 8), bar(.1, .1, 4.2, 0, 5.95, 2.1), bar(.34, .40, 1.3, 0, 5.7, 3.5), bar(.3, .86, .3, 0, 2.9, .22), ...signalLight(0, red, glows.red, glows.pedRed), ...signalLight(1, yellowLens, glows.amber), ...signalLight(2, green, glows.green, glows.pedGreen)]));

// 먼 가로등과 신호등은 상자로 선다. 등의 키는 행렬의 세로 배율이라 상자도 키 1로 적는다.
const lampFar = {
  lod: [box([.15, 1, .15], [0, .5, 0], dark, post), box([.07, .012, 1.9], [0, .985, .9], dark, post), box([.26, .014, .62], [0, .975, 1.75], '#e9e6d8', { rough: 1, glow: glows.lamp })],
  impostor: [box([.15, 1, .15], [0, .5, 0], dark, post), box([.14, .016, 2.1], [0, .98, 1.02], '#a5a89f', { rough: .8, glow: glows.lampFar })],
};
const signalFar = {
  lod: [box([.2, 6.2, .2], [0, 3.1, 0], dark, post), box([.1, .1, 4.2], [0, 5.95, 2.1], dark, post), box([.34, .4, 1.3], [0, 5.7, 3.5], dark, post), box([.3, .86, .3], [0, 2.9, .22], dark, post),
    box([.38, .24, .24], [0, 5.7, 3.12], red, { rough: 1, glow: glows.red }), box([.38, .24, .24], [0, 5.7, 3.5], yellowLens, { rough: 1, glow: glows.amber }), box([.38, .24, .24], [0, 5.7, 3.88], green, { rough: 1, glow: glows.green })],
  impostor: [box([.2, 6.2, .2], [0, 3.1, 0], dark, post), box([.22, .22, 4.2], [0, 5.85, 2.1], dark, post), box([.38, .24, .24], [0, 5.7, 3.88], green, { rough: 1, glow: glows.head })],
};

function place(group, name, geometry, material, rows, ground, far, height) {
  if (!rows.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, rows.length), model = new THREE.Object3D();
  rows.forEach((row, index) => {
    const [x, z] = row.point;
    model.position.set(x, row.y ?? ground(x, z), z);
    model.rotation.y = Math.atan2(row.toRoad[0], row.toRoad[1]);
    model.scale.set(1, height ? height(row) : 1, 1);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
  });
  mesh.name = name;
  mesh.userData.far = far;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

/** 보행자 울타리 한 칸: 두 줄의 띠와 한쪽 끝의 기둥. */
const fence = {
  model: shaped(() => {
    const batch = new GeometryBatch(), strip = (x0, x1, y0, y1) => { batch.triangle([x0, y0, 0], [x1, y0, 0], [x1, y1, 0]); batch.triangle([x0, y0, 0], [x1, y1, 0], [x0, y1, 0]); };
    for (const [from, to] of [[.42, .52], [.82, .94]]) strip(0, 1, from, to);
    strip(-.02, .02, -.5, .96);
    return painted(batch.mesh().geometry, dark, post);
  }),
  far: { middle: true, lod: [box([1, .1, .03], [.5, .47, 0], dark, post), box([1, .12, .03], [.5, .88, 0], dark, post)], impostor: [box([1, .12, .03], [.5, .88, 0], dark, post)] },
};
function fences(group, rows, ground, material, taken) {
  const panels = [];
  for (const { path } of rows) for (let index = 1; index < path.length; index++) {
    const [ax, az] = path[index - 1], [bx, bz] = path[index], length = Math.hypot(bx - ax, bz - az), count = Math.max(1, Math.round(length / 2.4));
    const line = [];
    for (let step = 0; step <= count; step++) { const t = step / count, x = ax + (bx - ax) * t, z = az + (bz - az) * t; line.push([x, ground(x, z), z]); }
    panels.push(...line.slice(1).map((to, step) => [line[step], to]).filter(ends => !ends.some(([x, , z]) => taken([x, z]))));
  }
  standRails(group, fence, material, panels);
}

/** Everything here stands where the city records it. Colours and the shape of each fixture are drawn. */
export const assembleStreetObjects = (...args) => drain(streetObjectSteps(...args));

export function* streetObjectSteps(group, data, ground, mats, stops, taken) {
  const { street } = data, white = new GeometryBatch({ paint: mats.laneWhite }), yellow = new GeometryBatch({ paint: mats.laneYellow });
  // 조각의 칠은 차선과 한 메시다(roads.js).
  if (!street.paintApart) {
    yield* crossingPaint(white, yellow, street, ground);
    yield;
    for (const [batch, paint] of [[white, mats.laneWhite], [yellow, mats.laneYellow]]) { const mesh = addBatch(group, batch, paint); if (mesh) mesh.name = 'Road marks'; }
  }

  const paint = mats.fixtures ?? fixturePaint('Street lamps');
  const inBuilding = areaIndex(data.structures.buildings);
  // 상판에 선 등은 상판 밑의 건물에 가리지 않는다.
  const clear = rows => rows.filter(({ point: [x, z], y }) => y !== undefined || !inBuilding(x, z));
  yield;
  const lamps = clear(street.lamps), signals = clear(street.signals.filter(row => !row.role));
  place(group, 'Street lamps', lampModel(), paint, lamps, ground, lampFar, row => row.heightM ?? 7);
  yield;
  place(group, 'Signal light', signalModel(), paint, signals, ground, signalFar);
  yield;
  fences(group, street.fences.filter(row => row.role === 'fence'), ground, paint, taken);
  yield;
  // A tile draws all its walls in one mesh of its own (tile-world.js); its squares then leave them out.
  if (!street.wallsApart) yield* wallSteps(group, street.fences, ground, street.roadSurfaces, { garden: mats.gardenWall, concrete: mats.bridge, sloped: street.slopedWalls }, taken);
  yield;
  const glow = makeLampGlow(group, lamps, ground, stops.filter(stop => stop.roofed));
  return {
    light(level) {
      paint.userData.light(level);
      glow(level);
    },
  };
}
export { lampFar, lampModel, signalFar, signalModel };
