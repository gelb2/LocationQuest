// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';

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
const silver = new THREE.Color('#b4bac1'), concrete = new THREE.Color('#797b78'), turf = new THREE.Color('#658448');

export function assembleDdp(group, { point: [ox, oz], floor, shells: [main] }, ground, material) {
  const ring = main.ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x - ox, z - oz));
  if (THREE.ShapeUtils.isClockWise(ring)) ring.reverse();
  const offsets = insets(ring), cap = ring.map((point, i) => point.clone().add(offsets[i]));
  const { faces, perimeter } = capOf(cap);
  const position = [], color = [], finish = [], index = [];
  // The building register (서울시 건축물대장 표제부, 을지로7가 143, 을지로 281) records 29 m over four storeys above ground;
  // OpenStreetMap's relation says 20 m.
  const height = Math.max(main.heightM, registerHeight);
  const lawn = (x, z) => {
    const across = x + 9 - (z - 96) * .34;
    return 1 - smoothstep(Math.hypot(across / 28, (z - 96) / 14), .78, 1.05);
  };
  const lower = (x, z) => {
    const clearance = 6.4 * (1 - smoothstep(Math.abs(z - 27 + x * .22), 5, 17));
    return ground(ox + x, oz + z) - floor - .35 + clearance;
  };
  const upper = (x, z) => {
    const north = 1 - smoothstep(Math.hypot((x - 13) / 64, (z + 75) / 91), .16, 1.15);
    const south = 1 - smoothstep(Math.hypot((x + 48) / 115, (z - 101) / 72), .18, 1.12);
    const towardMemorial = smoothstep(x, -3, 38) * (1 - smoothstep(Math.abs(z + 1), 49, 108));
    const profile = .54 + .46 * Math.max(north, south) - .23 * towardMemorial;
    return Math.min(height, height * profile + 1.4 * lawn(x, z));
  };
  const add = (x, y, z, row, grass, shade = 1) => {
    const m = color.length / 3;
    // Stagger the panel tone by course. The finishes share the same solid material.
    const panel = Math.floor((x + z * .37 + row * .83) / 2.4) + 27 * Math.floor(z / 3.1);
    const tone = shade * (1 + .035 * Math.sin(panel * 2.39996 + row * 1.7));
    const base = row === 0 ? concrete : silver;
    position.push(x, y, z);
    color.push(lerp(base.r * tone, turf.r, grass), lerp(base.g * tone, turf.g, grass), lerp(base.b * tone, turf.b, grass));
    finish.push(lerp(row === 0 ? .82 : .56, .95, grass), row === 0 ? 0 : .42 * (1 - grass), 0);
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
      [inset, rise, .84],
      [lerp(inset, nextInset, halfJoint / (nextRise - rise)), rise + halfJoint],
    ];
  });
  const bottom = cap.map(({ x, y: z }) => add(x, lower(x, z), z, 0, 0));
  const top = cap.map(({ x, y: z }) => add(x, upper(x, z), z, courses.length - 1, lawn(x, z)));
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = faces.slice(i, i + 3);
    index.push(bottom[a], bottom[b], bottom[c], top[a], top[c], top[b]);
  }
  const rows = courses.map(([inset, rise, shade], row) => perimeter.map(({ id, a, b, t }) => {
    if (!row) return bottom[id];
    if (row === courses.length - 1) return top[id];
    const { x, y: z } = ring[a].clone().lerp(ring[b], t).lerp(cap[id], inset);
    return add(x, lerp(lower(x, z), upper(x, z), rise), z, row, 0, shade);
  }));
  for (let row = 1; row < rows.length; row++) {
    for (let i = 0; i < perimeter.length; i++) {
      const next = (i + 1) % perimeter.length;
      const a = rows[row - 1][i], b = rows[row - 1][next], c = rows[row][next], d = rows[row][i];
      index.push(a, c, b, a, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries({ position, color, finish })) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  }
  geometry.setIndex(index).computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '동대문디자인플라자';
  mesh.position.set(ox, floor, oz);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
