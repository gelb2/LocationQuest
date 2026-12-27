// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, stone } from '../facade-kit.js';

const beige = '#cdbfa6', trim = '#e0d4be', frame = '#626967';

// Batch the thin window frames and reveals as open faces. Only the visible sides need triangles.
// 층을 넷씩 계산하고 쉰다.
function* ribbonSteps(parts, ring, base, roof, levels) {
  const pitch = (roof - base) / levels;
  const panes = [], frames = [], corners = [], sills = [], heads = [], joints = [];
  const edges = faces(ring);
  let bottom = base;
  const storey = i => {
    const low = base + i * pitch + 1.07, high = low + 1.5;
    envelope(parts, { ring }, flat(bottom), flat(low), beige, null, stone);
    bottom = high;
    for (const { a, tx, tz, nx, nz, length } of edges) {
      const point = (x, y, d = 0) => [a[0] + tx * x + nx * d, y, a[1] + tz * x + nz * d];
      function quad(batch, p, q, r, s) {
        if (tx * nz > tz * nx) batch.push(...p, ...q, ...r, ...p, ...r, ...s);
        else batch.push(...p, ...r, ...q, ...p, ...s, ...r);
      }
      function strip(batch, x0, x1, y0, y1, d) {
        quad(batch, point(x0, y0, d), point(x1, y0, d), point(x1, y1, d), point(x0, y1, d));
      }
      const left = Math.min(.68, length * .15), right = length - left, recess = -.18;
      strip(corners, 0, left, low, high, 0);
      strip(corners, right, length, low, high, 0);
      strip(panes, left, right, low, high, recess);
      quad(sills, point(left, low), point(right, low), point(right, low, recess), point(left, low, recess));
      quad(heads, point(left, high, recess), point(right, high, recess), point(right, high), point(left, high));
      for (const x of [left, right]) {
        const d0 = x === left ? 0 : recess, d1 = x === left ? recess : 0;
        quad(heads, point(x, low, d0), point(x, low, d1), point(x, high, d1), point(x, high, d0));
      }
      const count = Math.max(1, Math.round((right - left) / 1.5));
      for (let j = 1; j < count; j++) {
        const x = left + (right - left) * j / count;
        strip(frames, x - .035, x + .035, low, high, recess + .04);
        if (j % 2 === 0) strip(joints, x - .012, x + .012, high, i + 1 === levels ? roof : low + pitch, .012);
      }
      strip(joints, 0, length, high + .93, high + .96, .012);
    }
  };
  for (let i = 0; i < levels; i++) { storey(i); if (i % 4 === 3) yield; }
  envelope(parts, { ring }, flat(bottom), flat(roof), beige, '#807e75', stone);
  parts.flat(panes, '#2c3438', glass);
  parts.flat(frames, frame, metal);
  parts.flat(corners, beige, stone);
  parts.flat(sills, trim, stone);
  parts.flat(heads, '#9b907c', stone);
  parts.flat(joints, '#ad9f89', stone);
}

function lobby(parts, ring, floor, base, floors, facing) {
  const west = floors === 1, edges = faces(ring);
  // East's western projection forms the three-storey glazed link.
  const front = west ? frontOf(edges, facing) : edges.reduce((best, e) => e.a[0] + e.b[0] < best.a[0] + best.b[0] ? e : best);
  const inner = offset(ring, 1.1), step = (base - floor) / floors;
  envelope(parts, { ring }, flat(floor), flat(floor + .18), '#91897c', '#b2a792');
  envelope(parts, { ring: inner }, flat(floor + .18), flat(base), '#39515a', null, glass);
  for (const e of faces(inner)) {
    grid(parts, e, floor + .18, base, 1.8, 0, '#83908f', { width: .09, band: .26 });
  }
  for (let i = 1; i < floors; i++) {
    const y = floor + i * step;
    envelope(parts, { ring: offset(ring, .88) }, flat(y - .18), flat(y + .18), frame, null, metal);
  }
  for (const e of edges) {
    const bays = e === front ? 2 * Math.max(1, Math.round(e.length / 15)) : Math.max(1, Math.round(e.length / 7.5));
    for (let j = 0; j < bays; j++) {
      panel(parts, e, (j + .5) * e.length / bays, (floor + base) / 2, .68, base - floor, beige, stone, { inset: -.82, depth: .82 });
    }
  }
  const lip = offset(ring, -.14);
  envelope(parts, { ring: lip }, flat(base - .42), flat(base), trim, '#b6a993');
  // The shared material draws both sides of the soffit.
  const soffit = [];
  const innerEdges = faces(inner);
  for (const [i, e] of faces(lip).entries()) {
    const inset = innerEdges[i];
    for (const [x, z] of [e.a, inset.a, inset.b, e.a, inset.b, e.b]) soffit.push(x, base - .42, z);
  }
  parts.flat(soffit, '#a59984', stone);
  const mid = front.length / 2, width = Math.min(18, front.length * .88);
  panel(parts, front, mid, floor + 4, width, .22, frame, metal, { inset: -1.12, depth: 4 });
  panel(parts, front, mid, floor + 4.22, width + .36, .26, trim, stone, { inset: -1.12, depth: 4.2 });
}

function rooftop(parts, ring, roof, cap) {
  const parapet = roof + 1.3;
  const holes = [offset(ring, .48)];
  envelope(parts, { ring, holes }, flat(roof), flat(parapet - .16), beige, null);
  envelope(parts, { ring: offset(ring, -.08), holes }, flat(parapet - .16), flat(parapet), trim, trim);
  const edge = faces(ring).reduce((best, e) => e.length > best.length ? e : best);
  const mid = edge.length / 2;
  const height = cap - roof - .64;
  for (const at of [mid - 6, mid + 6]) {
    panel(parts, edge, at, roof + .22, 10.6, .44, '#aaa190', stone, { inset: -20, depth: 8 });
    panel(parts, edge, at, roof + .44 + height / 2, 10, height, '#737b79', metal, { inset: -19.7, depth: 7.4 });
    for (let j = 0; j < 5; j++) {
      panel(parts, edge, at, roof + .44 + (j + .5) * height / 5, 9.6, .1, '#414847', metal, { inset: -12.35, depth: .18 });
    }
    panel(parts, edge, at, cap - .1, 10.3, .2, '#b3b7ae', metal, { inset: -19.85, depth: 7.7 });
  }
}

// Heights and outlines follow the building records. Lobby setbacks, joints and plant sizes are visual estimates.
export function* drawKt(parts, { rings, floor, top, ground, spec }) {
  for (const [i, ring] of rings.entries()) {
    const west = i === 0, floors = west ? 1 : 3;
    const cap = west ? floor + spec.west : top, roof = cap - (west ? 4.5 : 3.1);
    const base = floor + (west ? 7.4 : 15.6);
    lobby(parts, ring, floor, base, floors, spec.facing);
    yield* ribbonSteps(parts, ring, base, roof, (west ? 15 : spec.storeys) - floors);
    rooftop(parts, ring, roof, cap);
    yield;
  }
}
