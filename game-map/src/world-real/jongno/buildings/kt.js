// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, stone } from '../facade-kit.js';

const rose = '#d2b5a3', silver = '#a7b1b6';

function entrance(parts, front, floor, west) {
  const w = Math.min(front.length * .86, west ? 18 : 26);
  const mid = front.length / 2, h = west ? 4.3 : 8.8, reach = west ? 1.4 : 3.8;
  const sill = floor + .18;
  panel(parts, front, mid, floor + .09, w + 2, .18, '#928d86', stone, { inset: -.8, depth: reach + 2 });
  panel(parts, front, mid, sill + h / 2, w, h, '#35525c', glass, { inset: -.8, depth: reach + .8 });
  const line = { ...front, a: [front.a[0] + front.nx * reach, front.a[1] + front.nz * reach] };
  grid(parts, line, sill, sill + h, 1.6, h / 2, silver, { from: mid - w / 2, to: mid + w / 2, width: .12 });
  for (const y of west ? [h] : [h / 2, h]) {
    panel(parts, front, mid, sill + y, w + 1, .4, west ? rose : silver, west ? stone : metal,
      { inset: -.82, depth: reach + (y === h ? 1.42 : 3.2) });
  }
}

// Data: OSM West (15 floors, 69.3 m) and East (25 floors, 110 m).
// Visual estimates: pink granite square bays, graphite glazing, aluminium blades and a two-storey entry link.
export function drawKt(parts, { rings, floor, top, spec }) {
  rings.forEach((ring, i) => {
    const west = i === 0, cap = west ? floor + spec.west : top;
    const roof = cap - 1.25, base = floor + (west ? 5.7 : 9.6);
    const levels = west ? 14 : spec.storeys - 2;
    const frame = west ? rose : silver, finish = west ? stone : metal;
    const lower = offset(ring, .72);
    envelope(parts, { ring: lower }, flat(floor), flat(base), '#253940', null, glass);
    for (const e of faces(lower)) grid(parts, e, floor, base, 2.3, west ? 3.8 : 4.8, '#64757b');
    envelope(parts, { ring }, flat(base), flat(roof), west ? '#49464a' : '#34424f', null, glass);
    const spandrel = offset(ring, west ? -.54 : -.12);
    for (let j = 0; j < levels; j++) {
      const y = base + (roof - base) * j / levels;
      envelope(parts, { ring: spandrel }, flat(y), flat(y + (west ? 1.52 : .76)), west ? rose : '#253441', null, finish);
    }
    const edges = faces(ring);
    for (const e of edges) {
      const bays = Math.max(1, Math.round(e.length / (west ? 4 : 1.48)));
      for (let j = 0; j < bays; j++) {
        const at = j * e.length / bays, major = j % (west ? 2 : 4) === 0;
        panel(parts, e, at, (base + roof) / 2, west ? 1.04 : .16, roof - base, frame, finish,
          { depth: west ? .61 : major ? .69 : .41 });
        if (major) panel(parts, e, at, (floor + base) / 2, west ? 1.14 : .42, base - floor, frame, finish, { inset: -.5, depth: .86 });
      }
      panel(parts, e, e.length / 2, base, e.length, .64, west ? '#b99a89' : '#63717a', finish, { inset: -.8, depth: 1.6 });
    }
    entrance(parts, frontOf(edges, spec.facing), floor, west);
    envelope(parts, { ring: offset(ring, -.7) }, flat(roof), flat(cap - .3), frame, null, finish);
    envelope(parts, { ring: offset(ring, -.82) }, flat(cap - .3), flat(cap), west ? '#e0c9b6' : '#586570', '#80868a', finish);
  });
}
