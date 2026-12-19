// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { frameOf } from '../mapped/frame.js';
import { Parts } from './parts.js';
import { crowd } from './scenery.js';

export const jamsilKind = '잠실랜드마크';

const concrete = '#bcb9ae', ivory = '#e3ded1', roofBlue = '#355d96', rail = '#576165', castleWall = '#ecd8cf', roofPink = '#d58aa3';
const metal = { rough: .43, metal: .42 }, stone = { rough: .9 };

const stadiumId = 'osm/relation/20348235';
const gateIds = ['osm/relation/16563734', 'gis_buildings/11710000229770'];
const castleIds = ['osm/way/714737958', 'gis_buildings/11710000279470'];
const buildingsByThing = { 주경기장: [stadiumId], 평화의문: gateIds, 매직캐슬: castleIds };

export function jamsilPlan(plan, buildings, local, ground) {
  const sources = buildingsByThing[plan.thing] ?? [];
  const shells = buildings.filter(({ sourceId }) => sources.includes(sourceId));
  if (plan.thing === '주경기장') {
    const [shell] = shells;
    if (!shell?.holes?.length) return undefined;
    // The row belongs to the tile that owns the concrete ring. The model is centred on the field.
    const { x, z } = frameOf(shell.holes[0]);
    return { ...plan, shells, point: [x, z], floor: shell.baseY };
  }
  if (plan.thing === '평화의문') {
    // Outer OSM ring centre and the normal to its long sides, toward the plaza.
    const point = local(127.1153972, 37.5183104);
    return { ...plan, shells, point, floor: ground(...point), axis: [-.94, .34] };
  }
  return { ...plan, shells };
}

function radial(ring, [x, z], angle) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i], ex = bx - ax, ez = bz - az;
    const cross = dx * ez - dz * ex;
    if (Math.abs(cross) < 1e-8) continue;
    const distance = ((ax - x) * ez - (az - z) * ex) / cross;
    const along = ((ax - x) * dz - (az - z) * dx) / cross;
    if (distance >= 0 && along >= 0 && along <= 1) return distance;
  }
  return 0;
}

function stadium(parts, { point, shells: [shell] }, close) {
  const [inside] = shell.holes, count = close ? 96 : 48;
  const outline = Array.from({ length: count + 1 }, (_, i) => {
    const angle = i * 2 * Math.PI / count;
    return [Math.cos(angle), Math.sin(angle), radial(inside, point, angle), radial(shell.ring, point, angle)];
  });
  const profile = (sections, color, finish) => {
    parts.skin(sections.map(([step, y]) => outline.map(([dx, dz, inner, outer]) => {
      const r = inner + (outer - inner) * step;
      return [dx * r, y, dz * r];
    })), color, finish);
  };
  profile([[1, -2], [1, 18], [.96, 23], [.96, 34], [1, 43]], concrete, stone);
  profile([[.24, 40], [.42, 46], [.72, 49.4], [.92, 47], [1, 43], [.98, 41], [.73, 46], [.26, 38], [.24, 40]], '#d7d9d3', metal);
  profile([[-.7, 1.8], [-.66, 4], [-.43, 15], [-.38, 15], [-.37, 18], [-.32, 18], [.07, 35], [.37, 38]], '#687d82', stone);
  if (close) {
    for (const [step, y] of [[-.63, 5.6], [-.58, 8], [-.53, 10.4], [-.48, 12.8], [-.28, 20], [-.21, 23], [-.14, 26], [-.07, 29], [0, 32]]) {
      profile([[step, y], [step + .016, y + .7]], '#a7acad', stone);
    }
    for (const [dx, dz, , outside] of outline.filter((_, i) => i < count && i % 4 === 0)) {
      parts.bar([dx * (outside - 4), 0, dz * (outside - 4)], [dx * (outside - 1), 22, dz * (outside - 1)], .9, '#d8d3c6', stone);
    }
  }
}

function peaceGate(parts, plan, close) {
  for (const side of [-1, 1]) {
    parts.box([6, 1.1, 17], [side * 10, .55, 0], '#787b76', stone);
    parts.box([4.7, 18.5, 15], [side * 10, 9.25, 0], ivory, stone);
    if (close) {
      for (const z of [-6, -3, 0, 3, 6]) parts.box([.12, 16.9, .45], [side * 12.35, 9.15, z], '#8f8b80', stone);
    }
  }
  const sections = [
    [-31, 22, 16], [-22, 20.2, 16.6], [-12, 18.2, 17.7], [0, 19.3, 18.5],
    [12, 18.2, 17.7], [22, 20.2, 16.6], [31, 22, 16],
  ];
  const edge = (rise, inset) => sections.map(([x, y, z]) => [
    [x, y + rise, -z + inset], [x, y + rise + 1, 0], [x, y + rise, z - inset],
  ]);
  parts.skin(edge(1, 0), '#c6c6bc', stone);
  parts.skin(edge(-.4, .15).map(row => row.toReversed()), '#825b52', stone);
  for (const side of [0, 2]) {
    const rim = [edge(-.4, .15).map(row => row[side]), edge(1, 0).map(row => row[side])];
    parts.skin(side === 0 ? rim : rim.toReversed(), '#e4dfd4', stone);
  }
  for (const index of [0, sections.length - 1]) parts.skin([edge(-.4, .15)[index], edge(1, 0)[index]], ivory, stone);
  for (const [i, color] of ['#338bbb', '#26292c', '#ae373e', '#bf9639', '#36735d'].entries()) {
    const lower = i > 2;
    const ring = new THREE.TorusGeometry(1.08, .13, 6, close ? 24 : 12);
    parts.add(ring, [lower ? (i - 3.5) * 2.27 : (i - 1) * 2.27, lower ? 15.4 : 16.45, 17.5], color, metal);
  }
}

function castle(parts, plan, close) {
  parts.box([17, 10.6, 13], [0, 5.3, 0], castleWall, stone);
  parts.box([9, 5.7, 8], [0, 12, -1], castleWall, stone);
  parts.box([4.4, 4.75, .3], [0, 2.4, 6.55], '#3e4554', stone);
  parts.box([17.6, .65, 13.5], [0, 10.5, 0], '#d9b9b8', stone);
  // The photographs show a cream-and-pink keep with a crowd of blue and pink spires round its central tower.
  const towers = [[0, -1, 2.7, 18, 9, roofBlue], [-7.5, 4.4, 2.1, 11, 6, roofPink], [7.5, 4.4, 2.1, 11, 6, roofPink],
    [-7.5, -4.5, 1.6, 13, 5.8, roofBlue], [7.5, -4.5, 1.6, 13, 5.8, roofBlue],
    [-3.6, 5.9, 1.1, 12.5, 4.6, roofBlue], [3.6, 5.9, 1.1, 12.5, 4.6, roofBlue], [-8.3, 0, 1.2, 12, 5, roofPink], [8.3, 0, 1.2, 12, 5, roofPink],
    [-3.2, -6.2, 1.1, 14, 5, roofPink], [3.2, -6.2, 1.1, 14, 5, roofPink]];
  // Walls carry what the photographs show: a gate arch, rows of windows, floor bands and battlements.
  parts.box([4.6, 3.6, .5], [0, 1.8, 6.6], '#4b3f4a', stone);
  parts.add(new THREE.CylinderGeometry(2.3, 2.3, .5, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI), [0, 3.6, 6.6], '#4b3f4a', stone);
  for (const y of [3.4, 7.1]) parts.box([17.4, .35, 13.4], [0, y, 0], '#d8bfb9', stone);
  for (const z of [6.55, -6.55]) for (let i = -3; i <= 3; i++) for (const y of [5.6, 8.4]) if (!(Math.abs(i) < 1 && y < 5)) parts.box([.9, 1.5, .25], [i * 2.2, y, z], '#5a6c88', stone);
  for (const x of [-8.55, 8.55]) for (let i = -2; i <= 2; i++) for (const y of [5.6, 8.4]) parts.box([.25, 1.5, .9], [x, y, i * 2.4], '#5a6c88', stone);
  for (let i = -8; i <= 8; i++) for (const z of [-6.4, 6.4]) parts.box([.9, .9, .9], [i * 1.02, 11.3, z], castleWall, stone);
  for (const [x, z, r, wall, roof, color] of towers) {
    const sides = close ? 12 : 8;
    parts.add(new THREE.CylinderGeometry(r, r, wall, sides), [x, wall / 2, z], castleWall, stone);
    parts.add(new THREE.CylinderGeometry(.09, r * 1.2, roof, sides), [x, wall + roof / 2, z], color, metal);
    if (close) {
      parts.box([.6, 1.8, .18], [x, wall - 2.5, z + r], '#3d4f67', stone);
      parts.bar([x, wall + roof, z], [x, wall + roof + 1.3, z], .07, '#ad8e41', metal);
    }
  }
}

function drop(parts) {
  parts.add(new THREE.CylinderGeometry(1.35, 1.65, 67, 12), [0, 33.5, 0], '#d5d1c2', metal);
  parts.add(new THREE.CylinderGeometry(2.35, 1.5, 3, 12), [0, 68.5, 0], '#bf5245', metal);
  parts.add(new THREE.CylinderGeometry(4.1, 3.9, 1.1, 16), [0, 8, 0], '#b74b41', metal);
  parts.add(new THREE.CylinderGeometry(4.7, 4.7, 1.2, 16), [0, .6, 0], '#919187', stone);
}

function swing(parts) {
  for (const side of [-1, 1]) {
    for (const z of [-6.5, 6.5]) parts.bar([side * 8.5, .25, z], [side * 2.4, 25, 0], .65, '#a77f4c', metal);
  }
  parts.bar([-2.9, 25, 0], [2.9, 25, 0], .85, '#857666', metal);
  parts.bar([0, 25, 0], [0, 5, 4], .6, '#697c72', metal);
  parts.add(new THREE.CylinderGeometry(5.4, 4.5, 1, 20), [0, 5, 4], '#b4a74d', metal);
  parts.add(new THREE.CylinderGeometry(5.5, 5.5, .45, 20), [0, 4.55, 4], '#5f7372', metal);
}

function spin(parts) {
  const points = [[-12, 9, 0], [-8, 4.5, 0], [0, 1.1, 0], [8, 4.5, 0], [12, 9, 0]];
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  for (const z of [-.9, .9]) {
    parts.add(new THREE.TubeGeometry(curve, 24, .16, 6), [0, 0, z], '#a65342', metal);
  }
  for (const x of [-10, -6, 0, 6, 10]) parts.bar([x, 0, 0], [x, 1.1 + .052 * x * x, 0], .32, '#737775', metal);
  parts.add(new THREE.CylinderGeometry(3.6, 3.35, .86, 16), [0, 2.05, 0], '#4c7561', metal);
}

function atlantis(parts, plan, close) {
  // The attraction node is by the entrance. The station and bend run east into the island.
  parts.box([13, 8, 12], [15, 4, 0], '#9e8c6c', stone);
  for (const side of [-1, 1]) parts.box([3, 10, 3], [8, 5, side * 5], '#b49e79', stone);
  const points = [[5, 2.7, 0], [17, 3, 0], [29, 8.2, 2], [38, 11.5, 10], [33, 6, 18], [20, 4.2, 19], [8, 3, 12]];
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)), true);
  for (const offset of [-.55, .55]) {
    const path = points.map((_, i) => {
      const t = i / points.length, point = curve.getPoint(t), tangent = curve.getTangent(t);
      return point.add(new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(offset));
    });
    parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true), close ? 64 : 32, .16, 6, true), [0, 0, 0], '#4e8189', metal);
  }
  for (const t of [.22, .35, .47, .60, .74, .83]) {
    const { x, y, z } = curve.getPoint(t);
    parts.bar([x, 0, z], [x, y, z], .33, rail, metal);
  }
}

const models = { 주경기장: stadium, 평화의문: peaceGate, 매직캐슬: castle, 자이로드롭: drop, 자이로스윙: swing, 자이로스핀: spin, 아트란티스: atlantis };

/** The same deferred geometry stage as Bongeunsa. A close camera gets roof and façade details. */
export function assembleJamsil(group, plan, material) {
  const [x, z] = plan.point;
  const matrix = new THREE.Matrix4().makeRotationY(plan.axis ? Math.atan2(...plan.axis) : 0).setPosition(x, plan.floor, z);
  const spans = plan.thing === '주경기장' || plan.thing === '자이로드롭' ? 3000 : 1400;
  for (const [range, close] of [[[0, 180], true], [[180, spans], false]]) {
    crowd(group, () => {
      const parts = new Parts();
      models[plan.thing](parts, plan, close);
      return parts.build();
    }, material, [matrix], { range });
  }
}

function cap(parts, shell, profile, color) {
  const { ring, point: [x, z], baseY, heightM } = shell;
  const rows = profile.map(([scale, drop]) => ring.map(([rx, rz]) => [
    x + (rx - x) * scale, baseY + heightM - drop, z + (rz - z) * scale,
  ]));
  parts.skin(rows, color, metal);
}

/** Adventure has a broad glass crown. The adjoining W/B and D/B blocks have flat roofs. */
export function drawAdventure(parts, shells, ground, local, spec, { envelope, foundation }) {
  for (const shell of shells) {
    const { baseY: y, heightM: h } = shell;
    const glass = shell.sourceId === spec.sources[0] || shell.source === 'osm';
    envelope(parts, shell, foundation(shell, ground), () => y + h - (glass ? 11 : 0), spec.wall, spec.roof);
    if (glass) cap(parts, shell, [[1, 11], [.95, 8], [.77, 3.3], [.54, 1], [.3, 0], [0, 0]], '#6c909e');
  }
}

export function drawArena(parts, shells, ground, local, spec, { envelope, foundation }) {
  for (const shell of shells) {
    const { baseY: y, heightM: h } = shell;
    envelope(parts, shell, foundation(shell, ground), () => y + h - 8, spec.wall, spec.wall);
    cap(parts, shell, [[1, 8], [.98, 5.5], [.75, .9], [.35, 0], [0, 0]], spec.roof);
  }
}

const scaledRing = (ring, scale) => {
  const body = ring.slice(0, -1), cx = body.reduce((sum, [x]) => sum + x, 0) / body.length, cz = body.reduce((sum, [, z]) => sum + z, 0) / body.length;
  return ring.map(([x, z]) => [cx + (x - cx) * scale, cz + (z - cz) * scale]);
};

/** 한성백제박물관: a tan stacked-stone mass lifted on round columns over a glass lobby (photographs: Asfreeas, Wikimedia Commons CC BY-SA 3.0). */
export function drawBaekje(parts, shells, ground, local, spec, { envelope, foundation }) {
  for (const shell of shells) {
    const { baseY: y, heightM: h } = shell, lift = 5.2;
    // The glass lobby is set back under the overhanging mass.
    envelope(parts, { ...shell, ring: scaledRing(shell.ring, .88), holes: [] }, foundation(shell, ground), () => y + lift, '#5d7e92', '#555a5c');
    envelope(parts, shell, () => y + lift, () => y + h, '#b48d63', '#8c7660');
    // A slab cuts the mass in two shifted boxes, as the photographs show: a darker band and a recessed upper floor.
    envelope(parts, { ...shell, ring: scaledRing(shell.ring, 1.02), holes: [] }, () => y + h * .56, () => y + h * .6, '#6d5a47', '#6d5a47');
    const body = shell.ring.slice(0, -1), step = Math.max(1, Math.floor(body.length / 8));
    for (let i = 0; i < body.length; i += step) {
      const [x, z] = scaledRing(shell.ring, .94)[i], floor = ground(x, z);
      parts.add(new THREE.CylinderGeometry(.55, .55, lift + y - floor, 10), [x, floor + (lift + y - floor) / 2, z], '#d9d3c4', stone);
    }
  }
}
