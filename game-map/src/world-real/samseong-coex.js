// 정본: [삼성 랜드마크 부위 표](../../../design/landmarks/SAMSEONG-LANDMARKS-CANON.md)
// 코엑스 (GIS 11680000280170 39.02 m, 11680000280210 28.5 m) and 코엑스 신한카드 아티움 (GIS 11680000280220 39.9 m), from the recorded
// outlines and photographs 08, 09, 15, 16 and 28. Divisions, colours and the gate are expression values.
import * as THREE from 'three';
import { laidSoFar } from './parts.js';
import { groundShade } from './samseong-towers.js';

const metal = { rough: .38, metal: .5 };
const glass = { rough: .1, metal: .6, glow: .25 };
const flat = y => () => y;

/** A strip along an edge: `along` metres from its start, `out` metres in front, `[width, height, depth]`. */
function strip(parts, edge, along, out, y, size, hex, finish) {
  const { a: [ax, az], tx, tz, nx, nz } = edge;
  parts.box(size, [ax + tx * along + nx * out, y, az + tz * along + nz * out], hex, { turn: [0, Math.atan2(-tz, tx), 0], ...finish });
}

/** The two convention halls: a glazed lower storey, ribbed aluminium above, a shallow vaulted roof, and the street gate. */
export function drawCoex(parts, shells, ground, local, spec, tools) {
  const { envelope, faces, foundation, frontOf } = tools;
  const start = laidSoFar(parts);
  for (const item of shells) {
    const y = item.baseY, top = y + item.heightM, edges = faces(item.ring);
    envelope(parts, item, foundation(item, ground), flat(top), spec.wall, spec.roof);
    const glassHeight = Math.max(spec.glassHeight, item.heightM - spec.eaveDrop + 1);
    for (const edge of edges.filter(({ length }) => length > 3)) {
      // Glass up to the eave behind slim mullions (photograph 08).
      strip(parts, edge, edge.length / 2, .05, y + glassHeight / 2, [edge.length, glassHeight, .1], spec.glass, glass);
      const bays = Math.max(1, Math.round(edge.length / 3));
      for (let n = 1; n < bays; n++) strip(parts, edge, edge.length * n / bays, .12, y + glassHeight / 2, [.12, glassHeight, .16], spec.trim, metal);
      for (let h = y + 5.5; h < y + glassHeight; h += 5.5) strip(parts, edge, edge.length / 2, .12, h, [edge.length, .25, .16], spec.trim, metal);
      // The lit halls behind the glass after dusk: about half the bays of the two lower storeys.
      for (let n = 0; n < bays; n++) if ((n * 7 + Math.round(edge.a[0])) % 10 < 6) strip(parts, edge, edge.length * (n + .5) / bays, .03, y + 5, [edge.length / bays * .9, 9, .02], spec.glass, { rough: .1, metal: .5, glow: -.6 });
      // Horizontal aluminium ribs over the closed upper wall.
      for (let h = y + glassHeight + 1.2; h < top - 1; h += 1.6) strip(parts, edge, edge.length / 2, .08, h, [edge.length, .22, .16], spec.rib, metal);
      // The deep dark eave of the roof, sloping down to its lip (photograph 08).
      const { a: [ax, az], tx, tz, nx, nz } = edge, lip = top - spec.eaveDrop;
      const at = (along, out, y) => [ax + tx * along + nx * out, y, az + tz * along + nz * out];
      const a = at(-spec.eave * .2, 0, top + .4), b = at(edge.length + spec.eave * .2, 0, top + .4), c = at(edge.length + spec.eave * .2, spec.eave, lip), d = at(-spec.eave * .2, spec.eave, lip);
      parts.flat([a, c, b, a, d, c].flat(), spec.eaveColour, metal);
      parts.flat([a, b, c, a, c, d].flat(), spec.eaveColour, metal);
      strip(parts, edge, edge.length / 2, spec.eave, lip - .4, [edge.length + spec.eave * .4, .8, .3], '#2b2f31', metal);
    }
    // A shallow vault over the larger hall, running along its long axis.
    if (item.heightM > 35) vault(parts, item, top, spec);
  }
  // The north entrance on Bongeunsa-ro (photograph 08): a thin dark roof plate cantilevered far out over the glazed hall,
  // rising towards its tip on slender columns, and the tall glass portal on the Asem-ro side.
  canopy(parts, frontOf(faces(shells[0].ring), spec.canopy.facing), shells[0].baseY, spec.canopy);
  portal(parts, frontOf(faces(shells[0].ring), spec.portal.facing), shells[0].baseY, spec.portal);
  // The street gate on Yeongdong-daero: a tall glass hall between the blocks under a canopy with the name.
  const main = shells[0], front = frontOf(faces(main.ring), spec.facing), y = main.baseY, mid = front.length * spec.gate.at;
  strip(parts, front, mid, 1.2, y + spec.gate.height / 2, [spec.gate.width, spec.gate.height, 2.4], spec.glass, glass);
  for (let n = -3; n <= 3; n++) strip(parts, front, mid + n * spec.gate.width / 7, 2.45, y + spec.gate.height / 2, [.2, spec.gate.height, .3], spec.trim, metal);
  strip(parts, front, mid, spec.gate.canopy / 2 + 2.4, y + 6.4, [spec.gate.width + 4, .7, spec.gate.canopy], '#c7cac8', metal);
  strip(parts, front, mid, spec.gate.canopy + 2.5, y + 7.3, [spec.gate.width * .55, 1.5, .2], '#f2f2ee', { rough: .3, glow: .9 });
  // Stainless cone on the forecourt (photograph 15), rings of green trim.
  const [cx, cz] = [front.a[0] + front.tx * (mid - spec.gate.width) + front.nx * 14, front.a[1] + front.tz * (mid - spec.gate.width) + front.nz * 14], base = ground(cx, cz);
  parts.add(new THREE.LatheGeometry([[0, 0], [1.1, 0], [.9, 2], [.35, 12], [.12, 14.5], [0, 14.5]].map(([r, h]) => new THREE.Vector2(r, h)), 20), [cx, base, cz], '#c4c8ca', { rough: .2, metal: .85 });
  for (const h of [3, 6.5, 10]) parts.add(new THREE.TorusGeometry(1 - h * .055, .05, 6, 20).rotateX(Math.PI / 2), [cx, base + h, cz], '#2f6e4c', metal);
  parts.add(new THREE.TorusGeometry(2.2, .35, 8, 24).rotateX(Math.PI / 2), [cx, base + .4, cz], '#2f6e4c', { rough: .6 });
  groundShade(parts, start, main.baseY);
}

function canopy(parts, edge, y, { reach, low, high, thick, over, under, columns }) {
  const { a: [ax, az], tx, tz, nx, nz, length } = edge, at = (along, out, h) => [ax + tx * along + nx * out, y + h, az + tz * along + nz * out];
  const from = -over, to = length + over;
  // Top and underside of the plate as two skins, the edge band between them.
  const rows = [0, .5, 1].map(t => [from, to].map(along => at(along, reach * t, low + (high - low) * t ** 1.4)));
  parts.skin(rows.map(row => row.map(([x, h, z]) => [x, h + thick, z])), over ? '#2b2f33' : '#2b2f33', { rough: .4, metal: .5 });
  parts.skin(rows.map(row => row.toReversed()), under, { rough: .6, metal: .3, glow: .2 });
  const tip = rows[2];
  parts.flat([tip[0], tip[1], [tip[1][0], tip[1][1] + thick, tip[1][2]], tip[0], [tip[1][0], tip[1][1] + thick, tip[1][2]], [tip[0][0], tip[0][1] + thick, tip[0][2]]].flat(), '#3a3f43', { rough: .4, metal: .5 });
  for (let n = 0; n <= columns; n++) {
    const along = from + (to - from) * n / columns, [x, h, z] = at(along, reach * .78, low + (high - low) * .78 ** 1.4);
    parts.bar([x, y, z], [x, h, z], .32, '#c9cccb', { sides: 12, rough: .35, metal: .6 });
  }
}

function portal(parts, edge, y, { at: share, width, height, depth }) {
  const mid = edge.length * share;
  strip(parts, edge, mid, depth / 2, y + height / 2, [width, height, depth], '#2f4650', glass);
  for (let n = -4; n <= 4; n++) strip(parts, edge, mid + n * width / 8, depth + .05, y + height / 2, [.25, height, .3], '#c3c7c6', metal);
  for (let h = y + 4.5; h < y + height; h += 4.5) strip(parts, edge, mid, depth + .05, h, [width, .3, .3], '#c3c7c6', metal);
  strip(parts, edge, mid, depth / 2, y + height + .6, [width + 2, 1.2, depth + 2], '#3a3f43', metal);
}

function vault(parts, item, top, spec) {
  const xs = item.ring.map(([x]) => x), zs = item.ring.map(([, z]) => z);
  // The vault follows the outline's frame (frameOf would do for a rectangle; the convention hall is one).
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const edges = item.ring.slice(1).map((b, i) => [item.ring[i], b]).sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]));
  const [[ax, az], [bx, bz]] = edges[0], length = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / length, uz = (bz - az) / length;
  const along = item.ring.map(([x, z]) => (x - cx) * ux + (z - cz) * uz), across = item.ring.map(([x, z]) => -(x - cx) * uz + (z - cz) * ux);
  const half = (Math.max(...along) - Math.min(...along)) / 2 - 3, wide = (Math.max(...across) - Math.min(...across)) / 2 - 3;
  const grid = Array.from({ length: 9 }, (_, i) => Array.from({ length: 13 }, (_, j) => {
    const a = -half + 2 * half * i / 8, b = -wide + 2 * wide * j / 12, rise = spec.vault * Math.cos(b / wide * Math.PI / 2);
    return [cx + ux * a - uz * b, top + rise, cz + uz * a + ux * b];
  }));
  parts.skin(grid, spec.vaultColour, metal);
  // Standing seams across the vault.
  for (let i = 0; i <= 8; i += 2) for (let j = 0; j < 12; j++) parts.bar(grid[i][j], grid[i][j + 1], .12, '#9aa0a2', { sides: 4, ...metal });
}

/**
 * 아티움 (SMTOWN 코엑스 아티움, 6 storeys): dark glass with a large media wall on the corner facing the crossing of Teheran-ro and
 * Yeongdong-daero (photograph 28). The screen shows a still of coloured blocks; it lights at dusk.
 */
export function drawArtium(parts, [item], ground, local, spec, tools) {
  const { envelope, faces, foundation, frontOf } = tools, y = item.baseY, top = y + item.heightM, start = laidSoFar(parts);
  envelope(parts, item, foundation(item, ground), flat(top), spec.wall, spec.roof);
  const edges = faces(item.ring);
  for (const edge of edges.filter(({ length }) => length > 3)) {
    strip(parts, edge, edge.length / 2, .05, (y + top) / 2, [edge.length, top - y - .6, .1], '#33434b', glass);
    for (let h = y + 6.6; h < top; h += 5.5) strip(parts, edge, edge.length / 2, .1, h, [edge.length, .3, .14], '#7d8a90', metal);
  }
  const palette = ['#f2c14e', '#e85d75', '#4fb3d9', '#f4f1ea', '#7a5cff', '#2fbf71'];
  for (const [k, bearing] of spec.screens.entries()) {
    const screen = frontOf(edges, bearing), width = Math.min(screen.length * .8, 30), height = (top - y) * .62, low = y + 8;
    strip(parts, screen, screen.length / 2, .35, low + height / 2, [width + 1, height + 1, .5], '#1d2124', metal);
    const cols = 8, rows = 5;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const hex = palette[(i * 3 + j * 5 + k * 2 + (i > 4 ? 2 : 0)) % palette.length];
      strip(parts, screen, screen.length / 2 - width / 2 + (i + .5) * width / cols, .62, low + (j + .5) * height / rows, [width / cols + .02, height / rows + .02, .08], hex, { rough: .5, glow: 1.6 });
    }
  }
  groundShade(parts, start, y);
}
