// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, stone } from '../facade-kit.js';

const concrete = '#62666a', alloy = '#c9b58e';

function plantRoom(parts, front, roof, top) {
  const { a: [x, z], tx, tz, nx, nz, length } = front;
  const room = [[.25,7], [.75,7], [.75,18], [.25,18], [.25,7]].map(([s, d]) =>
    [x + tx * length * s - nx * d, z + tz * length * s - nz * d]);
  envelope(parts, { ring: room }, flat(roof), flat(top - .35), '#b5b9b6', null);
  for (const e of faces(room)) {
    for (let j = 0; j < 5; j++) panel(parts, e, e.length / 2, roof + 1.3 + j * .34, e.length * .76, .2, '#596467', metal);
  }
  envelope(parts, { ring: offset(room, -.35) }, flat(top - .35), flat(top), concrete, '#939996');
}

// Data: OSM main block (19 floors, 91.6 m) and annex (74 m).
// Visual estimates: 4.8 m plant room, deep off-white ribs and a teal annex with silver fins.
export function drawGovComplex(parts, { rings, floor, top, spec }) {
  rings.forEach((ring, i) => {
    const main = i === 0, cap = main ? top - 4.8 : floor + spec.annex;
    const roof = cap - 1.25, entry = floor + 6, levels = main ? spec.storeys - 1 : 16;
    const edges = faces(ring), front = frontOf(edges, spec.facing);
    const frame = main ? concrete : alloy, finish = main ? stone : metal;
    const lobby = offset(ring, .65);
    envelope(parts, { ring: lobby }, flat(floor), flat(entry), '#283d43', null, glass);
    for (const e of faces(lobby)) grid(parts, e, floor, entry, 2.4, 3.9, '#758586', { width: .12 });
    envelope(parts, { ring }, flat(entry), flat(roof), main ? '#2b3338' : '#9b7b4c', null, glass);
    const belt = offset(ring, main ? -.35 : -.09);
    for (let j = 0; j < levels; j++) {
      const y = entry + (roof - entry) * j / levels;
      envelope(parts, { ring: belt }, flat(y), flat(y + (main ? 1.15 : .51)), main ? '#bdc2c0' : '#365562', null, finish);
    }
    for (const e of edges) {
      const bays = Math.max(1, Math.round(e.length / (main ? 2.7 : 1.65)));
      for (let j = 0; j < bays; j++) {
        const at = j * e.length / bays, broad = j === 0 || j % (main ? 3 : 5) === 0;
        const width = main ? (broad ? .94 : .61) : (broad ? .32 : .13);
        panel(parts, e, at, (entry + roof) / 2, width, roof - entry, frame, finish,
          { depth: main ? (broad ? 1.14 : .91) : (broad ? .55 : .24) });
        if (broad) panel(parts, e, at, floor + 3, width, 6, frame, finish, { inset: -.47, depth: 1 });
      }
      panel(parts, e, e.length / 2, entry, e.length, .75, frame, finish, { inset: -.7, depth: 1.6 });
    }
    const width = Math.min(17, front.length * .6);
    panel(parts, front, front.length / 2, floor + 4.4, width, .57, frame, finish, { inset: -.7, depth: 5 });
    panel(parts, front, front.length / 2, floor + 4.1, width - .4, .18, '#536166', metal, { depth: 4.1 });
    envelope(parts, { ring: offset(ring, main ? -1.15 : -.56) }, flat(roof), flat(cap), frame, '#818a8b', finish);
    if (main) plantRoom(parts, front, cap, top);
  });
}
