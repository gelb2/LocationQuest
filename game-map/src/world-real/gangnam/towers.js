// 정본: [강남 고층 부위 표](../../../../design/landmarks/GANGNAM-TOWERS-CANON.md)
// The named towers of 강남역 and 신논현 drawn from their GIS outlines and register heights, with the massing, cladding and crowns of their photographs.
// Every size that the records do not give is an expression value listed in the canon table.
import * as THREE from 'three';

const glass = { rough: .16, metal: .48 }, frame = { rough: .38, metal: .7 }, brick = { rough: .9 }, granite = { rough: .55, metal: .05 };

const centroid = ring => {
  const body = ring.slice(0, -1);
  return [0, 1].map(axis => body.reduce((sum, point) => sum + point[axis], 0) / body.length);
};

/** The ring scaled about its middle by `scale` and moved by `shift`. */
const reshaped = (ring, scale, [sx, sz] = [0, 0]) => {
  const [cx, cz] = centroid(ring);
  return ring.map(([x, z]) => [cx + (x - cx) * scale + sx, cz + (z - cz) * scale + sz]);
};

/** The longest wall's direction: the axis the towers' offsets and splits follow. */
function mainAxis(edges) {
  const long = edges.reduce((best, edge) => edge.length > best.length ? edge : best);
  return [long.tx, long.tz];
}

/** The part of a closed ring on the side of a line where `side(point)` is positive (Sutherland–Hodgman). */
function clipped(ring, side) {
  const body = ring.slice(0, -1), out = [];
  body.forEach((p, i) => {
    const q = body[(i + 1) % body.length], sp = side(p), sq = side(q);
    if (sp >= 0) out.push(p);
    if (sp * sq < 0) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return [...out, out[0]];
}

/** Darken the parts laid since `start` toward `floor`: the street's soot and the shade of the arcade. */
function soot(parts, start, floor, reach = 9, least = .62) {
  for (let i = start; i < parts.position.length / 3; i++) {
    const rise = parts.position[i * 3 + 1] - floor, shade = least + (1 - least) * Math.min(1, Math.max(0, rise / reach)) ** .6;
    for (let k = 0; k < 3; k++) parts.color[i * 3 + k] *= shade;
  }
}

/** A band around a ring: floor slabs, spandrels and cornices stand a little proud of the glass. */
function band(parts, tools, ring, y, height, hex, finish, out = .14) {
  for (const edge of tools.faces(ring)) tools.panel(parts, edge, edge.length / 2, y, edge.length + out * 2, height, hex, finish, { depth: out * 2, inset: -out });
}

/** Vertical mullions or fins along every wall of a ring between two heights. */
function mullions(parts, tools, ring, from, to, spacing, depth, hex, finish = frame, width = .12) {
  for (const edge of tools.faces(ring)) {
    const count = Math.max(1, Math.round(edge.length / spacing));
    for (let i = 1; i < count; i++) tools.panel(parts, edge, edge.length * i / count, (from + to) / 2, width, to - from, hex, finish, { depth, inset: -.02 });
  }
}

/** A curtain-walled volume: glass skin, slab lines every storey, mullions and the lit offices behind at night. */
function curtain(parts, tools, ring, from, to, { skin, line, storey = 4.5, spacing = 1.5, fin = .22, lit = .18, roof = '#596066', louvres = false }) {
  tools.envelope(parts, { ring }, () => from, () => to, skin, roof);
  // Lit floors: a thin glowing layer inside the glass on two of every three storeys.
  for (let y = from + storey * .5, n = 0; y < to - 1; y += storey, n++) {
    band(parts, tools, ring, y, storey * .32, skin, { ...glass, glow: n % 3 === 1 ? 0 : lit }, -.05);
    band(parts, tools, ring, y + storey * .5 - .2, .38, line, frame, .1);
    // Two slim louvres across every storey: the fine horizontal grain of the photographs.
    if (louvres) for (const share of [-.25, .25]) band(parts, tools, ring, y + storey * share, .07, line, frame, .05);
  }
  // Smooth glass: with louvres the mullions are flush hairlines in the glass colour; otherwise they stand out as fins.
  if (louvres) mullions(parts, tools, ring, from, to, spacing * 2, .03, skin, glass, .04);
  else mullions(parts, tools, ring, from, to, spacing, fin, line);
}

/** The floor stones of a forecourt around the base. */
function plinth(parts, tools, ring, floor, hex = '#8a8781') {
  tools.envelope(parts, { ring: reshaped(ring, 1.04) }, () => floor - .4, () => floor + .18, hex, hex);
}

/** 삼성전자 서초사옥, 삼성생명·삼성화재 서초타워: blocks of silver glass stacked off one another, a dark gap between them, an open crown. */
function samsung(parts, shells, ground, local, spec, tools) {
  const [item] = shells, floor = item.baseY, h = item.heightM, start = parts.position.length / 3;
  const edges = tools.faces(item.ring);
  let [ax, az] = mainAxis(edges);
  plinth(parts, tools, item.ring, floor);
  let body = item.ring;
  if (spec.tower) {
    // The tower takes the north end of the outline; the rest is the low glass wing in front of it.
    if (az > 0) [ax, az] = [-ax, -az];
    const run = item.ring.map(([x, z]) => x * ax + z * az), cut = Math.max(...run) - (Math.max(...run) - Math.min(...run)) * spec.tower;
    body = clipped(item.ring, ([x, z]) => x * ax + z * az - cut);
    const wing = clipped(item.ring, ([x, z]) => cut - (x * ax + z * az));
    curtain(parts, tools, wing, floor, floor + spec.wing, { skin: spec.skin, line: spec.line, spacing: spec.spacing, fin: spec.fin });
    band(parts, tools, wing, floor + spec.wing - .3, .6, spec.line, frame, .5);
  }
  let from = floor;
  for (const [index, { to, scale, shift }] of spec.tiers.entries()) {
    const ring = reshaped(body, scale, [ax * shift, az * shift]), top = floor + h * to;
    if (index) {
      // The recessed storeys between two blocks read as a dark slot.
      // The storeys between two blocks are set back: shaded glass, not a black band.
      tools.envelope(parts, { ring: reshaped(ring, .93) }, () => from, () => from + 3.6, spec.slot, spec.slot);
      from += 3.6;
    }
    const last = index === spec.tiers.length - 1;
    curtain(parts, tools, ring, from, last ? top - spec.crown : top, { skin: spec.skin, line: spec.line, spacing: spec.spacing, fin: spec.fin, louvres: spec.louvres });
    if (last) {
      // The glass walls rise past the roof into an open frame under a thin cornice.
      for (const edge of tools.faces(ring)) tools.panel(parts, edge, edge.length / 2, top - spec.crown / 2, edge.length, spec.crown, spec.skin, glass, { depth: .45, inset: -.25 });
      mullions(parts, tools, ring, top - spec.crown, top, spec.spacing, spec.fin, spec.line);
      band(parts, tools, ring, top - .35, .7, spec.line, frame, .9);
    }
    from = top;
  }
  // The lobby: darker glass behind a granite base and a steel canopy on the street side.
  const front = tools.frontOf(tools.faces(body), spec.facing);
  tools.panel(parts, front, front.length / 2, floor + 4.6, front.length * .72, 9.2, '#33434d', { ...glass, glow: .5 }, { depth: .4, inset: -.3 });
  tools.panel(parts, front, front.length / 2, floor + 9.6, front.length * .6, .55, '#c9ced2', frame, { depth: 6.5, inset: .2 });
  soot(parts, start, floor);
}

/** A four-cornered outline whose corners step back twice: the vertical brick folds of 교보타워. `ring` runs a, b, c, d. */
function folded(ring, step) {
  const [a, b, c, d] = ring, at = (p, q, r, along, across) => {
    const lu = Math.hypot(q[0] - p[0], q[1] - p[1]), lv = Math.hypot(r[0] - p[0], r[1] - p[1]);
    return [p[0] + (q[0] - p[0]) / lu * along + (r[0] - p[0]) / lv * across, p[1] + (q[1] - p[1]) / lu * along + (r[1] - p[1]) / lv * across];
  };
  const out = [];
  // Each corner, seen from that corner towards its two neighbours: two notches of `step` each.
  for (const [p, next, previous] of [[a, b, d], [b, c, a], [c, d, b], [d, a, c]]) {
    out.push(at(p, previous, next, step * 2, 0), at(p, previous, next, step * 2, step), at(p, previous, next, step, step), at(p, previous, next, step, step * 2), at(p, previous, next, 0, step * 2));
  }
  return [...out, out[0]];
}

/** The four-cornered body of a recorded part: its corners where the outline turns most. */
function corners(ring) {
  const body = ring.slice(0, -1), turn = i => {
    const [p, q, r] = [body[(i + body.length - 1) % body.length], body[i], body[(i + 1) % body.length]];
    const u = [q[0] - p[0], q[1] - p[1]], v = [r[0] - q[0], r[1] - q[1]];
    return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
  };
  const kept = body.map((point, i) => ({ point, i, turn: turn(i) })).sort((x, y) => y.turn - x.turn).slice(0, 4).sort((x, y) => x.i - y.i);
  return kept.map(({ point }) => point);
}

/** 교보타워: two slab towers of dark red brick (OSM parts w304366173, w541900102), the glass block between them (w541900101) a little lower,
 *  their corners folded back, fine courses up the brick, narrow window slits and a glass lantern at the top of both ends. */
function kyobo(parts, shells, ground, local, spec, tools) {
  const [item] = shells, floor = item.baseY, h = item.heightM, top = floor + h, start = parts.position.length / 3;
  const [south, north, middle] = spec.parts.map(ring => ring.map(([lon, lat]) => local(lon, lat)));
  plinth(parts, tools, item.ring, floor, '#7b7470');
  for (const tower of [south, north]) {
    const four = corners(tower), ring = folded(four, spec.step), lantern = top - h * spec.lantern;
    tools.envelope(parts, { ring }, () => floor, () => top, spec.brick, '#4a2a22');
    // Dense horizontal brick louvres across the broad faces: the striped grain of the photograph.
    const broad = tools.faces(ring).filter(edge => edge.length > 6);
    for (let y = floor + 7; y < lantern; y += 1.2) for (const edge of broad) tools.panel(parts, edge, edge.length / 2, y, edge.length, .34, spec.course, brick, { depth: .24, inset: -.12 });
    band(parts, tools, ring, floor + 3.2, 6.4, '#3b2a26', granite, .12);
    // The long faces carry two slits each; the end towards the glass block carries the lantern.
    for (const edge of tools.faces(four.concat([four[0]]))) {
      if (edge.length > 30) for (const share of [.36, .64]) tools.panel(parts, edge, edge.length * share, (floor + 9 + lantern) / 2, .8, lantern - floor - 9, '#1d2427', { ...glass, glow: .22 }, { depth: .3, inset: -.06 });
      else {
        tools.panel(parts, edge, edge.length / 2, (lantern + top) / 2, edge.length - spec.step * 4, top - lantern, '#3c5560', { ...glass, glow: .4 }, { depth: .5, inset: -.1 });
        for (let y = lantern + 2.2; y < top; y += 2.2) tools.panel(parts, edge, edge.length / 2, y, edge.length - spec.step * 4, .18, '#202629', frame, { depth: .7, inset: -.12 });
      }
    }
  }
  // The block between the towers: glass under dark steel transoms, to the 23 storeys of its record.
  const glassTop = floor + h * spec.middle;
  tools.envelope(parts, { ring: middle }, () => floor, () => glassTop, '#4a6470', '#3a4044');
  // Office light behind the glass between the towers: the one lit face of 교보타워 at night.
  for (let y = floor + 6.9; y < glassTop - 2; y += 4.6) band(parts, tools, middle, y, 2.2, '#4a6470', { ...glass, glow: .45 }, -.04);
  for (let y = floor + 4.6; y < glassTop; y += 4.6) band(parts, tools, middle, y, .3, '#25292b', frame, .12);
  mullions(parts, tools, middle, floor, glassTop, 1.8, .2, '#25292b');
  soot(parts, start, floor);
}

export const gangnamTowers = {
  '삼성전자 서초사옥': {
    sources: ['gis_buildings/11650000083670', 'gis_buildings/11650000123850', 'osm/relation/8311185'], facing: 290,
    tower: .58, wing: 27, tiers: [{ to: .34, scale: 1, shift: 0 }, { to: .84, scale: .95, shift: -4.5 }, { to: 1, scale: .88, shift: 3 }], crown: 7.5,
    skin: '#c5ccd1', line: '#e8ecee', slot: '#7f888d', spacing: 1.5, fin: .26, louvres: true, draw: samsung,
  },
  '삼성생명 서초타워': {
    sources: ['gis_buildings/11650000179380'], facing: 290,
    tiers: [{ to: .3, scale: .98, shift: -2 }, { to: .72, scale: .96, shift: 2.2 }, { to: 1, scale: .9, shift: -1.4 }], crown: 4.5,
    skin: '#bcc5cb', line: '#e2e7ea', slot: '#7a8489', spacing: 1.5, fin: .18, louvres: true, draw: samsung,
  },
  '삼성화재 서초타워': {
    sources: ['gis_buildings/11650000172220', 'gis_buildings/11650000014280'], facing: 290,
    tiers: [{ to: .28, scale: .98, shift: 2 }, { to: .7, scale: .96, shift: -2.2 }, { to: 1, scale: .9, shift: 1.4 }], crown: 4.5,
    skin: '#bec7cd', line: '#e2e7ea', slot: '#7a8489', spacing: 1.5, fin: .18, louvres: true, draw: samsung,
  },
  교보타워: {
    sources: ['gis_buildings/11650000162140', 'gis_buildings/11650000138380'], facing: 290,
    brick: '#4f302b', course: '#3f2621', step: 1.6, lantern: .14, middle: 23 / 25.5, draw: kyobo,
    parts: [
      [[127.0237463, 37.5039699], [127.0240044, 37.5040461], [127.0242524, 37.5041193], [127.0243337, 37.5039404], [127.0241699, 37.5038921], [127.023988, 37.5038383], [127.0238291, 37.5037909], [127.0237463, 37.5039699]],
      [[127.023901, 37.5036386], [127.0240598, 37.5036853], [127.0242417, 37.503739], [127.0244048, 37.503787], [127.0244912, 37.5036019], [127.0239873, 37.5034538], [127.023901, 37.5036386]],
      [[127.023988, 37.5038383], [127.0241699, 37.5038921], [127.0242417, 37.503739], [127.0240598, 37.5036853], [127.023988, 37.5038383]],
    ],
  },
};

void THREE;
