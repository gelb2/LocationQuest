import { drain } from './steps.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hashId } from '../mapped/spatial.js';
import { wireSpans } from '../mapped/wires.js';
import { box } from './detail-range/boxes.js';
import { GeometryBatch, ownership } from './geometry.js';
import { shaped } from './scenery.js';
import { hangWires } from './street-wires.js';

const part = (geometry, hex) => {
  const result = geometry.index ? geometry.toNonIndexed() : geometry, tone = new THREE.Color(hex).toArray();
  result.deleteAttribute('uv');
  result.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: result.attributes.position.count }, () => tone).flat(), 3));
  return result;
};
const bar = (width, height, depth, x, y, z, hex) => part(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), hex);
const post = (top, low, height, hex, sides = 8) => part(new THREE.CylinderGeometry(top, low, height, sides).translate(0, height / 2, 0), hex);
const can = (radius, height, x, y, z, hex) => part(new THREE.CylinderGeometry(radius, radius, height, 9).translate(x, y, z), hex);


// 벤치와 배전함은 꼭짓점 수가 같다. 전투에 들어가기 전에 GPU로 넘긴 정점 배열은 다시 읽을 수 없다.
const boxKinds = new WeakMap();
function markBox(kind, geometry) {
  boxKinds.set(geometry, kind);
  return geometry;
}
export const boxKind = geometry => boxKinds.get(geometry);

const poleHeight = 10.6, arms = [[poleHeight - .5, .95], [poleHeight - 1.5, .75]];
/** A concrete pole with cross-arms. Every third one carries transformers, every pole a bundle of telephone boxes. */
const poleModels = [false, true].map(loaded => shaped(() => mergeGeometries([post(.11, .18, poleHeight, '#a6a297'), ...arms.map(([y, half]) => bar(.09, .09, half * 2, 0, y, 0, '#6f7573')),
  ...arms.flatMap(([y, half]) => [-half + .08, 0, half - .08].map(z => can(.05, .18, 0, y + .13, z, '#d9d6cc'))),
  bar(.34, .42, .22, .22, 4.9, 0, '#8d9191'), bar(.16, 1.3, .20, .17, 2.0, 0, '#3a3d3b'), part(new THREE.CylinderGeometry(.185, .19, 1.1, 8, 1, true).translate(0, 1.1, 0), '#c7a03a'),
  ...(loaded ? [can(.27, .78, .12, 7.9, .48, '#99a09f'), can(.27, .78, .12, 7.9, -.48, '#99a09f'), bar(.12, .1, 1.5, .05, 7.45, 0, '#6f7573')] : [])])));
const pole = loaded => poleModels[Number(loaded)]();
const hydrant = shaped(() => mergeGeometries([post(.10, .13, .62, '#b3261c', 9), can(.14, .10, 0, .64, 0, '#b3261c'), can(.05, .42, 0, .42, 0, '#d8c24a'), bar(.36, .12, .12, 0, .44, 0, '#b3261c')]));
const cabinetModel = shaped(() => mergeGeometries([bar(.95, 1.25, .42, 0, .75, 0, '#7f8a83'), bar(1.02, .07, .48, 0, 1.41, 0, '#6b756f'), bar(1.0, .14, .46, 0, .07, 0, '#8f8c84'), bar(.02, 1.0, .02, 0, .78, .215, '#4f5853')]));
const cabinet = () => markBox('cabinet', cabinetModel());

/** A Seoul subway entrance: a steel frame over the stair with a glass roof and sides, and the line's sign post at its open end.
 * Its long side lies along the street; the stair opens along the footway. Sizes are display values from street photographs. */
const subwayEntrance = shaped(() => mergeGeometries([
  ...[-1.55, 1.55].flatMap(x => [-2.9, 2.9].map(z => post(.07, .07, 2.75, '#5b6266', 8).translate(x, 0, z))),
  bar(3.4, .14, 6.2, 0, 2.82, 0, '#5b6266'), bar(3.3, .05, 6.1, 0, 2.93, 0, '#8fb3bd'),
  bar(.04, 2.1, 5.7, -1.55, 1.6, 0, '#9cc0c8'), bar(.04, 2.1, 5.7, 1.55, 1.6, 0, '#9cc0c8'), bar(3.1, 2.1, .04, 0, 1.6, -2.9, '#9cc0c8'),
  bar(3.2, .9, .16, 0, .45, -2.9, '#b9b5aa'), bar(.16, .9, 5.8, -1.62, .45, 0, '#b9b5aa'), bar(.16, .9, 5.8, 1.62, .45, 0, '#b9b5aa'),
  post(.06, .06, 2.6, '#4a4f52', 8).translate(1.95, 0, 3.2), bar(.55, .7, .1, 1.95, 2.55, 3.2, '#2a64ad'), bar(.56, .16, .11, 1.95, 2.12, 3.2, '#f2f2ee'),
]));
/** A park bench of slats on two cast legs. */
const benchModel = shaped(() => mergeGeometries([bar(1.7, .05, .42, 0, .44, 0, '#9a6a3c'), bar(1.7, .4, .05, 0, .66, -.2, '#8a5f3c'),
  ...[-.72, .72].map(x => bar(.06, .44, .46, x, .22, 0, '#3a4044'))]));
const bench = () => markBox('bench', benchModel());

// 먼 전신주와 거리 상자를 대신하는 상자들.
const stem = box([.26, poleHeight, .26], [0, poleHeight / 2, 0], '#a6a297'), sleeve = box([.35, 1.1, .35], [0, 1.1, 0], '#c7a03a'), crossArm = ([y, half]) => box([.09, .09, half * 2], [0, y, 0], '#6f7573');
const poleFar = loaded => ({
  lod: [stem, sleeve, ...arms.map(crossArm), box([.34, .42, .22], [.22, 4.9, 0], '#8d9191'), ...(loaded ? [-.48, .48].map(z => box([.48, .78, .48], [.12, 7.9, z], '#99a09f')) : [])],
  impostor: [stem, sleeve, crossArm(arms[0]), ...(loaded ? [box([.42, .78, 1.4], [.12, 7.9, 0], '#99a09f')] : [])],
});
/** 모형에서 바로 임포스터로 가는 종류(조건표의 LOD와 임포스터 거리가 같다). */
const only = (...impostor) => ({ lod: [], impostor });
const hydrantFar = only(box([.24, .7, .24], [0, .35, 0], '#b3261c')), cabinetFar = only(box([.97, 1.44, .44], [0, .72, 0], '#7f8a83'));
const subwayFar = only(box([3.4, .18, 6.2], [0, 2.85, 0], '#6d7f86'), ...[-1.6, 1.6].flatMap(x => [box([.08, 1.8, 5.8], [x, 1.8, 0], '#9cc0c8'), box([.16, .9, 5.8], [x, .45, 0], '#b9b5aa')]),
  box([3.1, 1.8, .08], [0, 1.8, -2.9], '#9cc0c8'), box([3.2, .9, .16], [0, .45, -2.9], '#b9b5aa'), box([.55, .95, .1], [1.95, 2.42, 3.2], '#2a64ad'), box([.12, 2, .12], [1.95, 1, 3.2], '#4a4f52'));
const benchFar = only(box([1.7, .06, .42], [0, .44, 0], '#9a6a3c'), box([1.7, .4, .05], [0, .66, -.2], '#8a5f3c'), box([1.5, .4, .3], [0, .2, 0], '#3a4044'));

function stand(group, geometry, rows, ground, material, far, turn = () => 0) {
  if (!rows.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, rows.length), model = new THREE.Object3D();
  rows.forEach((row, index) => {
    const [x, z] = row.point;
    model.position.set(x, ground(x, z) - .04, z);
    model.rotation.y = turn(row);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
  });
  mesh.name = material.name;
  mesh.userData.far = far;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

/** Power lines between the cross-arms and a thicker telephone bundle below them. They fade out with distance. */
function* wires(group, poles, spans, ground, turns) {
  const strings = [];
  const line = (into, a, b, sag, steps) => {
    for (let step = 0; step < steps; step++) for (const at of [step / steps, (step + 1) / steps]) {
      into.push(...[0, 1, 2].map(axis => a[axis] + (b[axis] - a[axis]) * at - (axis === 1 ? sag * 4 * at * (1 - at) : 0)));
    }
  };
  for (const [from, to] of spans) {
    if ((strings.length + 1) % 24 === 0) yield;
    const ends = [from, to].map(index => ({ at: poles[index].point, y: ground(...poles[index].point), turn: turns[index] })), near = [], far = [];
    const sag = Math.hypot(ends[0].at[0] - ends[1].at[0], ends[0].at[1] - ends[1].at[1]) * .018;
    const spot = ({ at: [x, z], y, turn }, aside, height) => [x + Math.sin(turn) * aside, y + height, z + Math.cos(turn) * aside];
    const flip = Math.cos(ends[0].turn - ends[1].turn) < 0 ? -1 : 1;
    // 먼 전선은 팔마다 바깥 두 가닥과 통신선 한 가닥을 세 토막으로 걸친다.
    for (const [height, half] of arms) for (const side of [-1, 0, 1]) {
      const a = spot(ends[0], side * (half - .08), height + .22), b = spot(ends[1], side * flip * (half - .08), height + .22);
      line(near, a, b, sag, 7);
      if (side) line(far, a, b, sag, 3);
    }
    for (const drop of [0, .12, .26, .34]) {
      const a = spot(ends[0], .16, 5.7 - drop), b = spot(ends[1], .16 * flip, 5.7 - drop);
      line(near, a, b, sag * (1.2 + drop * 2), 7);
      if (drop === .12) line(far, a, b, sag * (1.2 + drop * 2), 3);
    }
    strings.push({ at: ends[0].at.map((value, axis) => (value + ends[1].at[axis]) / 2), near, far, ends: ends.map(({ at }) => at) });
  }
  yield;
  hangWires(group, strings, { name: 'Street wires', layer: 1, color: '#17191a', opacity: .85, fade: [45, 170],
    mark: (geometry, runs) => { if (ownership.on) Object.assign(geometry.userData, { runs, kept: true }); } });
}

const cell = 128, held = () => {};
let plateSheet;
/** 준비용과 모든 조각의 표지판이 함께 쓰는 그림. 원본이 같아 GPU에는 한 번만 올라간다.
 * 마지막 것을 놓은 뒤에도 다시 올릴 수 있게, 올린 뒤 캔버스를 버리는 일(webgl-resources.js)에서 뺀다. */
const plateMap = () => Object.assign((plateSheet ??= drawPlates()).clone(), { onUpdate: held });
/** Common plates drawn without letters or numbers, as a sign on the map carries only names and numbers that were confirmed (PRD LQ-05):
 * crossing ahead, no parking, pedestrian crossing, one way, a plain warning, and a guide board. The records give a sign's kind, not its text. */
function drawPlates() {
  const canvas = document.createElement('canvas');
  canvas.width = cell * 8;
  canvas.height = cell;
  const ctx = canvas.getContext('2d');
  const at = (index, paint) => {
    ctx.save();
    ctx.translate(cell * (index + .5), cell / 2);
    paint();
    ctx.restore();
  };
  const disc = (radius, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(0, 0, radius, 0, 7); ctx.fill(); };
  const shape = (points, fill) => { ctx.fillStyle = fill; ctx.beginPath(); points.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.fill(); };
  const walker = ink => { disc(0, ink); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(2, -20, 7, 0, 7); ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(0, 8); ctx.lineTo(-12, 26); ctx.moveTo(0, 8); ctx.lineTo(13, 25); ctx.moveTo(-13, 0); ctx.lineTo(2, -6); ctx.lineTo(14, 3); ctx.stroke(); };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const index of [0, 5]) at(index, () => {
    shape([[0, -54], [60, 50], [-60, 50]], '#c8281e');
    shape([[0, -34], [42, 39], [-42, 39]], '#f2c21b');
    if (!index) { ctx.translate(0, 12); ctx.scale(.75, .75); walker('#1a1a1a'); }
  });
  at(1, () => { disc(58, '#c8281e'); disc(46, '#24579c'); ctx.strokeStyle = '#c8281e'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(-34, -34); ctx.lineTo(34, 34); ctx.stroke(); });
  at(3, () => { shape([[-54, -54], [54, -54], [54, 54], [-54, 54]], '#1f57a4'); shape([[0, -46], [42, 34], [-42, 34]], '#f4f3ec'); ctx.translate(0, 8); ctx.scale(.7, .7); walker('#16365f'); });
  at(4, () => { shape([[-54, -54], [54, -54], [54, 54], [-54, 54]], '#1f57a4'); shape([[0, -42], [26, -8], [10, -8], [10, 40], [-10, 40], [-10, -8], [-26, -8]], '#f4f3ec'); });
  // A road guide board, its frame without the place names it would point to, and a plain patch for posts and backs.
  at(6, () => { shape([[-62, -40], [62, -40], [62, 40], [-62, 40]], '#1b6a43'); ctx.strokeStyle = '#f0f2ea'; ctx.lineWidth = 4; ctx.strokeRect(-57, -35, 114, 70); });
  at(7, () => { shape([[-64, -64], [64, -64], [64, 64], [-64, 64]], '#8b9292'); });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function plates() {
  const map = plateMap();
  const board = new THREE.MeshStandardMaterial({ name: 'Street signs', map, alphaTest: .4, roughness: .5, side: THREE.DoubleSide });
  board.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(.30, .31, .32);');
  };
  return board;
}

/** 표지판의 치수(m): 판의 높이, 판의 반너비, 판의 반높이, 기둥에서 판의 가운데까지, 기둥의 반폭. 도로 안내판과 작은 표지다. */
const guideSize = { height: 5.4, size: 1.35, lift: .85, reach: 1.9, post: .13 }, plateSize = { height: 2.9, size: .34, lift: .34, reach: 0, post: .04 };
/** 먼 표지판: 기둥과 바탕색 판. 번호는 그림의 칸(`face`)이고, 안내판에는 가로 팔이 있다. */
const farSigns = ['#d5702b', '#5b4a8a', '#8b9292', '#6f93c0', '#4f7cb8', '#d5702b', '#1b6a43'].map((board, face) => {
  const { height, size, lift, reach, post } = face === 6 ? guideSize : plateSize, steel = { rough: .5 };
  return [box([post * 2, height + .3, post * 2], [0, (height + .1) / 2, 0], '#8b9292', steel), box([size * 2, lift * 2, .04], [reach, height, .06], board, steel),
    ...face === 6 ? [box([2.6, .2, .06], [1.3, height, 0], '#8b9292', steel)] : []];
});

function signs(group, rows, ground) {
  const batch = new GeometryBatch(), boards = [], patch = [[7.4 / 8, .4], [7.6 / 8, .4], [7.6 / 8, .6]];
  const quad = (spots, index) => {
    const [left, right] = [(index + .02) / 8, (index + .98) / 8], uv = index === 7 ? [patch[0], patch[1], patch[2], patch[0]] : [[left, 0], [right, 0], [right, 1], [left, 1]];
    batch.triangle(spots[0], spots[1], spots[2], [uv[0], uv[1], uv[2]]);
    batch.triangle(spots[0], spots[2], spots[3], [uv[0], uv[2], uv[3]]);
  };
  for (const { id, point: [x, z], toRoad: [dx, dz], role, code, y: deckY } of rows) {
    ownership.id = `sign ${x} ${z}`;
    const guide = role === 'guide_sign', seed = hashId(id), y = deckY ?? ground(x, z), { height, size, lift, reach, post } = guide ? guideSize : plateSize, first = batch.positions.length / 3;
    // Plates face the traffic, square to the way to the road.
    const [ax, az] = [dx, dz];
    // A guide sign stands on a post as thick as a lamp's; a thin one left the board floating over the road from 40 m.
    const arm = .1;
    for (const [px, pz] of [[ax * post, az * post], [-az * post, ax * post]]) quad([[x - px, y - .1, z - pz], [x + px, y - .1, z + pz], [x + px, y + height + .2, z + pz], [x - px, y + height + .2, z - pz]], 7);
    if (guide) quad([[x, y + height - arm, z], [x + ax * 2.6, y + height - arm, z + az * 2.6], [x + ax * 2.6, y + height + arm, z + az * 2.6], [x, y + height + arm, z]], 7);
    const face = guide ? 6 : code === 'AET008' ? 0 : code === 'AET009' ? 1 : code === 'AET010' ? 3 + seed % 2 : 5, off = .06;
    const [cx, cz] = [x + ax * reach - az * off, z + az * reach + ax * off], cy = y + height;
    quad([[cx - ax * size, cy - lift, cz - az * size], [cx + ax * size, cy - lift, cz + az * size], [cx + ax * size, cy + lift, cz + az * size], [cx - ax * size, cy + lift, cz - az * size]], face);
    boards.push(first, batch.positions.length / 3 - first, height + lift, face, ax, 0, az, 0, 0, 1, 0, 0, -az, 0, ax, 0, x, y, z, 1);
  }
  const mesh = batch.mesh(plates(), { receive: true });
  if (!mesh) return;
  mesh.name = 'Street signs';
  mesh.geometry.userData.boards = { rows: Float32Array.from(boards), looks: farSigns };
  group.add(mesh);
}

/** Poles, wires, signs, hydrants and cabinets stand where the city records them. Their shapes and the wires are drawn. */
export const assembleFixtures = (...args) => drain(fixtureSteps(...args));

export function* fixtureSteps(group, data, ground, taken) {
  const rows = new Map();
  let looked = 0;
  for (const row of data.street.signals) {
    if (++looked % 64 === 0) yield;
    if (!row.role || row.role !== 'utility_pole' && taken(row.point)) continue;
    if (rows.has(row.role)) rows.get(row.role).push(row);
    else rows.set(row.role, [row]);
  }
  const poles = rows.get('utility_pole') ?? [];
  const plain = name => new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: .8 });
  yield;
  const spans = wireSpans(poles.map(row => row.point), data.structures.buildings), along = poles.map(() => [0, 0]);
  for (const [a, b] of spans) {
    yield;
    const dx = poles[b].point[0] - poles[a].point[0], dz = poles[b].point[1] - poles[a].point[1], length = Math.hypot(dx, dz);
    for (const index of [a, b]) {
      const sign = along[index][0] * dx + along[index][1] * dz < 0 ? -1 : 1;
      along[index][0] += dx / length * sign;
      along[index][1] += dz / length * sign;
    }
  }
  // The cross-arms lie square to the wires.
  const turns = along.map(([dx, dz]) => Math.atan2(-dz, dx) + (dx || dz ? 0 : .4)), turnOf = new Map(poles.map((row, index) => [row, turns[index]]));
  yield;
  const material = plain('Utility poles');
  for (const loaded of [false, true]) { stand(group, pole(loaded), poles.filter((row, index) => (index % 3 === 0) === loaded), ground, material, poleFar(loaded), row => turnOf.get(row)); yield; }
  yield* wires(group, poles, spans, ground, turns);
  yield;
  const boxes = plain('Street boxes');
  stand(group, hydrant(), rows.get('hydrant') ?? [], ground, boxes, hydrantFar);
  stand(group, cabinet(), rows.get('power_box') ?? [], ground, boxes, cabinetFar, ({ id }) => hashId(id) % 4 * Math.PI / 2);
  // Seoul's subway entrances and benches face the street.
  const facing = ({ toRoad: [dx, dz] = [0, 1] }) => Math.atan2(dx, dz);
  stand(group, subwayEntrance(), rows.get('subway_entrance') ?? [], ground, boxes, subwayFar, row => facing(row) + Math.PI / 2);
  yield;
  stand(group, bench(), rows.get('bench') ?? [], ground, boxes, benchFar, facing);
  yield;
  signs(group, [...rows.get('traffic_sign') ?? [], ...rows.get('guide_sign') ?? []], ground);
}
export { bench, benchFar, cabinet, cabinetFar, hydrant, hydrantFar, pole, poleFar, subwayEntrance, subwayFar };
