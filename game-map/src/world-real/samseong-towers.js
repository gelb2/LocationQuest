// 정본: [삼성 랜드마크 부위 표](../../../design/landmarks/SAMSEONG-LANDMARKS-CANON.md)
// The tall buildings of the World Trade Center block, drawn from their recorded outlines (GIS and OpenStreetMap) and the photographs
// listed in the part tables. Heights come from the building register; the divisions of each face are expression values.
import { frameOf } from '../mapped/frame.js';

const glassFinish = { rough: .1, metal: .62, glow: .22 };
const darkGlass = { rough: .08, metal: .7, glow: .12 };
const aluminium = { rough: .34, metal: .55 };
const stone = { rough: .82 };
const flat = y => () => y;

/** Darkens the parts added since `from` towards the ground: dust and the shade of the street on the lowest metres (vertical ambient occlusion). */
export function groundShade(parts, from, floor, reach = 14, bottom = .62) {
  for (let i = from; i < parts.position.length / 3; i++) {
    const t = Math.min(1, Math.max(0, (parts.position[i * 3 + 1] - floor) / reach)), ao = bottom + (1 - bottom) * t ** .55;
    for (let c = 0; c < 3; c++) parts.color[i * 3 + c] *= ao;
  }
}

/** A frame on the long axis of an outline: a point `a` metres along, `b` across, and the turn of a box lying along it. */
function axes(ring) {
  const f = frameOf(ring), [ux, uz] = f.u, vx = -uz, vz = ux;
  return { ...f, vx, vz, at: (a, b) => [f.x + ux * a + vx * b, f.z + uz * a + vz * b], turn: Math.atan2(-uz, ux) };
}

/** A box `[along, height, across]` centred `a` along and `b` across the frame. */
const slab = (parts, frame, a, b, y, size, hex, finish) => {
  const [x, z] = frame.at(a, b);
  parts.box(size, [x, y, z], hex, { turn: [0, frame.turn, 0], ...finish });
};

/** A curtain wall over every face of an outline: the glass, a storey line at each floor and mullions at `bay` metres. */
export function glassSkin(parts, ring, low, high, { glass, line, mullion, storey, bay = 1.6, finish = glassFinish, faces, lit = 0 }) {
  faces(ring).forEach(edge => {
    const { a: [ax, az], tx, tz, nx, nz, length } = edge, turn = [0, Math.atan2(-tz, tx), 0];
    const at = (along, out) => [ax + tx * along + nx * out, az + tz * along + nz * out];
    const [cx, cz] = at(length / 2, .02);
    parts.box([length, high - low, .04], [cx, (low + high) / 2, cz], glass, { turn, ...finish });
    if (length < 2) return;
    for (let y = low + storey; y < high - .3; y += storey) {
      const [x, z] = at(length / 2, .07);
      parts.box([length, .28, .1], [x, y, z], line, { turn, ...aluminium });
    }
    // Offices lit behind the glass after dusk: about a third of the cells of three bays by one storey, warm light (negative glow).
    const cells = Math.max(1, Math.round(length / (bay * 3)));
    for (let y = low, row = 0; y < high - storey * .5; y += storey, row++) for (let c = 0; c < cells; c++) {
      if (((row * 73 + c * 151 + Math.round(ax * 7)) % 100) / 100 > lit) continue;
      const [x, z] = at(length * (c + .5) / cells, .055);
      parts.box([length / cells * .96, storey * .82, .02], [x, y + storey * .5, z], glass, { turn, rough: .1, metal: .55, glow: -.25 });
    }
    const count = Math.max(1, Math.round(length / bay));
    for (let n = 1; n < count; n++) {
      const [x, z] = at(length * n / count, .08);
      parts.box([.09, high - low, .14], [x, (low + high) / 2, z], mullion, { turn, ...aluminium });
    }
  });
}

/**
 * 트레이드타워 (GIS 11680000280230, 227 m, 54 storeys). A glass slab whose two narrow ends (facing Yeongdong-daero and the west) carry
 * a pair of white aluminium pylons around a dark glass slot. The pylons step back three times on the way up, each step under a
 * sloping cap, and the top band of the east end carries the name.
 */
export function drawTradeTower(parts, [item], ground, local, spec, tools) {
  const start = parts.position.length / 3, y0 = item.baseY, top = y0 + item.heightM, f = axes(item.ring);
  const { stages, slot, crown } = spec, pylon = { ...spec.pylon, width: f.wide * spec.pylon.share };
  const core = f.long - pylon.depth;
  // The glass core runs the full height between the end pylons.
  const coreRing = [[-core, -f.wide], [core, -f.wide], [core, f.wide], [-core, f.wide], [-core, -f.wide]].map(([a, b]) => f.at(a, b));
  tools.envelope(parts, { ring: coreRing }, tools.foundation(item, ground), flat(top - crown.height), spec.glass, spec.roof);
  glassSkin(parts, coreRing, y0 + 6, top - crown.height, { ...spec, faces: tools.faces });
  // The crown: a solid band over the core, the mast at its middle.
  slab(parts, f, 0, 0, top - crown.height / 2, [core * 2 + .3, crown.height, f.wide * 2 + .3], spec.pylonColour, aluminium);
  slab(parts, f, 0, 0, top + .6, [core * 1.6, 1.2, f.wide * 1.4], '#8b9295', aluminium);
  for (let n = 0; n < 7; n++) {
    const [x, z] = f.at(0, 0);
    parts.bar([x, top + 1.2 + n * 2, z], [x, top + 3.2 + n * 2, z], .45 - n * .04, n % 2 ? '#e8e6e0' : '#c2332a', { sides: 10, rough: .4, metal: .3 });
  }
  for (const side of [-1, 1]) {
    // Each end: two pylons and the dark slot between them, stepping back stage by stage.
    stages.forEach(([from, to, back], n) => {
      const low = y0 + (top - y0) * from, high = y0 + (top - y0) * to, reach = pylon.depth - back, a = side * (core + reach / 2);
      if (reach <= .5) return;
      for (const across of [-1, 1]) {
        const b = across * (f.wide - pylon.width / 2);
        slab(parts, f, a, b, (low + high) / 2, [reach, high - low, pylon.width], spec.pylonColour, aluminium);
        // Vertical seams of the aluminium panels.
        for (let s = 1; s < 3; s++) slab(parts, f, a, b + (s - 1.5) * pylon.width / 3, (low + high) / 2, [reach + .06, high - low, .08], '#b9bdbd', aluminium);
        // The sloping cap where the pylon steps back.
        const next = stages[n + 1];
        if (next) {
          const drop = Math.min(next[2] - back, reach), [x, z] = f.at(side * (core + reach - drop / 2), b);
          const rise = drop * .9, turn = [0, f.turn, side * -Math.atan2(rise, drop)];
          parts.box([Math.hypot(drop, rise), .5, pylon.width], [x, high + rise / 2 - .25, z], spec.pylonColour, { turn, ...aluminium });
        }
      }
      slab(parts, f, a - side * .4, 0, (low + high) / 2, [reach, high - low, f.wide * 2 - pylon.width * 2 + .1], slot, darkGlass);
      for (let y = low + spec.storey; y < high; y += spec.storey) slab(parts, f, a, 0, y, [reach + .1, .22, f.wide * 2 - pylon.width * 2], '#3c4850', aluminium);
    });
    // The name band on the crown of each end.
    slab(parts, f, side * (core + .2), 0, top - crown.height / 2, [.4, crown.height * .9, f.wide * 2], spec.pylonColour, aluminium);
    slab(parts, f, side * (core + .45), 0, top - crown.height * .45, [.1, crown.height * .32, f.wide * 1.1], '#2a2f33', { rough: .5 });
  }
  // The lobby: a glazed ground storey under a thin canopy on the south side.
  slab(parts, f, 0, -f.wide - 3, y0 + 6.2, [core * 1.4, .45, 6], '#c9cdcc', aluminium);
  slab(parts, f, 0, -f.wide - .1, y0 + 3, [core * 1.9, 6, .2], '#2e3b42', darkGlass);
  groundShade(parts, start, y0);
}

/**
 * 파르나스타워 (OSM w837196098, 대장 183.48 m, 38 storeys). A blue glass box banded at every floor. A tapering slot of darker glass
 * runs down one face from the roof to about the middle of the height; the name stands in letters below the roof on two faces.
 */
export function drawParnasTower(parts, ring, low, high, spec, tools) {
  const start = parts.position.length / 3, f = axes(ring);
  tools.envelope(parts, { ring }, flat(low), flat(high), spec.glass, spec.roof);
  glassSkin(parts, ring, low, high, { ...spec, bay: 1.5, faces: tools.faces });
  // The wedge: on the long face towards Yeongdong-daero, near its south corner (photograph 28).
  const { bearing, from, topWidth, bottomWidth, near } = spec.wedge, steps = 10;
  // The long face whose outward side looks nearest the recorded bearing (east = +x, north = -z).
  const side = Math.sign(f.vx * Math.sin(bearing * Math.PI / 180) - f.vz * Math.cos(bearing * Math.PI / 180)) || 1;
  for (let n = 0; n < steps; n++) {
    const t = (n + .5) / steps, width = topWidth + (bottomWidth - topWidth) * t, h = (high - low) * from / steps;
    slab(parts, f, f.long * near, side * (f.wide + .18), high - (n + .5) * h, [width, h + .02, .3], '#253641', darkGlass);
  }
  // Letters: a band of dark marks under the roof on the two faces seen from the corner.
  slab(parts, f, -f.long * .35, -f.wide - .2, high - 4, [f.long * .7, 2.4, .2], '#e9ecec', { rough: .4, glow: .9 });
  slab(parts, f, f.long + .2, 0, high - 4, [.2, 2.4, f.wide * 1.2], '#e9ecec', { rough: .4, glow: .9 });
  groundShade(parts, start, low, 10, .7);
}

/**
 * 아셈타워 (GIS 11680000280150, 171.28 m, 41 storeys). Blue-green glass over the recorded outline with its curved north-east face;
 * the top storeys step in under a glazed crown.
 */
export function drawAsemTower(parts, [item], ground, local, spec, tools) {
  const start = parts.position.length / 3, y0 = item.baseY, top = y0 + item.heightM, shaft = top - spec.crown;
  tools.envelope(parts, item, tools.foundation(item, ground), flat(shaft), spec.glass, spec.roof);
  glassSkin(parts, item.ring, y0 + 7, shaft, { ...spec, faces: tools.faces });
  const { x, z } = frameOf(item.ring), inset = ratio => item.ring.map(([px, pz]) => [x + (px - x) * ratio, z + (pz - z) * ratio]);
  const crown = inset(.9);
  tools.envelope(parts, { ring: crown }, flat(shaft - .1), flat(top), spec.crownGlass, spec.roof);
  glassSkin(parts, crown, shaft, top, { ...spec, glass: spec.crownGlass, storey: spec.crown / 2, faces: tools.faces });
  // The lobby storey: a darker glazed base behind a band of stone.
  tools.envelope(parts, { ring: inset(.985) }, flat(y0), flat(y0 + 7), '#2c3a42', spec.roof);
  groundShade(parts, start, y0);
}

/** Punched windows in a light stone wall: the grid of a hotel's rooms on every face of an outline, lit at night. */
export function punchedWall(parts, ring, low, high, { wall, window: pane, storey, bay, faces }) {
  faces(ring).forEach(edge => {
    const { a: [ax, az], tx, tz, nx, nz, length } = edge, turn = [0, Math.atan2(-tz, tx), 0];
    const at = (along, out) => [ax + tx * along + nx * out, az + tz * along + nz * out];
    const count = Math.floor(length / bay);
    if (count < 1) return;
    for (let y = low + storey * .55; y < high - storey * .4; y += storey) {
      for (let n = 0; n < count; n++) {
        const [x, z] = at((n + .5) * length / count, .05);
        parts.box([bay * .5, storey * .56, .08], [x, y, z], pane, { turn, rough: .12, metal: .45, glow: ((n * 37 + Math.round(y) * 11) % 10) < 5 ? -.7 : .1 });
      }
    }
    // Vertical piers between the window columns.
    const [mx, mz] = at(length / 2, .02);
    parts.box([length, high - low, .03], [mx, (low + high) / 2, mz], wall, { turn, ...stone });
  });
}

export { stone as towerStone, aluminium as towerMetal };

/** A glass tower on its recorded outline: dark lobby storey, curtain wall, a crown band that carries the name at night. */
export function drawGlassBlock(parts, shells, ground, local, spec, tools) {
  for (const item of shells) {
    const start = parts.position.length / 3, y0 = item.baseY, top = y0 + item.heightM, lobby = spec.lobby ?? 6;
    tools.envelope(parts, item, tools.foundation(item, ground), flat(top), spec.glass, spec.roof);
    glassSkin(parts, item.ring, y0 + lobby, top - (spec.crown ?? 0), { ...spec, faces: tools.faces });
    tools.faces(item.ring).forEach(edge => {
      const { a: [ax, az], tx, tz, nx, nz, length } = edge, turn = [0, Math.atan2(-tz, tx), 0], at = out => [ax + tx * length / 2 + nx * out, az + tz * length / 2 + nz * out];
      const [lx, lz] = at(.25);
      parts.box([length, lobby, .3], [lx, y0 + lobby / 2, lz], '#252d32', { turn, ...darkGlass });
      if (spec.crown) {
        const [cx, cz] = at(.12);
        parts.box([length, spec.crown, .2], [cx, top - spec.crown / 2, cz], spec.crownColour ?? spec.line, { turn, ...aluminium });
      }
      if (spec.slashes && length > 8) {
        // Diagonal bands of dark glass across the white panels (현대아이파크타워, photograph table).
        for (const [from, rise] of spec.slashes) {
          const [sx, sz] = at(.18), span = Math.hypot(length, rise * item.heightM);
          parts.box([span * .92, 1.6, .2], [sx, y0 + item.heightM * from, sz], '#2b343a', { turn: [0, turn[1], Math.atan2(rise * item.heightM, length) * (from > .5 ? -1 : 1)], ...darkGlass });
        }
      }
    });
    groundShade(parts, start, y0);
  }
}

/** A stone tower with punched windows: lobby glass, rooms or offices above and a plain crown. */
/** The outline with the longest edge facing `facing` bowed outwards by `sagitta` metres: a hotel's curved front (웨스틴, photographs 07·08). */
function bowed(ring, { facing, sagitta }, faces, frontOf) {
  const edge = frontOf(faces(ring), facing), i = ring.findIndex(([x, z]) => x === edge.a[0] && z === edge.a[1]);
  if (i < 0) return ring;
  const arc = Array.from({ length: 11 }, (_, k) => {
    const t = (k + 1) / 12, bulge = sagitta * Math.sin(Math.PI * t);
    return [edge.a[0] + edge.tx * edge.length * t + edge.nx * bulge, edge.a[1] + edge.tz * edge.length * t + edge.nz * bulge];
  });
  return [...ring.slice(0, i + 1), ...arc, ...ring.slice(i + 1)];
}

export function drawPunchedBlock(parts, shells, ground, local, spec, tools) {
  for (const original of shells) {
    const item = spec.bow ? { ...original, ring: bowed(original.ring, spec.bow, tools.faces, tools.frontOf) } : original;
    const start = parts.position.length / 3, y0 = item.baseY, top = y0 + item.heightM, lobby = spec.lobby ?? 7;
    tools.envelope(parts, item, tools.foundation(item, ground), flat(top), spec.wall, spec.roof);
    punchedWall(parts, item.ring, y0 + lobby, top - (spec.crown ?? 0), { ...spec, faces: tools.faces });
    tools.faces(item.ring).forEach(edge => {
      const { a: [ax, az], tx, tz, nx, nz, length } = edge, turn = [0, Math.atan2(-tz, tx), 0];
      parts.box([length, lobby, .3], [ax + tx * length / 2 + nx * .2, y0 + lobby / 2, az + tz * length / 2 + nz * .2], '#2a3236', { turn, ...darkGlass });
      if (spec.crown) parts.box([length, spec.crown, .16], [ax + tx * length / 2 + nx * .1, top - spec.crown / 2, az + tz * length / 2 + nz * .1], spec.crownWall ?? spec.wall, { turn, ...stone });
    });
    // The name on the crown of the front (웨스틴: photograph 08 shows the hotel's name lit across the top of its curved face).
    if (spec.sign) {
      // Placed on the original front edge, moved out by the bow so it sits on the curved face.
      const front = tools.frontOf(tools.faces(original.ring), spec.sign.facing), { a: [ax, az], tx, tz, nx, nz, length } = front, turn = [0, Math.atan2(-tz, tx), 0];
      const out = (spec.bow?.sagitta ?? 0) + .4, [x, z] = [ax + tx * length / 2 + nx * out, az + tz * length / 2 + nz * out];
      parts.box([Math.min(length * .8, spec.sign.width), spec.sign.height, .25], [x, top - spec.sign.below, z], '#f3efe4', { turn, rough: .4, glow: -1.6 });
    }
    groundShade(parts, start, y0);
  }
}
