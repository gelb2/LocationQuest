// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, stone } from '../facade-kit.js';

const sand = '#d2d0c9', iron = '#373e40';

// Flat-sided members need only four walls and a cap at this scale.
function upright(parts, e, at, y, h, width, depth, inset, color, finish) {
  const ring = [[-1,0], [1,0], [1,1], [-1,1], [-1,0]].map(([side, end]) => {
    const along = at + side * width / 2, out = inset + end * depth;
    return [e.a[0] + e.tx * along + e.nx * out, e.a[1] + e.tz * along + e.nz * out];
  });
  envelope(parts, { ring }, flat(y), flat(y + h), color, color, finish);
}

function fence(parts, ring, floor, ground, facing) {
  const edges = faces(offset(ring, -3)), front = frontOf(edges, facing);
  for (const e of edges) {
    const runs = e === front ? [[0, e.length / 2 - 3], [e.length / 2 + 3, e.length]] : [[0, e.length]];
    for (const [lo, hi] of runs) {
      const bays = Math.ceil((hi - lo) / 2.8);
      for (let j = 0; j <= bays; j++) {
        const at = lo + (hi - lo) * j / bays;
        const x = e.a[0] + at * e.tx, z = e.a[1] + at * e.tz;
        const y = Math.max(floor, ground(x, z));
        upright(parts, e, at, y - .16, 2.68, .14, .14, -.07, iron, metal);
        if (j === bays) break;
        const span = (hi - lo) / bays;
        const bx = x + e.tx * span, bz = z + e.tz * span;
        const by = Math.max(floor, ground(bx, bz));
        for (const h of [.24, 2.25]) {
          parts.bar([x, y + h, z], [bx, by + h, bz], .064, iron, { ...metal, sides: 4 });
        }
        for (let k = 1; k < 8; k++) {
          const u = x + e.tx * span * k / 8, v = z + e.tz * span * k / 8, base = y + (by - y) * k / 8;
          parts.bar([u, base + .12, v], [u, base + 2.45, v], .034, iron, { ...metal, sides: 4 });
        }
      }
    }
  }
}

// Data: one OSM outline, eight floors and 27.43 m overall.
// Visual estimates: pale horizontal bands and recessed window frames, dark pilotis and a 2.5 m iron fence.
export function drawEmbassy(parts, { rings: [ring], floor, top, ground, spec }) {
  const lobby = floor + 4, roof = top - .85, step = (roof - lobby) / (spec.storeys - 1);
  const recessed = offset(ring, 1.35);
  envelope(parts, { ring: recessed }, flat(floor), flat(lobby), '#25383e', null, glass);
  for (const e of faces(recessed)) grid(parts, e, floor, lobby, 2, 2.8, '#716959', { width: .09 });
  envelope(parts, { ring }, flat(lobby), flat(roof), '#536163', null, glass);
  const edges = faces(ring), front = frontOf(edges, spec.facing);
  for (const e of edges) {
    const bays = Math.round(e.length / 4.6);
    for (let j = 0; j < bays; j++) {
      panel(parts, e, (j + .5) * e.length / bays, floor + 2, .65, 4, '#c7b99f', stone, { inset: -.55, depth: .8 });
    }
    panel(parts, e, e.length / 2, lobby, e.length, .62, sand, stone, { depth: 1.94, inset: -1.4 });
    for (let j = 0; j <= bays * 2; j++) {
      upright(parts, e, j * e.length / (bays * 2), lobby, roof - lobby, .13, .19, 0, iron, metal);
    }
    for (let j = 1; j < spec.storeys - 1; j++) {
      panel(parts, e, e.length / 2, lobby + step * j, e.length, 1.36, sand, stone, { depth: .62 });
    }
  }
  panel(parts, front, front.length / 2, floor + 3.2, 9, .32, '#918674', metal, { inset: -1.4, depth: 4 });
  envelope(parts, { ring: offset(ring, -.68) }, flat(roof), flat(top - .18), sand, '#85847a');
  envelope(parts, { ring: offset(ring, -.76) }, flat(top - .18), flat(top), '#f1e7d2', '#949287');
  fence(parts, ring, floor, ground, spec.facing);
}
