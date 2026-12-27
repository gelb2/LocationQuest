// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { normalSteps } from './geometry.js';

const outlineId = 'osm/relation/10647068';
const { lerp, smoothstep } = THREE.MathUtils;

export function ddpPlan(plan, buildings) {
  const main = buildings.find(item => item.sourceId === outlineId && item.ring?.length > 3);
  if (!main) return undefined;
  const xs = main.ring.map(([x]) => x), zs = main.ring.map(([, z]) => z);
  const point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  const shells = [main, ...buildings.filter(item => item.source === 'gis_buildings' && item.name === plan.name)];
  return { ...plan, point, floor: main.baseY, shells };
}

// Inward bisector. Limit the miter at tight turns so nearby offset corners do not switch order.
function insets(ring) {
  const edges = ring.map((point, i) => ring[(i + 1) % ring.length].clone().sub(point));
  return edges.map((next, i) => {
    const prev = edges.at(i - 1), a = prev.clone().normalize(), b = next.clone().normalize();
    const dot = a.dot(b), divisor = Math.max(.001, 1 + dot);
    const tangent = Math.sqrt(Math.max(0, 1 - dot) / divisor);
    const limit = .42 * Math.min(prev.length(), next.length()) / Math.max(.01, tangent);
    return new THREE.Vector2(-a.y - b.y, a.x + b.x).multiplyScalar(Math.min(5.8, limit) / divisor);
  });
}

// Split long triangles on both sides of each edge so the cap and the rounded rim share vertices.
function capOf(points) {
  const boundary = points.length, halves = new Map(), faces = [], limit = 5.5 ** 2;
  const edges = [...points.keys()].map(i => [i, (i + 1) % boundary]);
  const seeds = THREE.ShapeUtils.triangulateShape(points, []);
  function split(a, b, c) {
    const ab = points[a].distanceToSquared(points[b]), bc = points[b].distanceToSquared(points[c]), ca = points[c].distanceToSquared(points[a]);
    if (Math.max(ab, bc, ca) <= limit) {
      faces.push(a, b, c);
      return;
    }
    if (bc > ab && bc >= ca) [a, b, c] = [b, c, a];
    else if (ca > ab) [a, b, c] = [c, a, b];
    const key = Math.min(a, b) + ':' + Math.max(a, b);
    if (!halves.has(key)) {
      halves.set(key, points.length);
      points.push(points[a].clone().lerp(points[b], .5));
    }
    const middle = halves.get(key);
    split(a, middle, c);
    split(middle, b, c);
  }
  for (const face of seeds) split(...face);
  function segments(a, b, edge, start, end) {
    const middle = halves.get(Math.min(a, b) + ':' + Math.max(a, b));
    if (middle === undefined) {
      edge.push([a, start]);
      return;
    }
    const between = (start + end) / 2;
    segments(a, middle, edge, start, between);
    segments(middle, b, edge, between, end);
  }
  const perimeter = edges.flatMap(([a, b]) => {
    const edge = [];
    segments(a, b, edge, 0, 1);
    return edge.map(([id, t]) => ({ id, a, b, t }));
  });
  return { faces, perimeter };
}

const registerHeight = 29;
// The skin, its seams, the glazed foot and the roof lawn. Measured and photographed values are in design/landmarks/DONGDAEMUN-CANON.md.
const silver = new THREE.Color('#aab1b8'), seam = new THREE.Color('#6c737a'), concrete = new THREE.Color('#7b7d7a');
const roofPanel = new THREE.Color('#7f868d'), glass = new THREE.Color('#2f3c45'), turf = new THREE.Color('#658448');
const panelWidth = 1.6, seamHalf = .035;

/** 껍질을 한 줄씩 짓고 쉰다. */
export function* ddpSteps(group, { point: [ox, oz], floor, shells: [main] }, ground, material) {
  const ring = main.ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x - ox, z - oz));
  if (THREE.ShapeUtils.isClockWise(ring)) ring.reverse();
  const offsets = insets(ring), cap = ring.map((point, i) => point.clone().add(offsets[i]));
  const { faces, perimeter } = capOf(cap);
  yield;
  const position = [], color = [], finish = [], index = [];
  // The building register (서울시 건축물대장 표제부, 을지로7가 143, 을지로 281) records 29 m over four storeys above ground;
  // OpenStreetMap's relation says 20 m.
  const height = Math.max(main.heightM, registerHeight);
  const lawn = (x, z) => {
    const across = x + 9 - (z - 96) * .34;
    return 1 - smoothstep(Math.hypot(across / 28, (z - 96) / 14), .78, 1.05);
  };
  const opening = (x, z) => 1 - smoothstep(Math.abs(z - 27 + x * .22), 5, 17);
  const lower = (x, z) => ground(ox + x, oz + z) - floor - .35 + 6.4 * opening(x, z);
  const upper = (x, z) => {
    const north = 1 - smoothstep(Math.hypot((x - 13) / 64, (z + 75) / 91), .16, 1.15);
    const south = 1 - smoothstep(Math.hypot((x + 48) / 115, (z - 101) / 72), .18, 1.12);
    const towardMemorial = smoothstep(x, -3, 38) * (1 - smoothstep(Math.abs(z + 1), 49, 108));
    const profile = .54 + .46 * Math.max(north, south) - .23 * towardMemorial;
    return Math.min(height, height * profile + 1.4 * lawn(x, z));
  };
  // Each column of the skin: a point on the outline, its point on the roof's edge, the panel it belongs to and whether it is a seam.
  const columns = [];
  let run = 0;
  yield;
  for (let i = 0; i < perimeter.length; i++) {
    const here = perimeter[i], next = perimeter[(i + 1) % perimeter.length];
    const from = ring[here.a].clone().lerp(ring[here.b], here.t), to = ring[next.a].clone().lerp(ring[next.b], next.t);
    const length = from.distanceTo(to), start = run;
    columns.push({ out: from, edge: cap[here.id], id: here.id, panel: Math.floor(run / panelWidth), seam: false });
    // Panels are cut at fixed lengths along the outline: a dark joint with a lit lip on either side.
    for (let cut = (Math.floor(start / panelWidth) + 1) * panelWidth; cut < start + length - seamHalf; cut += panelWidth) {
      for (const [shift, joint] of [[-seamHalf, false], [0, true], [seamHalf, false]]) {
        const f = Math.min(1, Math.max(0, (cut + shift - start) / length));
        columns.push({ out: from.clone().lerp(to, f), edge: cap[here.id].clone().lerp(cap[next.id], f), panel: Math.floor((cut + shift + .001) / panelWidth), seam: joint });
      }
    }
    run += length;
  }
  const add = (x, y, z, row, { grass = 0, shade = 1, joint = false, panel = 0, foot = 0 } = {}) => {
    const m = color.length / 3;
    // Stagger the panel tone by course and column. The finishes share the same solid material.
    const tone = shade * (1 + .045 * Math.sin(panel * 2.39996 + row * 1.7) + .02 * Math.sin(panel * .37 + row * 3.1));
    let base = row === 0 ? concrete : joint ? seam : row >= courses.length - 2 ? roofPanel : silver;
    if (row <= 1 && foot > .25) base = glass;
    position.push(x, y, z);
    color.push(lerp(base.r * tone, turf.r, grass), lerp(base.g * tone, turf.g, grass), lerp(base.b * tone, turf.b, grass));
    // At night lamps set in the joints show as scattered points between the third and the ninth course (D02).
    const lamp = joint && row > 2 && row < courses.length - 3 && (panel * 7 + row * 5) % 23 === 0 ? 1.6 : 0;
    const glassy = row <= 1 && foot > .25;
    // The roof's panels lie flat to the sky: rougher, so the sun does not burn a white patch into them.
    const roof = row >= courses.length - 2;
    finish.push(lerp(row === 0 && !glassy ? .82 : glassy ? .12 : joint ? .6 : roof ? .42 : .3, .95, grass), row === 0 && !glassy ? 0 : glassy ? .5 : (roof ? .5 : .65) * (1 - grass), lamp);
    return m;
  };

  // [inset fraction, height fraction]. The widest course stays on the recorded outline.
  const profile = [[1, 0], [.66, .025], [.32, .08], [.1, .17], [0, .31], [.02, .46],
    [.12, .61], [.29, .75], [.52, .87], [.76, .98], [1, 1]];
  const courses = profile.flatMap(([inset, rise], row) => {
    if (row < 3 || row > 8) return [[inset, rise]];
    // Colour the joint in the skin instead of drawing separate strips over its surface.
    const [prevInset, prevRise] = profile[row - 1], [nextInset, nextRise] = profile[row + 1];
    const halfJoint = .003;
    return [
      [lerp(prevInset, inset, 1 - halfJoint / (rise - prevRise)), rise - halfJoint],
      [inset, rise, .78],
      [lerp(inset, nextInset, halfJoint / (nextRise - rise)), rise + halfJoint],
    ];
  });
  yield;
  const bottom = cap.map(({ x, y: z }) => add(x, lower(x, z), z, 0, { foot: opening(x, z) }));
  const top = cap.map(({ x, y: z }) => add(x, upper(x, z), z, courses.length - 1, { grass: lawn(x, z) }));
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = faces.slice(i, i + 3);
    index.push(bottom[a], bottom[b], bottom[c], top[a], top[c], top[b]);
  }
  yield;
  const rows = [], course = ([inset, rise, shade = 1], row) => columns.map(({ out, edge, id, panel, seam: joint }) => {
    const foot = opening(edge.x, edge.y);
    if (id !== undefined && !row) return bottom[id];
    if (id !== undefined && row === courses.length - 1) return top[id];
    if (!row) return add(edge.x, lower(edge.x, edge.y), edge.y, 0, { foot });
    if (row === courses.length - 1) return add(edge.x, upper(edge.x, edge.y), edge.y, row, { grass: lawn(edge.x, edge.y), panel });
    const { x, y: z } = out.clone().lerp(edge, inset);
    return add(x, lerp(lower(x, z), upper(x, z), rise), z, row, { shade, joint, panel, foot });
  });
  for (const [row, each] of courses.entries()) { rows.push(course(each, row)); yield; }
  const join = row => {
    for (let i = 0; i < columns.length; i++) {
      const next = (i + 1) % columns.length;
      const a = rows[row - 1][i], b = rows[row - 1][next], c = rows[row][next], d = rows[row][i];
      index.push(a, c, b, a, d, c);
    }
  };
  for (let row = 1; row < rows.length; row++) { join(row); if (row % 6 === 0) yield; }
  yield;
  const geometry = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries({ position, color, finish })) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
    yield;
  }
  yield* normalSteps(geometry.setIndex(index));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '동대문디자인플라자';
  mesh.position.set(ox, floor, oz);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
