// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import * as THREE from 'three';
import { lofted } from '../../mesh-utils.js';
import { frameOf } from '../../../mapped/frame.js';
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, stone } from '../facade-kit.js';

const ash = '#d8d6cb', ivory = '#ece9dc', shadow = '#948e82';

function stage(parts, ring, front, base, top) {
  const { a: [x, z], nx, nz, tx, tz, length } = front;
  const span = Math.max(...ring.map(([u, v]) => (x - u) * nx + (z - v) * nz));
  const fly = [[.18,.55], [.82,.55], [.82,.88], [.18,.88], [.18,.55]].map(([s, d]) =>
    [x + tx * length * s - nx * span * d, z + tz * length * s - nz * span * d]);
  envelope(parts, { ring: fly }, flat(base), flat(top - 1), ash, null);
  for (const edge of faces(fly)) {
    grid(parts, edge, base, top - 1, 4.5, 0, '#c1bdaf', { width: .27, finish: stone });
    panel(parts, edge, edge.length / 2, top - 2, edge.length, .65, '#635f57', metal);
  }
  envelope(parts, { ring: offset(fly, -.5) }, flat(top - 1), flat(top), ivory, '#918e84');
}

/** The great hipped roof of dark metal over the main hall (photographs: Sejong Center 2025, Wikimedia Commons). It reaches
 * 4 m past the walls and rises to a short ridge along the long side. */
function hippedRoof(parts, ring, eave, top) {
  const { x, z, u: [ux, uz], long, wide } = frameOf(ring), l = long + 4, w = wide + 4, ridge = Math.max(2, l - w), rise = Math.min(top - eave, w * .42);
  const at = (a, b, y) => [x + ux * a - uz * b, y, z + uz * a + ux * b];
  const c = [at(-l, -w, eave), at(l, -w, eave), at(l, w, eave), at(-l, w, eave)], r = [at(-ridge, 0, eave + rise), at(ridge, 0, eave + rise)];
  const tri = (...p) => p.flat();
  parts.flat([...tri(c[0], r[0], r[1]), ...tri(c[0], r[1], c[1]), ...tri(c[2], r[1], r[0]), ...tri(c[2], r[0], c[3]), ...tri(c[1], r[1], c[2]), ...tri(c[3], r[0], c[0])], '#55595b', { rough: .45, metal: .55 });
  parts.flat([...tri(c[0], c[1], c[2]), ...tri(c[0], c[2], c[3])].map((v, i) => i % 3 === 1 ? v - .6 : v), '#7d7a72', stone);
  // The fascia along the eaves.
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; parts.add(lofted(new THREE.LineCurve3(new THREE.Vector3(a[0], a[1] - .35, a[2]), new THREE.Vector3(b[0], b[1] - .35, b[2])), () => [.5, .3], 1, 4), undefined, '#3f4244', { rough: .5, metal: .5 }); }
}

// Data: OSM theatre, chamber hall and gallery; six levels, 45 m to the fly tower.
// Visual estimates: pale granite, 25 m piers, stepped brackets and two 16 m wings.
export function drawSejongCenter(parts, { rings, floor, top, spec }) {
  rings.forEach((ring, i) => {
    const main = i === 0, scale = main ? 1 : .5;
    const edges = faces(ring), front = frontOf(edges, i === 1 ? 180 : spec.facing);
    const w = front.length, count = main ? 20 : Math.max(5, Math.round(w / 3));
    const pitch = w / count, pier = Math.min(1.45 * scale, pitch * .42);
    const sill = floor + 2 * scale, lintel = sill + 25 * scale;
    envelope(parts, { ring }, flat(floor), flat(sill), shadow, null);
    envelope(parts, { ring }, flat(sill), flat(lintel), ash, null);
    for (const edge of edges) {
      if (edge === front || edge.length < 9) continue;
      const bays = Math.round(edge.length / 4);
      for (let j = 0; j < bays; j++) {
        panel(parts, edge, (j + .5) * edge.length / bays, sill + 13 * scale, .94, 17 * scale, '#515953', glass);
      }
    }

    const lobby = sill + 5 * scale;
    panel(parts, front, w / 2, (sill + lintel) / 2, w, lintel - sill, '#394441', glass);
    grid(parts, front, sill, lobby, pitch / 2, 3 * scale, '#947b51', { depth: .25, width: .11 });
    // Paired rails cross the narrow vertical lights behind the outer colonnade.
    for (let j = 0; j < 6; j++) for (const gap of [0, .38]) {
      panel(parts, front, w / 2, lobby + (.4 + j * 3.6 + gap) * scale, w, .11 * scale, '#bfad88', metal, { inset: .1 });
    }
    for (let j = 0; j < count; j++) {
      const at = pitch * (j + .5);
      panel(parts, front, at, (lobby + lintel) / 2, pitch * .56, lintel - lobby, ash, stone, { depth: .42 });
      panel(parts, front, at, (sill + lintel) / 2, pier, lintel - sill, ivory, stone, { inset: 2.5 * scale, depth: 1.65 * scale });
      for (let k = 0; k < 3; k++) {
        panel(parts, front, at, lintel - (1.25 - k * .5) * scale, pier * (1.2 + k * .35), .5 * scale,
          k === 1 ? shadow : ash, stone, { depth: (4.45 + k * .41) * scale });
      }
      if (j) panel(parts, front, pitch * j, (lobby + lintel) / 2, .1, lintel - lobby, '#c4b798', metal, { inset: .12 });
    }
    panel(parts, front, w / 2, lobby, w, .45 * scale, '#827460', metal, { depth: 3 * scale });
    panel(parts, front, w / 2, (floor + sill) / 2, w, sill - floor, ash, stone, { depth: 5 * scale });
    for (let j = 1; j < 12; j++) {
      const rise = (sill - floor) * (1 - j / 12);
      panel(parts, front, w / 2, floor + rise / 2, w * .94, rise, '#c5c2b7', stone,
        { inset: (5 + (j - 1) * .58) * scale, depth: .58 * scale });
    }
    for (const [lo, hi, reach, color] of [[0,1,5.6,shadow], [1,3.6,6,ash], [3.6,4,5.8,'#736c60'], [4,5,6.3,ivory]]) {
      const y = lintel + lo * scale, h = (hi - lo) * scale;
      envelope(parts, { ring: offset(ring, -reach * scale * .24) }, flat(y), flat(y + h), color, '#918e84');
      panel(parts, front, w / 2, y + h / 2, w + 4 * scale, h, color, stone, { inset: reach * scale * .24, depth: reach * scale * .76 });
    }
    if (main) { stage(parts, ring, front, lintel + 5, top - 6); hippedRoof(parts, ring, lintel + 5, top + 4); }
  });
}
