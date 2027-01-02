// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import { BufferAttribute } from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { deckDepth, sections } from '../mapped/viaducts.js';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { cellSpanSteps } from './part-spans.js';
import { inMainSpan, laneMargin, medianMargin } from './han-structures.js';

const barrier = 1.05, slab = .35, paint = .05, walled = 3.2;

const mix = (a, b, t) => a + (b - a) * t;
/** A point of a cross-section: `in_` metres from its left edge towards the right (from the right edge when `side` is -1), `up` metres over the deck. */
const spot = (row, side, in_, up) => {
  const [from, to] = side > 0 ? [row.l, row.r] : [row.r, row.l], wide = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  return [from[0] + (to[0] - from[0]) * in_ / wide, row.y + up, from[1] + (to[1] - from[1]) * in_ / wide];
};
const widthOf = row => Math.hypot(row.r[0] - row.l[0], row.r[1] - row.l[1]);

/** Two triangles; the concrete is drawn from both sides, so the winding only matters for the asphalt, which `up` turns to the sky. */
function quad(batch, a, b, c, d, uv = [[0, 0], [1, 0], [1, 1], [0, 1]], up = false) {
  const turned = up && (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) < 0;
  if (turned) { [b, d] = [d, b]; uv = [uv[0], uv[3], uv[2], uv[1]]; }
  batch.triangle(a, b, c, [uv[0], uv[1], uv[2]]);
  batch.triangle(a, c, d, [uv[0], uv[2], uv[3]]);
  return turned;
}

/** The outline of one side of a deck from the top of its barrier down to the soffit, as [metres in from the edge, metres over the deck]. */
function outline(kind, wide, edge) {
  const deep = -deckDepth[kind];
  // 고가 선로는 난간을 따로 그리고, 옆면은 한 번만 꺾는다.
  if (kind === 'rail') return [[0, 0], [0, -slab], [Math.min(.25 * wide, 2.9), -deckDepth.viaduct]];
  const girder = kind === 'viaduct' ? [[0, -slab], [Math.min(.17 * wide, 1.9), -.62], [Math.min(.25 * wide, 2.9), deep]] : [[0, deep]];
  return edge ? [[0, 0], ...girder] : [[.42, 0], [.24, barrier], [0, barrier], ...girder];
}

function deckSides(concrete, strip, rows, s, parapets) {
  const kind = strip.rail ? 'rail' : strip.kind;
  for (const side of [1, -1]) {
    const edgeOf = row => side > 0 ? row.left : row.right;
    for (let index = 1; index < rows.length; index++) {
      const [a, b] = [rows[index - 1], rows[index]], edge = edgeOf(a) && edgeOf(b) ? 1 : 0;
      const bare = strip.foot || strip.rail || edge, from = outline(kind, widthOf(a), bare), to = outline(kind, widthOf(b), bare);
      if (strip.rail && !edge) quad(parapets, spot(a, side, .1, 0), spot(b, side, .1, 0), spot(b, side, .1, barrier), spot(a, side, .1, barrier), [[s[index - 1] / 5, 0], [s[index] / 5, 0], [s[index] / 5, .2], [s[index - 1] / 5, .2]]);
      let down = 0;
      for (let part = 1; part < from.length; part++) {
        const step = Math.hypot(from[part][0] - from[part - 1][0], from[part][1] - from[part - 1][1]), [u, v] = [s[index - 1] / 5, s[index] / 5];
        quad(concrete, spot(a, side, ...from[part - 1]), spot(b, side, ...to[part - 1]), spot(b, side, ...to[part]), spot(a, side, ...from[part]), [[u, down / 5], [v, down / 5], [v, (down + step) / 5], [u, (down + step) / 5]]);
        down += step;
      }
      // Where a barrier begins or ends, its cut face.
      if (!bare) for (const [row, next] of [[a, rows[index - 2]], [b, rows[index + 1]]]) {
        if (next && !(edgeOf(row) && edgeOf(next))) continue;
        quad(concrete, spot(row, side, .42, 0), spot(row, side, .24, barrier), spot(row, side, 0, barrier), spot(row, side, 0, 0));
      }
      if (edgeOf(a) === 2 && edgeOf(b) === 2) {
        const post = [[.3, 0], [.14, .9], [-.14, .9], [-.3, 0]];
        for (let part = 1; part < post.length; part++) quad(concrete, spot(a, side, ...post[part - 1]), spot(b, side, ...post[part - 1]), spot(b, side, ...post[part]), spot(a, side, ...post[part]), [[s[index - 1] / 5, 0], [s[index] / 5, 0], [s[index] / 5, .2], [s[index - 1] / 5, .2]]);
      }
    }
  }
  for (let index = 1; index < rows.length; index++) {
    const [a, b] = [rows[index - 1], rows[index]], [p, q] = [a, b].map(row => outline(kind, widthOf(row), 1).at(-1));
    quad(concrete, spot(a, 1, ...p), spot(b, 1, ...q), spot(b, -1, ...q), spot(a, -1, ...p), [[0, s[index - 1] / 5], [0, s[index] / 5], [widthOf(b) / 5, s[index] / 5], [widthOf(a) / 5, s[index - 1] / 5]]);
  }
}

/** The retaining walls under the low end of a ramp, and the wall across it where the open deck begins. */
function rampWalls(concrete, rows, s, ground, wet) {
  const high = rows.map(row => { const [x, , z] = spot(row, 1, widthOf(row) / 2, 0); return wet(x, z) ? Infinity : row.y - ground(x, z); });
  const foot = (row, side) => { const [x, , z] = spot(row, side, 0, 0); return ground(x, z) - row.y - .6; };
  const across = row => quad(concrete, spot(row, 1, 0, -slab), spot(row, -1, 0, -slab), spot(row, -1, 0, foot(row, -1)), spot(row, 1, 0, foot(row, 1)), [[0, 0], [widthOf(row) / 5, 0], [widthOf(row) / 5, .6], [0, .6]]);
  let standing = false;
  for (let index = 1; index <= rows.length; index++) {
    const [a, b] = [rows[index - 1], rows[index]], stands = index < rows.length && Math.max(high[index - 1], high[index]) < walled && Math.max(high[index - 1], high[index]) > .3;
    if (stands) for (const side of [1, -1]) if (!(side > 0 ? a.left : a.right)) {
      quad(concrete, spot(a, side, 0, -slab), spot(b, side, 0, -slab), spot(b, side, 0, foot(b, side)), spot(a, side, 0, foot(a, side)), [[s[index - 1] / 5, 0], [s[index] / 5, 0], [s[index] / 5, (-slab - foot(b, side)) / 5], [s[index - 1] / 5, (-slab - foot(a, side)) / 5]]);
    }
    if (stands !== standing && high[index - 1] > .6 && high[index - 1] < Infinity) across(a);
    standing = stands;
  }
}

/** A painted line that keeps `part` of the way between the edges, moved in by `off` metres. */
function line(batch, rows, s, part, off, width, dash, shown = () => true) {
  const at = (index, t, sign) => {
    const [a, b] = [rows[index - 1], rows[index]], inner = row => widthOf(row) * part + off + sign * width / 2;
    const [p, q] = [spot(a, 1, inner(a), paint), spot(b, 1, inner(b), paint)];
    return [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)];
  };
  for (let index = 1; index < rows.length; index++) {
    const from = s[index - 1], long = s[index] - from;
    if (long < .05 || !shown(rows[index - 1], rows[index])) continue;
    const stroke = (p, q) => {
      const a = at(index, p, -1), d = at(index, p, 1), x = d[0] - a[0], z = d[2] - a[2], wide = Math.hypot(x, z) || 1;
      const turned = quad(batch, a, at(index, q, -1), at(index, q, 1), d, undefined, true);
      batch.edges(turned ? [-1, 1, 1, -1, 1, -1] : [-1, -1, 1, -1, 1, 1], x / wide, z / wide, width);
    };
    if (!dash) stroke(0, 1);
    else for (let start = Math.floor(from / dash[1]) * dash[1]; start < from + long; start += dash[1]) {
      const p = Math.max(0, (start - from) / long), q = Math.min(1, (start + dash[0] - from) / long);
      if (q > p) stroke(p, q);
    }
  }
}

function lanePaint({ white, yellow }, strip, rows, s) {
  const { lanes, oneway } = strip, margin = laneMargin, left = medianMargin('strip/' + strip.id);
  line(oneway ? yellow : white, rows, s, 0, left, .15, undefined, (a, b) => a.left !== 1 && b.left !== 1);
  line(white, rows, s, 1, -margin, .15, undefined, (a, b) => a.right !== 1 && b.right !== 1);
  for (let lane = 1; lane < lanes; lane++) {
    const part = lane / lanes, off = left * (1 - part) - margin * part;
    if (!oneway && lane * 2 === lanes) for (const shift of [-.16, .16]) line(yellow, rows, s, part, off + shift, .13);
    else line(white, rows, s, part, off, .13, [3, 8]);
  }
}

/** Handrails of a foot bridge. */
function handrails(metal, rows, s) {
  for (const side of [1, -1]) for (let index = 1; index < rows.length; index++) {
    const [a, b] = [rows[index - 1], rows[index]], long = s[index] - s[index - 1], count = Math.max(1, Math.round(long / 2));
    for (const [low, high] of [[.1, .16], [.55, .6], [1.04, 1.12]]) for (const wide of [.08, .14]) quad(metal, spot(a, side, wide, low), spot(b, side, wide, low), spot(b, side, wide, high), spot(a, side, wide, high));
    for (const wide of [.08, .14]) quad(metal, spot(a, side, wide, 1.12), spot(b, side, wide, 1.12), spot(b, side, .22 - wide, 1.12), spot(a, side, .22 - wide, 1.12));
    for (let post = 0; post < count; post++) {
      const t = (post + .5) / count, half = .03 / Math.max(long, .1), at = (part, up) => { const [p, q] = [spot(a, side, .11, up), spot(b, side, .11, up)]; return p.map((value, axis) => mix(value, q[axis], part)); };
      quad(metal, at(t - half, 0), at(t + half, 0), at(t + half, 1.1), at(t - half, 1.1));
    }
  }
}

/** A hammerhead pier: an eight-sided column on a low plinth that spreads into a cap under the girders. A deck wider than 24 m stands on two columns. `gate` (cm) sets two columns that far to each side of the row, clear of the road under the deck. */
function pier(concrete, [px, pz, top, turn, wide, shift = 0, single = 0, gate = 0], ground, waterY, wet, plain) {
  const x = px / 100, z = pz / 100, y = top / 100, w = wide / 100, angle = turn * Math.PI / 180, across = [Math.cos(angle), Math.sin(angle)], along = [-across[1], across[0]];
  const off = shift / 100, soil = ground(x, z), low = wet(x, z) ? Math.min(soil, waterY) - 3 : soil - .6, tall = y - Math.min(soil, wet(x, z) ? waterY : soil);
  const at = (u, v, h) => [x + across[0] * u + along[0] * v, h, z + across[1] * u + along[1] * v];
  const prism = (u, half, deep, from, to) => {
    // 고가 선로의 기둥은 네모다. 윗면은 머리보에 가린다.
    if (plain) {
      const ring = [[half, -deep], [half, deep], [-half, deep], [-half, -deep]];
      ring.forEach(([a, b], index) => { const [c, d] = ring[(index + 1) % 4], long = Math.hypot(c - a, d - b) / 5; quad(concrete, at(u + a, b, from), at(u + c, d, from), at(u + c, d, to), at(u + a, b, to), [[0, from / 5], [long, from / 5], [long, to / 5], [0, to / 5]]); });
      return;
    }
    const cut = Math.min(half, deep) * .42, ring = [[half, -deep + cut], [half, deep - cut], [half - cut, deep], [-half + cut, deep], [-half, deep - cut], [-half, -deep + cut], [-half + cut, -deep], [half - cut, -deep]];
    let run = 0;
    ring.forEach(([a, b], index) => {
      const [c, d] = ring[(index + 1) % 8], long = Math.hypot(c - a, d - b);
      quad(concrete, at(u + a, b, from), at(u + c, d, from), at(u + c, d, to), at(u + a, b, to), [[run / 5, from / 5], [(run + long) / 5, from / 5], [(run + long) / 5, to / 5], [run / 5, to / 5]]);
      run += long;
    });
    for (let index = 1; index < 7; index++) concrete.triangle(at(u + ring[0][0], ring[0][1], to), at(u + ring[index][0], ring[index][1], to), at(u + ring[index + 1][0], ring[index + 1][1], to));
  };
  const two = gate > 0 || w > 24 && !single, half = two ? 1.25 : Math.max(.8, Math.min(1.9, w * .105)), deep = two ? 1.5 : Math.max(.8, Math.min(1.5, w * .1)), cap = Math.min(two ? 2.3 : Math.max(1.3, w * .14), Math.max(.5, tall * .4));
  const reach = Math.max(half + .3, w * .5 - Math.min(2.2, w * .17)), stance = gate ? gate / 100 : w * .24, feet = two ? [-stance, stance] : [0];
  for (const u of feet) {
    prism(u, half, deep, low, y - cap * .5);
    if (!plain && !wet(x, z)) prism(u, half + .35, deep + .35, low, soil + .35);
  }
  // The cap: level on top, its underside rising from the column to the tips.
  // 기둥이 옆으로 비켜선 교각은 머리보가 상판 가운데에 남고 평평한 밑면이 기둥까지 닿는다.
  // 차도를 넘어선 두 기둥은 머리보가 기둥 바깥까지 잇는다.
  const inner = two ? reach * .86 : half, left = Math.min(off - inner, -half), right = Math.max(off + inner, half), thick = deep + .12;
  const west = gate ? Math.min(off - reach, -stance - half) : off - reach, east = gate ? Math.max(off + reach, stance + half) : off + reach;
  const shape = [[west, 0], [east, 0], [east, -cap * .42], [gate ? stance + half : right, -cap], [gate ? -stance - half : left, -cap], [west, -cap * .42]];
  shape.forEach(([a, b], index) => {
    const [c, d] = shape[(index + 1) % 6], long = Math.hypot(c - a, d - b);
    quad(concrete, at(a, -thick, y + b), at(c, -thick, y + d), at(c, thick, y + d), at(a, thick, y + b), [[0, 0], [long / 5, 0], [long / 5, thick * .4], [0, thick * .4]]);
  });
  for (const v of [-thick, thick]) for (let index = 1; index < 5; index++) {
    const face = [shape[0], shape[index], shape[index + 1]];
    concrete.triangle(...face.map(([a, b]) => at(a, v, y + b)), face.map(([a, b]) => [a / 5, b / 5]));
  }
  return { at: feet.map(u => [x + across[0] * u, z + across[1] * u]), r: half, top: y, ...gate && { under: [x + across[0] * off, z + across[1] * off] } };
}

/** Everything that stands of a tile's viaducts and bridges, in one mesh a material. */
export function* viaductSteps(group, data, ground, mats) {
  const made = data.viaducts;
  if (!made) return;
  const asphalt = new GeometryBatch(), concrete = new GeometryBatch(), white = new GeometryBatch({ paint: mats.laneWhite }), yellow = new GeometryBatch({ paint: mats.laneYellow }), metal = new GeometryBatch(), parapets = new GeometryBatch(), inWater = areaIndex(data.surface.water), wet = (x, z) => Boolean(inWater(x, z));
  for (const [index, strip] of made.strips.entries()) {
    if (index % 4 === 3) yield;
    ownership.id = 'strip/' + strip.id;
    const rows = sections(strip), s = [strip.from];
    for (let at = 1; at < rows.length; at++) {
      const [a, b] = [rows[at - 1], rows[at]];
      s.push(s[at - 1] + Math.hypot(b.l[0] + b.r[0] - a.l[0] - a.r[0], b.l[1] + b.r[1] - a.l[1] - a.r[1]) / 2);
      quad(strip.foot || strip.rail ? concrete : asphalt, [a.l[0], a.y, a.l[1]], [b.l[0], b.y, b.l[1]], [b.r[0], b.y, b.r[1]], [a.r[0], a.y, a.r[1]], [a.l, b.l, b.r, a.r].map(([x, z]) => [x / 10, z / 10]), true);
    }
    deckSides(concrete, strip, rows, s, parapets);
    if (strip.kind === 'viaduct') rampWalls(concrete, rows, s, ground, wet);
    if (strip.foot) handrails(metal, rows, s);
    else if (!strip.rail) lanePaint({ white, yellow }, strip, rows, s);
  }
  const piers = [], own = made.piers.length - (made.railPiers ?? 0);
  for (const [index, row] of made.piers.entries()) {
    if (index % 24 === 23) yield;
    // 한강 다리의 주경간 안에는 교각을 세우지 않는다. 번호는 그대로 둔다.
    if (inMainSpan(row, data.manifest?.tile)) continue;
    ownership.id = 'pier/' + index;
    piers.push({ ...pier(concrete, row, ground, data.elevation.waterY, wet, index >= own), id: ownership.id });
  }
  ownership.id = undefined;
  if (piers.length) group.userData.piers = piers;
  yield;
  const add = (batch, material, name, options) => { const mesh = addBatch(group, batch, material, options); if (mesh) mesh.name = name; return mesh; };
  add(asphalt, mats.deck, 'Viaduct decks', { cast: true });
  const built = add(concrete, mats.span, 'Viaduct concrete', { cast: true });
  // 고가 선로는 조각을 가로질러 길게 뻗는다. 32m 칸으로 나눠 시야 밖을 보내지 않는다.
  if (built && made.railPiers !== undefined) {
    const { geometry } = built, { count } = geometry.attributes.position;
    geometry.setIndex(new BufferAttribute(Uint32Array.from({ length: count }, (_, at) => at), 1));
    yield;
    geometry.userData.spans = yield* cellSpanSteps(geometry);
  }
  add(parapets, mats.span, 'Rail parapets');
  // 줄은 땅의 줄과 같은 거리까지만 그린다(stand-ring.js). 그 밖에서는 줄 하나가 한 화소보다 가늘다.
  for (const [batch, paint, name] of [[white, mats.laneWhite, 'Road lanes on viaducts'], [yellow, mats.laneYellow, 'Road middle lines on viaducts']]) {
    const lines = add(batch, paint, name);
    if (lines) lines.userData.ringed = true;
  }
  // Handrails cannot be made out from far away: the name puts them in the small parts drawn around a close camera.
  add(metal, mats.spanMetal, 'Viaduct rails', { cast: true });
}
