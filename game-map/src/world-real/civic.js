import { drain } from './steps.js';
import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { shotsIn } from '../mapped/shots.js';
import { hashId } from '../mapped/spatial.js';
import { within } from '../mapped/stop-sites.js';
import { chiseled, seeded } from './mesh-utils.js';
import { box } from './detail-range/boxes.js';
import { ownership } from './geometry.js';
import { Parts, partsMaterial } from './parts.js';
import { addPerson } from './people.js';
import { bench } from './pocket-parks.js';
import { write } from './print-sheet.js';
import { addBicycle, addPlanter, crowd, dress, lettered, modelled, panes, seat } from './scenery.js';
import { wallFrame } from './street-buildings/exterior-geometry.js';
import { gyeonggangStations } from './stations.js';

// How each kind of building meets the street at its main door. What the building register and photographs confirm is in the graphics canon. The rest is expression.
const kinds = {
  우체국: { style: 'post', wall: 'tile', tones: ['#a9614b', '#9f5843', '#b26b54'], accent: '#d8232a', prints: ['post'] },
  행정복지센터: { style: 'portico', wall: 'stone', tones: ['#cbc7bd', '#c3beb2', '#d2cec5'], ink: '#34373a', prints: ['letters', 'plaque', 'stone'] },
  버스터미널: { style: 'terminal', accent: '#1d4f91', ink: '#fff', prints: ['board'] },
  도서관: { style: 'library', wall: 'brick', tones: ['#a8735a', '#9c6850', '#b27d63'], ink: '#f2eee4', prints: ['letters'] },
  문화센터: { style: 'recess', wall: 'render', tones: ['#d9d6cf', '#cbc8c0', '#e1ded8'], over: '#45494d', band: '#5d3046', ink: '#f1ede4', span: 8.4, side: -1, prints: ['letters'] },
  가족센터: { style: 'recess', wall: 'ribs', tones: ['#e6dfcf', '#dcd4c2', '#ece6d8'], over: '#b4532c', band: '#f1ede4', ink: '#fbf7ee', span: 6, side: 1, prints: ['letters'] },
  체육관: { style: 'gym', wall: 'ribs', tones: ['#b7c4ca', '#adbac0', '#c1cdd2'], ink: '#145d74', prints: ['letters'] },
  박물관: { style: 'house', small: true, wall: 'render', tones: ['#e3d9c3', '#d9cfb8', '#ebe2cf'], accent: '#6b4a2b', ink: '#f3e3bd', prints: ['board'] },
  보건진료소: { style: 'house', small: true, wall: 'render', tones: ['#ecebe5', '#e2e1da', '#f2f1ec'], accent: '#f4f5f1', ink: '#1f6f63', prints: ['board'], cross: true },
  보건지소: { style: 'recess', wall: 'render', tones: ['#ecebe5', '#e2e1da', '#f2f1ec'], over: '#1f6f63', band: '#f4f5f1', ink: '#fbf7ee', span: 6.4, side: 1, prints: ['letters'] },
  복지회관: { style: 'recess', wall: 'tile', tones: ['#c9b49a', '#bfa98e', '#d3bfa6'], over: '#5b4a3a', band: '#f1ede4', ink: '#fbf7ee', span: 7.2, side: -1, prints: ['letters'] },
  회관: { style: 'portico', wall: 'stone', tones: ['#c4c0b6', '#bcb7ab', '#ccc8bf'], ink: '#2f3a4a', prints: ['letters', 'plaque', 'stone'] },
  마을회관: { style: 'hall', small: true, prints: ['board', 'stone'], looks: [
    { wall: 'tile', tones: ['#a45c45', '#9a533d', '#ae6750'], accent: '#f3efe3', ink: '#23402f' }, { wall: 'render', tones: ['#ddd3bd', '#d3c8b0', '#e5dcc8'], accent: '#2c6149', ink: '#fff' }, { wall: 'stone', tones: ['#b5ab9b', '#a99f8f', '#c1b7a7'], accent: '#f3efe3', ink: '#1f3f66' },
  ] },
  // Seoul's place lists (db/places/seoul): a theatre and a gallery take a glazed recess under their name, a church or temple office,
  // a sight, a monument and a heritage site a portico with a named stone. A building with a model of its own is left to it (tools/shots.mjs).
  공연장: { style: 'recess', wall: 'render', tones: ['#2f3236', '#383b40', '#2a2d31'], over: '#1d1f22', band: '#c8a24a', ink: '#f4efe2', span: 9, side: 1, prints: ['letters'] },
  미술관: { style: 'recess', wall: 'render', tones: ['#ecebe6', '#e2e1db', '#f2f1ec'], over: '#3b3e42', band: '#f4f5f1', ink: '#f6f3ec', span: 7.2, side: -1, prints: ['letters'] },
  종교시설: { style: 'portico', wall: 'stone', tones: ['#c9c3b6', '#c0baad', '#d1cbbf'], ink: '#3a2f28', prints: ['letters', 'plaque', 'stone'] },
  명소: { style: 'portico', wall: 'stone', tones: ['#c4beb1', '#bbb5a8', '#ccc6ba'], ink: '#2f3a4a', prints: ['letters', 'plaque', 'stone'] },
  기념물: { style: 'portico', wall: 'stone', tones: ['#bdb8ad', '#b5b0a4', '#c6c1b6'], ink: '#2f3a4a', prints: ['letters', 'plaque', 'stone'] },
  문화유산: { style: 'portico', wall: 'stone', tones: ['#bdb8ad', '#b5b0a4', '#c6c1b6'], ink: '#2f3a4a', prints: ['letters', 'plaque', 'stone'] },
  성곽: { style: 'portico', wall: 'stone', tones: ['#b3ad9f', '#aaa496', '#bcb6a9'], ink: '#2f3a4a', prints: ['letters', 'plaque', 'stone'] },
  // The stations of the 경강선 share 곤지암역's entrance, built from its photographs (stations.js); another station has no model yet and is left as it stands.
  역: {},
};
const steel = '#3a4044', pale = '#bcc1c2', granite = '#a19b90', concrete = '#cac5b9', asphalt = '#3c3e40';
/** 정류장의 등이 선 자리(street-rehearsal.js). */
const doorLamp = [1.8, 2.44, -1.28];
const metal = { rough: .3, metal: .7 }, painted = { rough: .45, metal: .3 }, stone = { soft: .02, rough: .85 };
// How many of the people drawn at a door are about at each time of day.
const share = { dawn: .7, day: 1, dusk: .6, night: .3 };

/** The wall of each public building that holds its main door: on the building that holds the place, near the spot and with room before it. A bus terminal opens onto its yard. */
export function civicPlans(...args) {
  return drain(civicPlanSteps(...args));
}

export function* civicPlanSteps(data, ground, dense = false, models = [], halls = [], village) {
  // A wall crossing a tile boundary belongs to the tile that owns its building centre.
  const buildings = dense ? [...data.structures.buildings, ...(data.edge?.buildings ?? [])] : data.structures.buildings;
  const built = areaIndex(buildings), street = areaIndex(data.street.roadSurfaces);
  yield;
  // These missions use a custom building shell. Attach the entrance to that shell, never to a neighbour.
  const entrances = {
    대학로예술극장: '공연장', 아르코예술극장: '공연장', 소월아트홀: '공연장', 삼일로창고극장: '공연장',
    서울풍물시장: '명소', 전태일기념관: '박물관', 청계천박물관: '박물관',
  };
  // A gate can have both a named registry outline and an unnamed OSM shell.
  const gates = halls.filter(hall => hall.kind === '성문');
  const taken = [];
  // Reserve the walls of dedicated models before placing neighbouring venues.
  const shots = shotsIn(data.manifest);
  if (dense) shots.sort((a, b) => Number(b.kind === '서울공공건물') - Number(a.kind === '서울공공건물'));
  const chooseSteps = function* ({ point: origin, kind, name }) {
    const [x, z] = origin;
    // These missions frame dedicated models. A generic front would put the plaza name on a neighbouring office.
    if (village?.subject.name === name || models.some(model => model.exhibit && model.name === name)) return [];
    if (name === '서울도서관' && models.some(plan => plan.name === '서울시청' && plan.kind === '종로건물')) return [];
    if ((name === '세종문화회관' || name === '대학로예술극장') && models.some(plan => plan.name === name && plan.kind === '종로건물')) return [];
    if (name === '광화문광장(광화문)' && models.some(plan => plan.name === '광화문광장' && plan.kind === '종로시설')) return [];
    const model = kind === '서울공공건물' && models.find(plan => plan.name === name && plan.shells);
    if (kind === '서울공공건물') {
      kind = entrances[name];
      if (name === '서울풍물시장') name += ' 전통문화체험관';
    }
    if (!kinds[kind] || kind === '역' && !Object.hasOwn(gyeonggangStations, name)) return [];
    const { small, style } = kinds[kind], yard = style === 'terminal', inside = built(x, z), near = item => item === inside ? 0 : Math.min(...item.ring.map(([px, pz]) => Math.hypot(px - x, pz - z)));
    const host = buildings.filter(item => Math.hypot(item.point[0] - x, item.point[1] - z) < 120).map(item => ({ item, away: near(item) })).sort((a, b) => a.away - b.away)[0] ?? {};
    // A building whose settings say `civic: none` takes no shared entrance.
    if (host.item?.settings?.civic === 'none') return [];
    const nearby = (model ? model.shells : buildings).filter(item => Math.hypot(item.point[0] - x, item.point[1] - z) < 160
      && !(dense && gates.some(gate => gate.id === item.id || gate.name === item.name)));
    const theatre = kind === '공연장';
    const { looks = [], ...base } = kinds[kind], look = { ...base, ...looks[Number(name.match(/\d/)?.[0] ?? 0) % looks.length] };
    if (theatre) Object.assign(look, theatreLook(name));
    const minWidth = yard ? 26 : dense && style === 'recess' ? 4.8 : small ? 5 : 6.5;
    const wallsOf = item => item.ring.slice(1).map((end, index) => {
      const start = item.ring[index], wall = wallFrame(start, end);
      if (!dense || wall.length <= minWidth) return { item, index, wall };
      const [px, , pz] = wall.at(wall.length / 2, 0, .3);
      return { item, index, wall: built(px, pz)?.id === item.id ? wallFrame(end, start) : wall };
    })
      .filter(({ wall }) => wall.length > minWidth)
      .flatMap(found => {
        // A front takes the piece of a long wall next to the spot.
        const { wall, item } = found, width = Math.min(wall.length - .3, yard ? 26 : theatre ? 10 : small ? 11 : 17), middle = Math.max(width / 2, Math.min(wall.length - width / 2, wall.project(x, z)[0]));
        const before = out => { const [px, , pz] = wall.at(middle, 0, out); return [px, pz]; }, [px, pz] = before(0), steps = yard ? [4, 8, 12, 16, 20, 24] : [2, 4, 6, 8, 10, 12, 14, 16];
        // Distant walls cannot be selected. Reject them before tracing all the sight lines.
        const distance = Math.hypot(px - x, pz - z);
        if (dense && distance > 80) return [];
        const blocked = steps.filter(out => built(...before(out))).length, open = steps.some(out => street(...before(out)));
        const own = item.name === name ? 30 : item === host.item && host.away < 4 ? 12 : 0;
        if (dense) {
          // Count blocked sightlines on both sides of the name, including concave corners.
          let blockedRays = 0;
          // Local +x on the front points opposite to the wall's tangent.
          const sign = style === 'recess' && recessFace(width, look);
          for (const side of [-1, 0, 1]) {
            if (steps.some(out => {
              const [ax, , az] = wall.at(middle - (sign ? sign.x + side * sign.span / 2 : side * Math.min(width * .34, 3)), 0, out);
              return built(ax, az);
            })) blockedRays++;
          }
          const [fx, fz] = before(1), facing = model ? (fx - px) * model.axis[0] + (fz - pz) * model.axis[1] : 0;
          const [ex, ez] = before(16);
          const outside = Math.max(Math.abs(px), Math.abs(pz), Math.abs(ex), Math.abs(ez)) > data.manifest.bounds[2];
          // A facing doorway on the opposite wall projects into the same alley.
          const crowded = sign && taken.some(other => {
            const [tx, , tz] = other.wall.at(other.middle, 0, 2);
            const [a, b] = wall.project(tx, tz);
            return b > 0 && b < 15 && Math.abs(a - middle + sign.x) < other.width / 2 + 2;
          });
          // The eye stands eight metres beyond the sign, with a metre of clearance.
          const cramped = theatre && [-1.5, 0, 1.5].some(side => [1, 3, 5, 7, 9, 10.5, 12].some(out => {
            const [ax, , az] = wall.at(middle - sign.x + side, 0, out);
            return built(ax, az);
          }));
          const cost = (cramped ? 140 : 0) + (crowded ? 45 : 0) + blockedRays * 18 + blocked * 5 + (outside ? 90 : 0) - own - facing * 12 - (open ? 6 : 0) - Math.min(width, 12);
          return { ...found, width, middle, distance, away: distance + cost };
        }
        return { ...found, width, middle, away: distance + blocked * 5 + (yard ? (open ? 40 : 0) - 16 : open ? 0 : 12) - own };
      });
    const walls = [];
    yield;
    for (const [index, item] of nearby.entries()) { walls.push(...wallsOf(item)); if (index % 8 === 7) yield; }
    // Two places on one wall would print their names over each other: a wall stretch already taken goes to the next place's second choice.
    const free = ({ item, index, wall, width, middle }) => !taken.some(other =>
      (dense ? other.item.id === item.id && other.index === index : other.item === item && other.wall.length === wall.length) && Math.abs(other.middle - middle) < (other.width + width) / 2 + 1);
    const best = walls.filter(free).sort((a, b) => a.away - b.away)[0];
    if (best) taken.push(best);
    if (!best || !dense && best.away > 24) return [];
    const { wall, item, width, middle } = best, [px, , pz] = wall.at(middle, 0), [ox, , oz] = wall.at(middle, 0, 1);
    const point = [px, pz], floor = ground(px + (ox - px) * 2, pz + (oz - pz) * 2), height = Math.max(small ? 3.4 : 6.4, item.baseY + item.heightM - floor);
    // A building framed in steel is clad in sheet metal.
    if (/철골/.test(item.structure ?? '') && look.wall) look.wall = 'ribs';
    return [{ kind, name, look, point, host: item.id, ...(dense && { origin }), ...(model && { custom: true }), toRoad: [ox - px, oz - pz], width, height, floor, floors: item.floors ?? Math.max(1, Math.round(height / 3.4)), year: item.year, depth: yard ? 30 : 13 }];
  };
  // Earlier choices reserve their walls. Pause between places without reordering them.
  const fronts = [];
  for (const shot of shots) {
    fronts.push(...yield* chooseSteps(shot));
    yield;
  }
  return fronts;
}

/** Whether a wall carries one of these fronts. */
export const facedBy = fronts => wall => fronts.some(({ point }) => { const [along, off] = wall.project(...point); return Math.abs(off) < .3 && along > 0 && along < wall.length; });
/** Small fixtures and parked cars keep out of a forecourt and a bus yard. */
export const inForecourt = fronts => point => fronts.some(front => { const [along, out] = within(front, point); return Math.abs(along) < front.width / 2 + 6 && out > -1 && out < front.depth; });

/** The flag in its official proportions. */
function flag(ctx, width, height) {
  const unit = height / 2, lean = Math.atan(2 / 3);
  ctx.fillStyle = '#fbfaf6';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  const half = (color, from) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, unit / 2, from + lean, from + lean + Math.PI); ctx.fill(); };
  half('#cd2e3a', Math.PI);
  half('#0047a0', 0);
  for (const [color, side] of [['#cd2e3a', -1], ['#0047a0', 1]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(Math.cos(lean) * unit / 4 * side, Math.sin(lean) * unit / 4 * side, unit / 4, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#111';
  for (const [turn, rows] of [[Math.PI + lean, [1, 1, 1]], [-lean, [0, 1, 0]], [Math.PI - lean, [1, 0, 1]], [lean, [0, 0, 0]]]) {
    ctx.save();
    ctx.rotate(turn);
    rows.forEach((whole, row) => {
      const out = unit * (.75 + row / 8);
      for (const [from, size] of whole ? [[-.25, .5]] : [[-.25, .23], [.02, .23]]) ctx.fillRect(out, from * unit, unit / 12, size * unit);
    });
    ctx.restore();
  }
}

// Each kind of lettering: its size on the sheet and how it is painted.
const lettering = {
  board: [1000, 96, (ctx, w, h, { accent, ink }, name) => { ctx.fillStyle = accent; ctx.fillRect(0, 0, w, h); write(ctx, name, [30, 6, w - 60, h - 12], ink); }],
  // Letters fixed to a wall, with nothing between them.
  letters: [1000, 110, (ctx, w, h, { ink }, name) => write(ctx, name, [4, 4, w - 8, h - 8], ink, 700)],
  // The sign of a post office: a white field where the emblem goes, then the name in white on red. The emblem itself is left out.
  post: [1000, 110, (ctx, w, h, { accent }, name) => { ctx.fillStyle = '#f6f5f0'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = accent; ctx.fillRect(w * .2, 0, w * .8, h); write(ctx, name, [w * .2 + 24, 8, w * .8 - 48, h - 16], '#fff'); }],
  plaque: [90, 420, (ctx, w, h, look, name) => {
    const letters = [...name.replace(/ /g, '')], step = Math.min(64, (h - 20) / letters.length);
    ctx.fillStyle = '#f5f2e8';
    ctx.fillRect(0, 0, w, h);
    letters.forEach((letter, at) => write(ctx, letter, [6, h / 2 + (at - letters.length / 2) * step, w - 12, step], '#17191b', 900));
  }],
  // A name cut into stone and filled with dark paint.
  stone: [600, 200, (ctx, w, h, look, name) => { ctx.fillStyle = '#9b958a'; ctx.fillRect(0, 0, w, h); write(ctx, name, [30, 24, w - 60, h - 48], '#2b2926', 800); }],
};

export function civicPrints(sheet, fronts) {
  if (!fronts.some(({ look }) => look.style)) return undefined;
  const signs = {
    flag: sheet.add(240, 160, flag),
    notices: sheet.add(360, 220, (ctx, width, height) => {
      ctx.fillStyle = '#2f4a3c';
      ctx.fillRect(0, 0, width, height);
      for (let at = 0; at < 8; at++) {
        const x = 10 + at % 4 * 88, y = 10 + (at >> 2) * 106;
        ctx.fillStyle = ['#f4f2ea', '#f0e3b4', '#dbe7ee', '#f3d7cf'][at * 3 % 4];
        ctx.fillRect(x, y, 78, 94);
        ctx.fillStyle = '#7b8186';
        for (let line = 0; line < 7; line++) ctx.fillRect(x + 8, y + 12 + line * 11, 62 - line * 17 % 30, line ? 3 : 7);
      }
    }),
  };
  for (const key of Object.keys(lettering)) signs[key] = fronts.map(plan => {
    const { look, name, origin } = plan;
    if (!look.prints?.includes(key)) return false;
    const [width, height, draw] = lettering[key];
    const sign = origin && nameSign(plan);
    // Give lettering the same aspect ratio as the face it fills, including short walls.
    const pixels = sign?.print === key ? Math.round(height * sign.size[0] / sign.size[1]) : width;
    if (look.style === 'recess' && origin && name.includes('(')) {
      const split = name.indexOf('(');
      return sheet.add(pixels * 2, height * 2, (ctx, w, h) => {
        write(ctx, name.slice(0, split), [4, 4, w - 8, h / 2 - 8], look.ink, 700);
        write(ctx, name.slice(split), [4, h / 2, w - 8, h / 2 - 8], look.ink, 700);
      });
    }
    return sheet.add(pixels, height, (ctx, w, h) => draw(ctx, w, h, look, name));
  });
  return signs;
}

/** Glass doors in a metal frame, lit from inside. */
function doors(parts, glassy, x, z, wide, tall, y = 0, leaves = 2, frame = steel) {
  parts.box([wide - .1, tall, .04], [x, y + tall / 2, z - .12], '#d9d2c2', { glow: 1.1, rough: .9 });
  for (const side of [-1, 1]) parts.box([.09, tall + .1, .11], [x + side * wide / 2, y + tall / 2, z], frame, painted);
  parts.box([wide + .18, .14, .12], [x, y + tall + .05, z], frame, painted).box([wide, .09, .07], [x, y + .08, z + .02], frame, metal);
  for (let leaf = 1; leaf < leaves; leaf++) parts.box([.05, tall, .07], [x - wide / 2 + wide * leaf / leaves, y + tall / 2, z + .02], frame, metal);
  for (const side of leaves > 1 ? [-.07, .07] : [wide * .38]) parts.box([.03, .55, .05], [x + side, y + 1.05, z + .07], pale, metal);
  glassy.push([[x - wide / 2, z], [x + wide / 2, z], y, y + tall, .16]);
}

/** A landing before the door and steps down from it to the ground. Returns how far out the last step ends. */
function stairs(parts, x, wide, deep, rise, steps) {
  const tread = .33, step = rise / steps;
  parts.box([wide, rise, deep], [x, rise / 2, deep / 2], granite, stone);
  for (let at = 1; at < steps; at++) parts.box([wide, rise - at * step, tread], [x, (rise - at * step) / 2, deep + (at - .5) * tread], at % 2 ? '#aba599' : granite, stone);
  for (let at = 0; at < steps; at++) parts.box([wide - .1, .006, .05], [x, rise - at * step + .002, deep - .04 + at * tread], '#3b3d3c', { rough: .9 });
  return deep + (steps - 1) * tread;
}

/** A ramp down along the wall from a landing at `x`, towards `way`, with rails on both sides. */
function ramp(parts, x, way, length, z, rise) {
  const angle = Math.atan2(rise, length), middle = x + way * length / 2;
  parts.box([Math.hypot(length, rise), .14, 1.3], [middle, rise / 2 - .05, z], '#a7a196', { turn: [0, 0, -way * angle], rough: .85 });
  for (const side of [-.68, .68]) {
    for (const y of [.55, .88]) parts.bar([x, rise + y, z + side], [x + way * length, y, z + side], .02, pale, metal);
    for (let post = 0; post <= 3; post++) parts.bar([x + way * length * post / 3, 0, z + side], [x + way * length * post / 3, rise * (1 - post / 3) + .89, z + side], .02, pale, metal);
  }
}

const joint = '#56544e';
/** 판석 뒤의 바탕. 판석은 멀어지면 2화소보다 좁아 빠지므로, 판석이 덮는 자리의 바탕은 판석의 색이고 줄눈만 어둡다. 판석이 없는 문 둘레는 어둡게 둔다. */
function backing(parts, { width, height, look: { tones } }, door, slab, tall, columns) {
  const half = width / 2, top = height + .55, held = Array.from({ length: columns }, (_, column) => -half + column * slab).filter(x => x + slab > door[0] && x < door[1]);
  const from = held[0] ?? half, to = held.length ? held.at(-1) + slab : half, sill = Math.min(top, Math.ceil(door[2] / tall) * tall), [r, g, b] = [1, 3, 5].map(at => tones.reduce((sum, tone) => sum + parseInt(tone.slice(at, at + 2), 16), 0) / tones.length);
  const tone = '#' + [r, g, b].map(value => Math.round(value * .97).toString(16).padStart(2, '0')).join('');
  const plate = (left, right, low, high, hex, back = .02, front = .14) => { if (right - left > .001 && high - low > .001) parts.box([right - left, high - low, front - back], [(left + right) / 2, (low + high) / 2, (back + front) / 2], hex, { rough: .9 }); };
  const beside = held.length ? [[-half, from], [to, half]] : [[-half, half]];
  for (const [left, right] of beside) plate(left, right, 0, held.length ? sill : top, tone);
  if (held.length) { plate(from, to, 0, sill, joint); plate(-half, half, sill, top, tone); }
  for (let column = 0; column <= columns; column++) {
    const x = -half + column * slab, inside = x > from + .001 && x < to - .001;
    plate(x - (column ? .008 : .05), x + (column < columns ? .008 : .05), inside ? sill : 0, top, joint, column % columns ? .13 : .02, .145);
  }
  for (let y = tall; y < top; y += tall) for (const [left, right] of y > sill - .001 ? [[-half, half]] : beside) plate(left, right, y - .015, y, joint, .13, .145);
}

/** The wall around the door, its joints and its windows. `door` is the part of the ground floor left open: from, to and its top. */
function facade(parts, glassy, plan, door, windows = 'punched') {
  const { width, height, floors, look } = plan;
  const letters = plan.origin && look.style === 'library' && nameSign(plan);
  const half = width / 2, { wall, tones } = look, storeys = Math.max(1, Math.min(floors, Math.round((height - .6) / 2.9))), storey = (height - .6) / storeys;
  const open = (from, to, low) => to > door[0] && from < door[1] && low < door[2];
  if (wall === 'stone' || wall === 'tile') {
    // Slabs with open joints.
    const [wide, tall] = wall === 'stone' ? [1.15, .78] : [.62, .31], columns = Math.round(width / wide), slab = width / columns;
    backing(parts, plan, door, slab, tall, columns);
    for (let row = 0, rows = Math.ceil((height + .5) / tall); row < rows; row++) for (let column = 0; column < columns; column++) {
      const low = row * tall, x = -half + (column + .5) * slab, top = Math.min(low + tall - .015, height + .5);
      if (top - low < .1 || open(x - slab / 2, x + slab / 2, low)) continue;
      parts.box([slab - .016, top - low, .06], [x, (low + top) / 2, .17], row < 1 && wall === 'stone' ? granite : tones[(row * 5 + column * 3 + (row * column) % 4) % 3], { soft: .006, rough: .82 });
    }
  } else {
    // A painted, bricked or metal face around the door, with its courses.
    parts.box([width + .1, height + .55, .12], [0, (height + .55) / 2, .08], joint, { rough: .9 });
    const tone = tones[0], finish = wall === 'ribs' ? painted : { rough: .9 };
    for (const [from, to, low] of [[-half, door[0], 0], [door[1], half, 0], [-half, half, door[2]]]) if (to - from > .05) parts.box([to - from, height + .5 - low, .06], [(from + to) / 2, (height + .5 + low) / 2, .17], tone, finish);
    const course = { brick: .3, ribs: .26, render: storey }[wall];
    for (let y = course; y < height + .4; y += course) for (const [from, to] of y < door[2] ? [[-half, door[0]], [door[1], half]] : [[-half, half]]) {
      if (to - from > .05) parts.box([to - from, wall === 'ribs' ? .05 : .014, .03], [(from + to) / 2, y, .2], wall === 'ribs' ? tones[2] : tones[1], finish);
    }
  }
  parts.box([width + .3, .12, .5], [0, height + .6, .12], pale, painted);
  const pane = (x, y, wide, tall, lit) => {
    // Reserve the brickwork behind the name, including the projecting sill.
    if (letters && Math.abs(x) < (wide + letters.size[0]) / 2 + .2 && Math.abs(y - letters.at[1]) < (tall + letters.size[1]) / 2 + .2) return;
    if (open(x - wide / 2, x + wide / 2, y - tall / 2)) return;
    parts.box([wide + .14, tall + .14, .10], [x, y, .23], steel, painted).box([wide, tall, .02], [x, y, .285], '#51656f', { rough: .08, metal: .85, glow: lit ? -.6 : 0 });
    for (let at = 1, count = Math.max(1, Math.round(wide / 1.3)); at < count; at++) parts.box([.05, tall, .05], [x - wide / 2 + wide * at / count, y, .30], steel, painted);
    parts.box([wide, .04, .05], [x, y + tall * .22, .30], steel, painted).box([wide + .3, .06, .24], [x, y - tall / 2 - .10, .30], pale, { rough: .6 });
  };
  if (windows === 'band') return void pane(0, height - 1.5, width - 1.2, 1.1, false);
  const bays = Math.max(2, Math.round(width / (windows === 'ribbon' ? 4.4 : 2.9))), bay = width / bays;
  for (let at = 0; at < bays; at++) {
    const x = -half + (at + .5) * bay;
    for (let floor = 1; floor < storeys; floor++) pane(x, (floor + .48) * storey + .3, bay * (windows === 'ribbon' ? .86 : .62), storey * (windows === 'ribbon' ? .46 : .52), (at * 5 + floor * 3) % 4 > 1);
    if (windows !== 'curtain') pane(x, storey * .5 + .3, bay * .62, Math.min(1.7, storey * .55), at % 2);
  }
}

/** A coach. Its nose is at [x, z] and its body runs back along z, or along x when `turn` is a right angle. The door is on its right. */
function coach(parts, x, z, tone, turn = 0) {
  const long = 11.2, c = Math.cos(turn), s = Math.sin(turn), at = (u, y, w) => [x + u * c + w * s, y, z + w * c - u * s], angle = { turn: [0, turn, 0] }, glass = { soft: .03, rough: .06, metal: .7, ...angle };
  parts.box([2.48, 2.6, long], at(0, 1.66, long / 2), '#eceeec', { soft: .2, rough: .35, metal: .2, ...angle }).box([2.5, .34, long - .5], at(0, 1.18, long / 2), tone, { soft: .03, ...painted, ...angle });
  // Tinted windows that show the sky and the yard, not black panels.
  parts.box([2.51, .95, long - 2.2], at(0, 2.36, long / 2 + .7), '#5d7380', glass).box([2.3, 1.42, .08], at(0, 2.2, -.01), '#5d7380', glass);
  parts.box([1.5, .24, .06], at(0, 3.1, -.03), '#262321', { glow: -1, ...angle }).box([2.4, .32, .16], at(0, .6, -.03), '#2b2e31', { soft: .04, ...angle });
  for (const side of [-.92, .92]) parts.box([.36, .13, .05], at(side, .98, -.04), '#f2f0e6', { glow: 3, ...angle });
  parts.box([.04, 2.05, 1.05], at(1.25, 1.42, 1.25), '#5d7380', glass);
  // The wheels stand under the body in dark arches; below the body only their lower part shows.
  const wheel = new THREE.CylinderGeometry(.5, .5, .3, 14).rotateZ(Math.PI / 2).rotateY(turn);
  for (const w of [2.4, long - 2.7]) for (const side of [-1, 1]) {
    parts.add(wheel, at(side * 1.02, .5, w), '#151617', { rough: .9 });
    parts.box([.02, .56, 1.22], at(side * 1.245, .64, w), '#1b1d1f', { rough: .9, ...angle });
  }
}

/** 먼 버스를 대신하는 상자들. 앞은 -z 이고 가운데가 원점이다. */
const coachFar = tone => {
  const body = low => box([2.48, 2.96 - low, 11.2], [0, (2.96 + low) / 2, 0], '#eceeec', { rough: .35, metal: .2 }), pane = { rough: .06, metal: .7 };
  const band = box([2.5, .34, 10.7], [0, 1.18, 0], tone, painted), sides = box([2.51, .95, 9], [0, 2.36, .7], '#5d7380', pane), front = box([2.3, 1.42, .08], [0, 2.2, -5.61], '#5d7380', pane);
  return { lod: [box([2.3, .5, 9.6], [0, .27, 0], '#17191a', { rough: .9 }), body(.36), band, sides, front], impostor: [body(.2), band, sides, front] };
};

/** 승강장에 선 고속버스 두 대: [x, z, 띠 색, 방향]. */
const coachesOf = ({ width, look }) => [[-width / 2 + 2.2, 6.7, '#2f8a5a', 0], [3.6, 8, look.accent, Math.PI / 2]];

/** People about a door, the first ones most often. Each is [x, y, z, turn, clothes, pose, more]. */
function folk(parts, time, list) {
  if (parts === skipped) return;
  list.slice(0, Math.max(1, Math.round(list.length * (share[time] ?? 1)))).forEach(([x, y, z, turn, look, pose = 'stand', more]) => {
    addPerson(parts, [x, y, z], turn, { ...dress(look), pose, ...more });
    if (more?.case) parts.box([.42, .62, .24], [x + .42 * Math.cos(turn), y + .36, z - .42 * Math.sin(turn)], more.case, { soft: .04, rough: .5, turn: [0, turn, 0] }).bar([x + .42 * Math.cos(turn), y + .67, z - .42 * Math.sin(turn)], [x + .42 * Math.cos(turn), y + .95, z - .42 * Math.sin(turn)], .012, steel);
  });
}

/** A pole for the flag. The cloth is printed. */
function pole(parts, x, z, top) {
  parts.bar([x, 0, z], [x, top, z], .05, pale, { sides: 10, end: .035, ...metal }).ball([.14, .14, .14], [x, top + .05, z], '#d7b45a', metal).box([.8, .28, .8], [x, .14, z], granite, { soft: .03 });
  return [x, z, top - .7];
}

/** 아무것도 쌓지 않는 부품 목록. 벽만 짓거나 앞마당만 지을 때 다른 쪽에 준다. */
const skipped = new Proxy({}, { get: () => () => skipped });

// Each style lays its wall, windows, canopy and columns in `parts` and what stands before them (steps, signboards, planters, people) in `yard`. The wall follows the rule of the buildings and the yard that of the small models.
// It returns its glass, the lettering it carries and where its flag flies. x runs along the wall, z out of it.
const marquees = [
  ['#142e53', '#dab97c', '#587692'], ['#701e38', '#e2b484', '#984356'],
  ['#104737', '#b8d4b2', '#326054'], ['#1c1c24', '#df994b', '#65626d'],
  ['#704128', '#edc897', '#875535'],
];

function theatreLook(name) {
  const seed = hashId(name);
  const random = seeded(seed), [over, band, frame] = marquees[Math.floor(random() * marquees.length)];
  return { seed, over, band, frame, canopy: random() < .55, posters: [0, 2, 3][Math.floor(random() * 3)] };
}

function recessFace(width, look) {
  const span = Math.min(width - 1, look.span);
  if (look.frame) return { span, x: 0 };
  return { span, x: look.side * (width / 2 - span / 2 - .3) };
}

// Share the exact sign plane between the mesh and the camera. In particular the
// library letters must clear the projecting canopy and its supporting rods.
function nameSign({ width, height, look, origin, name }) {
  switch (look.style) {
    case 'recess': {
      const { span, x } = recessFace(width, look);
      return { at: [x, 3.7 + Math.min(height - 3.6, 3.2) / 2, 2.56], size: [span - (look.frame ? .55 : 1.2), origin && name.includes('(') ? 1.4 : look.frame ? .94 : .7], print: 'letters' };
    }
    case 'library':
      return { at: [0, Math.min(height - .7, origin ? 5.7 : 4.7), .225], size: [Math.min(width - 1, 10), origin ? 1.25 : .95], print: 'letters' };
    case 'portico':
      return { at: [0, height > 12 ? 7.2 : 4.5, 4.46], size: [8.4, .56], print: 'letters' };
    case 'house':
      return { at: [5.1 - width / 2 - (look.cross ? .25 : 0), 1.4, 3.645], size: [look.cross ? 1.9 : 2.4, .54], print: 'board' };
  }
}

// A recessed lobby with a raised marquee, inset poster cases and a stone threshold.
function theatreFront(plan, time, parts, yard) {
  const glassy = [], { look, width, custom } = plan;
  const { over, band, frame, canopy, seed } = look, { span } = recessFace(width, look);
  const sign = nameSign(plan), y = sign.at[1], bottom = 3.6, tall = (y - bottom) * 2;
  if (!custom) facade(parts, glassy, plan, [-width / 2, width / 2, bottom], 'punched');
  parts.box([span, tall, 2.4], [0, y, 1.32], over, { soft: .065, rough: .68 });
  for (const side of [-1, 1]) {
    parts.box([span - .13, .075, .08], [0, y + side * (tall / 2 - .17), 2.51], band, painted);
    parts.box([.18, bottom, .75], [side * (span / 2 - .1), bottom / 2, .53], frame, { soft: .03, ...painted });
  }
  if (canopy) {
    parts.box([span, .15, 1.25], [0, bottom, 2.65], frame, { soft: .04, ...painted });
    parts.box([span - .12, .06, .06], [0, bottom, 3.28], band, painted);
  }
  parts.box([span - .18, .06, 2.24], [0, bottom - .03, 1.3], '#dfd0ac', { glow: .55 });
  parts.box([span, bottom, .23], [0, bottom / 2, .33], over, { rough: .82 });
  const count = span < 4.26 ? 0 : Math.min(look.posters, Math.floor((span - 2.7) / .78)), door = -.39 * count;
  doors(parts, glassy, door, .67, 2, 2.65, .1, 2, frame);
  parts.box([2.18, .12, .28], [door, 2.91, .71], band, painted);
  yard.add(chiseled(span - .2, .12, 1.55, seed, { rough: .35 }), [0, .05, .84], granite, stone);
  const colours = ['#d95742', '#e4b247', '#387991', '#715091', '#368876'];
  for (let i = 0; i < count; i++) {
    const x = door + 1.52 + i * .78;
    parts.box([.74, 1.28, .13], [x, 1.72, .52], band, painted)
      .box([.66, 1.2, .035], [x, 1.72, .6], colours[(seed + i) % colours.length])
      .box([.47, .54, .025], [x, 1.84, .63], colours[(seed + i + 2) % colours.length])
      .box([.49, .09, .025], [x, 1.32, .63], '#fff1cf');
  }
  folk(yard, time, [[span / 2 - .45, 0, 1.9, .6, 2, 'phone']]);
  return { glassy, signs: [sign] };
}

const styles = {
  /** A community centre: a deep concrete porch on two columns over a flight of steps, its name in letters on the porch and cut into a stone. */
  portico(plan, time, parts, yard) {
    const glassy = [], { width, height, year } = plan, half = width / 2, rise = .6, wide = 8.6, top = rise + (height > 12 ? 6.2 : 3.5), out = 4.2, round = year < 2005;
    facade(parts, glassy, plan, [-3.6, 3.6, top + .5], 'ribbon');
    const end = stairs(yard, 0, wide, 3.2, rise, 4);
    parts.box([7.2, top - rise, .04], [0, (top + rise) / 2, .2], '#d9d2c2', { glow: 1, rough: .9 });
    for (const x of [-3.5, -1.2, 1.2, 3.5]) parts.box([.09, top - rise, .1], [x, (top + rise) / 2, .3], steel, painted);
    if (top > 5) parts.box([7.1, .12, .1], [0, rise + 3.6, .3], steel, painted);
    parts.box([7.1, .12, .1], [0, rise + 2.55, .3], steel, painted);
    doors(parts, glassy, 0, .32, 2.4, 2.5, rise);
    glassy.push([[-3.5, .3], [-1.2, .3], rise, top, .2], [[1.2, .3], [3.5, .3], rise, top, .2], [[-1.2, .3], [1.2, .3], rise + 2.55, top, .2]);
    // The porch: a thick slab on two square columns, lit from below.
    parts.box([9.6, .62, out + .2], [0, top + .31, (out + .2) / 2], concrete, { soft: .03, rough: .7 }).box([9.64, .82, .1], [0, top + .4, out + .2], '#9a958b', { soft: .01, rough: .8 });
    for (const x of [-4.25, 4.25]) if (round) parts.bar([x, 0, out - .3], [x, top, out - .3], .32, '#e3e0d8', { sides: 20, rough: .6 }); else parts.box([.55, top, .55], [x, top / 2, out - .3], concrete, { soft: .03, rough: .7 });
    for (const x of [-2.6, 0, 2.6]) for (const z of [1.2, 2.8]) parts.bar([x, top + .01, z], [x, top - .01, z], .1, '#fff6e2', { sides: 12, glow: 6 });
    ramp(yard, -wide / 2 - .1, -1, 4.8, end - .8, rise);
    yard.box([2.4, .9, .6], [half - 2.2, .45, end + 2.4], '#8e897f', { soft: .04, rough: .9 });
    yard.box([.42, 1.96, .06], [-3.95, rise + 1.5, .36], '#6b5233', { soft: .015, rough: .6 });
    addPlanter(yard, [half - 1.4, 0, 1.0], Math.min(2.4, half - 4.6), 1);
    if (half > 7.5) yard.box([1.9, 1.2, .10], [3.2 - half, 1.45, 1.9], steel, painted).box([2.0, .07, .34], [3.2 - half, 2.09, 1.95], steel, painted);
    folk(yard, time, [[.8, rise - .15, end - .5, Math.PI, 1, 'stand', { bag: '#7a5a3a' }], [-2.0, rise, 1.6, .4, 3, 'phone'], [3.2 - half, 0, 2.6, Math.PI, 6, 'stand', { skirt: '#3a3f55' }]]);
    return { glassy, flag: pole(yard, plan.origin ? Math.max(half - .6, 5.8) : half - .6, end + 1.4, 8.4), signs: [
      nameSign(plan), { at: [-3.95, rise + 1.5, .396], size: [.38, 1.82], print: 'plaque' }, { at: [half - 2.2, .5, end + 2.71], size: [2.2, .72], print: 'stone' },
      ...(half > 7.5 ? [{ at: [3.2 - half, 1.45, 1.955], size: [1.76, 1.07], print: 'notices' }] : []),
    ] };
  },

  /** A post office: its sign runs the width of the ground floor, the door sits at one end under a thin slab and the counter hall shows through wide windows. */
  post(plan, time, parts, yard) {
    const glassy = [], { width, look } = plan, half = width / 2, door = half - 1.5, rise = .3;
    facade(parts, glassy, plan, [-half, half, 3.3], 'punched');
    parts.box([width, 3.3, .1], [0, 1.65, .15], '#d6d2c8', { rough: .8 });
    doors(parts, glassy, door, .32, 1.9, 2.3, rise);
    // The counter hall behind wide windows.
    const from = -half + .3, to = door - 1.2;
    parts.box([to - from, 2.1, .04], [(from + to) / 2, rise + 1.55, .2], '#bdb6a8', { glow: .6, rough: .9 }).box([to - from + .1, .55, .14], [(from + to) / 2, .55 / 2, .28], '#8d877c', { rough: .85 });
    // The counter and the posters behind it.
    parts.box([to - from - .4, .3, .05], [(from + to) / 2, 1.25, .25], '#6d5a46', { rough: .6 });
    for (let x = from + .6; x < to - .4; x += 1.1) parts.box([.5, .7, .02], [x, 2.05, .23], ['#e6c34a', '#5d8fb8', '#e9e2d2'][Math.abs(Math.round(x * 3)) % 3], { glow: .5 });
    for (let x = from; x <= to + .01; x += (to - from) / Math.max(1, Math.round((to - from) / 1.4))) parts.box([.08, 2.15, .1], [x, rise + 1.55, .33], '#9aa2a4', metal);
    for (const y of [.55, 2.65]) parts.box([to - from, .08, .1], [(from + to) / 2, y, .33], '#9aa2a4', metal);
    glassy.push([[from, .33], [to, .33], .55, 2.65, .18]);
    stairs(yard, door, 2.6, 1.5, rise, 2);
    parts.box([3.0, .18, 1.5], [door, 2.95, .75], concrete, { soft: .02, rough: .7 }).box([3.04, .2, .06], [door, 2.95, 1.52], '#a7a196', { rough: .8 });
    parts.bar([door, 2.85, .9], [door, 2.83, .9], .09, '#fff6e2', { sides: 12, glow: 6 });
    // The sign: a box lit from within.
    yard.box([width - .2, .86, .26], [0, 3.85, .36], '#e9e7e1', { soft: .02, rough: .4 });
    // The red letter box at the kerb.
    const [x, z] = [-half + .9, 3.2];
    yard.box([.14, .62, .14], [x, .31, z], '#8e1a1f', painted).box([.52, .78, .42], [x, 1.0, z], look.accent, { soft: .06, rough: .35 }).box([.56, .07, .46], [x, 1.41, z], '#a51d23', { soft: .03, rough: .35 });
    yard.box([.34, .035, .03], [x, 1.24, z + .21], '#1a1415').box([.40, .22, .012], [x, .96, z + .212], '#f7f4ec', { rough: .4 });
    folk(yard, time, [[door - .3, 0, 2.3, 2.6, 1, 'stand', { bag: '#7a5a3a' }], [x + .75, 0, z - .1, -1.4, 4, 'stand']]);
    return { glassy, signs: [{ at: [0, 3.85, .495], size: [width - .3, .8], print: 'post' }] };
  },

  /** A bus terminal: a long roof on columns over the boarding platform, ticket windows in the wall, coaches nosed into their bays and people waiting. */
  terminal(plan, time, parts, yard) {
    const glassy = [], { width, look } = plan, half = width / 2, edge = 6.2, top = 4.6, reach = 7.6;
    // The yard: bays for coaches nosed in on the left and a long bay along the platform on the right.
    yard.box([width + 16, .12, 26], [0, -.04, edge + 13], asphalt, { soft: .01, rough: .95 });
    for (let x = -half; x < -half + 13.1; x += 4.3) yard.box([.12, .01, 11], [x, .025, edge + 5.9], '#e8e6df', { rough: .7 });
    for (const z of [edge + .3, edge + 3.3]) yard.box([half - .2, .01, .12], [half / 2, .025, z], '#e8e6df', { rough: .7 });
    // The platform, its kerb and the strip a cane can feel.
    yard.box([width + 1, .22, edge], [0, .11, edge / 2], '#bcb8ae', { soft: .01, rough: .85 }).box([width + 1, .23, .14], [0, .115, edge - .07], '#d8b13a', { rough: .6 });
    yard.box([width + 1, .01, .3], [0, .225, edge - .6], '#d9b43c', { rough: .7 });
    // The wall behind: ticket windows, a timetable and the doors to the waiting room.
    parts.box([width, top, .1], [0, top / 2, .12], '#cfccc4', { rough: .7 });
    for (const x of [-6.4, -4.9, -3.4]) {
      parts.box([1.1, .9, .04], [x, 1.55, .19], '#e2dccd', { glow: 1, rough: .9 }).box([1.26, 1.06, .1], [x, 1.55, .22], steel, painted).box([1.3, .05, .34], [x, 1.08, .32], '#8a8d8f', metal);
      parts.box([1.2, .24, .05], [x, 2.35, .21], '#1e3a63', { glow: -1.2, soft: .01 });
      glassy.push([[x - .55, .26], [x + .55, .26], 1.1, 2.0, .2]);
    }
    yard.box([2.4, 1.6, .08], [-1.2, 2.2, .2], '#22272b', { soft: .01, rough: .4 });
    doors(parts, glassy, 1.4, .3, 3.2, 2.6, .22, 4);
    glassy.push([[3.0, .3], [5.8, .3], .22, 2.82, .2]);
    parts.box([2.8, 2.6, .04], [4.4, 1.52, .2], '#d9d2c2', { glow: 1, rough: .9 });
    // The roof over the platform on a row of columns, lit from below, with the name on its edge.
    parts.box([width + 1.2, .3, reach], [0, top + .15, reach / 2], '#dcdbd6', { soft: .02, rough: .5 }).box([width + 1.3, .8, .16], [0, top + .2, reach], look.accent, { soft: .02, ...painted });
    for (const z of [2.2, 4.8]) parts.box([width, .04, .16], [0, top - .02, z], '#fffaf0', { glow: 5, rough: .5 });
    const columns = Math.round(width / 6.5);
    for (let at = 0; at <= columns; at++) {
      const x = -half + width * at / columns;
      parts.bar([x, 0, edge - .55], [x, top, edge - .55], .14, '#d9dcdc', { sides: 14, ...painted }).box([.5, .05, .5], [x, .25, edge - .55], steel, painted);
      parts.box([.18, .3, reach - .2], [x, top - .12, (reach - .2) / 2], '#9aa0a3', painted);
    }
    for (const x of [-9.4, -5.2, -1.0]) bench(yard, [x, .22, 3.0], 0, 2.2);
    // 전투를 켠 지도는 탱크가 밟을 수 있게 버스를 낱개로 세운다(assembleCivicFronts).
    if (!ownership.on) for (const row of coachesOf(plan)) coach(yard, ...row);
    folk(yard, time, [
      [-4.9, .22, 1.0, Math.PI, 6, 'stand', { bag: '#4a6b52' }], [-1.5, .69, 3.0, 0, 2, 'sit'], [3.4, .22, 4.9, -.6, 1, 'stand', { case: '#3c5a7a' }], [-4.8, .69, 3.0, 0, 5, 'sit', { skirt: '#3b3f52' }],
      [-4.9, .22, 2.0, Math.PI, 3, 'stand', { case: '#56606a' }], [1.6, .22, 5.0, -.3, 7, 'phone'], [-9.8, .69, 3.0, 0, 4, 'sit'], [-.5, .69, 3.0, 0, 0, 'sit'],
      [2.5, .22, 4.4, .4, 5, 'stand', { skirt: '#4a3f5a', case: '#8a2f32' }], [-7.6, .22, 4.4, 1.2, 1, 'stand', { bag: '#7a5a3a' }],
    ]);
    return { glassy, signs: [{ at: [0, top + .2, reach + .085], size: [Math.min(width * .7, 15), .66], print: 'board' }, { at: [-1.2, 2.2, .245], size: [2.3, 1.5], print: 'notices' }] };
  },

  /** A library: a glass porch at the corner under a light roof of steel and glass, the reading room behind tall glass and the name in letters on the wall. */
  library(plan, time, parts, yard) {
    const glassy = [], { width, height } = plan, half = width / 2, corner = half - 2.3, rise = .15;
    facade(parts, glassy, plan, [-half + .4, half, 3.9], 'curtain');
    // Tall glass in front of the reading room.
    const from = -half + .5, to = corner - 2.4, tall = 3.6;
    parts.box([to - from, tall, .04], [(from + to) / 2, tall / 2 + .2, .18], '#e1dccd', { glow: .8, rough: .9 });
    for (let x = from; x <= to + .01; x += (to - from) / Math.max(1, Math.round((to - from) / 1.25))) parts.box([.07, tall, .16], [x, tall / 2 + .2, .3], '#4b5459', metal);
    for (const y of [.2, 2.6, tall + .2]) parts.box([to - from, .08, .14], [(from + to) / 2, y, .3], '#4b5459', metal);
    glassy.push([[from, .3], [to, .3], .2, tall + .2, .16]);
    // Shelves of books inside.
    for (let x = from + .7; x < to - .5; x += 1.3) {
      parts.box([1.1, 1.5, .03], [x, .95, .21], '#5a4636', { rough: .7 });
      for (let row = 0; row < 3; row++) for (let book = 0; book < 4; book++) parts.box([.24, .3, .02], [x - .39 + book * .26, .48 + row * .44, .235], ['#7d3b33', '#3c5a7a', '#c7b48a', '#4d6b4a', '#8a6a9a'][(row * 3 + book + Math.abs(Math.round(x * 2))) % 5], { rough: .8 });
    }
    // The glass porch, its light roof and the rods that hold it.
    yard.box([5.0, rise, 3.6], [corner, rise / 2, 1.8], granite, stone);
    for (const [a, b] of [[[corner - 2.2, 2.4], [corner + 2.2, 2.4]], [[corner - 2.2, .2], [corner - 2.2, 2.4]], [[corner + 2.2, .2], [corner + 2.2, 2.4]]]) glassy.push([a, b, rise, 3.0, .18]);
    for (const [x, z] of [[corner - 2.2, 2.4], [corner + 2.2, 2.4]]) parts.box([.1, 3.0, .1], [x, rise + 1.5, z], '#4b5459', metal);
    parts.box([4.5, .1, .1], [corner, rise + 3.0, 2.4], '#4b5459', metal);
    doors(parts, glassy, corner, 2.42, 2.0, 2.3, rise, 2, '#4b5459');
    parts.box([4.4, 3.0, .04], [corner, rise + 1.5, .18], '#ded8c9', { glow: 1, rough: .9 });
    parts.box([5.6, .05, 4.4], [corner, 3.55, 2.2], '#8fa6ae', { rough: .06, metal: .6 }).box([5.7, .14, .14], [corner, 3.55, 4.4], '#4b5459', metal);
    for (const x of [corner - 2.6, corner + 2.6]) { parts.box([.12, .2, 4.4], [x, 3.5, 2.2], '#4b5459', metal); parts.bar([x, 5.0, .2], [x, 3.6, 4.3], .02, '#4b5459', metal); }
    // A box for returned books, bicycles and a bench.
    yard.box([.8, 1.25, .6], [corner - 3.6, .63, 3.6], '#2f6146', { soft: .04, rough: .4 });
    for (const at of [0, .7, 1.4]) addBicycle(yard, [-half + 1.2 + at, 0, 2.2], ['#2c5d8a', '#b8432f', '#d8d4c8'][at * 10 % 3]);
    bench(yard, [(from + to) / 2 + .8, 0, 2.0], 0, 1.8);
    folk(yard, time, [[(from + to) / 2 + .5, .47, 2.0, 0, 2, 'sit'], [corner - .8, rise, 3.6, Math.PI + .3, 1, 'stand', { bag: '#2e4a6b' }], [corner + 1.2, 0, 5.4, 2.8, 4, 'stand', { bag: '#8a3a32' }]]);
    return { glassy, signs: [nameSign(plan)] };
  },

  /** A sports hall: ribbed metal walls with a band of high windows, a door at one end at street level under a steel canopy hung from rods, and the name large on the wall. */
  gym(plan, time, parts, yard) {
    const glassy = [], { width, height } = plan, half = width / 2, door = -half + 2.4;
    for (const [from, to] of [[-half, door - 1.6], [door + 1.6, half]]) parts.box([to - from, 1.1, .2], [(from + to) / 2, .55, .2], '#9d998f', { rough: .9 });
    facade(parts, glassy, plan, [door - 1.6, door + 1.6, 3.2], 'band');
    doors(parts, glassy, door, .32, 2.6, 2.6, .05);
    for (const x of [door - 1.5, door + 1.5]) parts.box([.2, 3.2, .3], [x, 1.6, .2], '#9d998f', { rough: .9 });
    yard.box([4.0, .05, 4.6], [door, .025, 2.3], '#a9a59b', { rough: .8 });
    // The canopy hangs from two rods.
    parts.box([4.2, .22, 2.4], [door, 3.2, 1.2], '#e3e5e4', { soft: .02, ...painted }).box([4.24, .3, .08], [door, 3.2, 2.4], '#145d74', painted);
    for (const x of [door - 1.8, door + 1.8]) parts.bar([x, 4.9, .2], [x, 3.25, 2.3], .025, steel, metal);
    parts.bar([door, 3.08, 1.2], [door, 3.06, 1.2], .1, '#fff6e2', { sides: 12, glow: 6 });
    for (const at of [0, .7]) addBicycle(yard, [half - 2.2 + at, 0, 1.6], ['#3b6e4a', '#2c5d8a'][at * 10 % 2]);
    folk(yard, time, [[door + 2.6, 0, 3.4, -2.4, 0, 'stand', { bag: '#1e2a3a' }], [door + 3.4, 0, 2.6, 2.0, 3, 'phone']]);
    yard.add(new THREE.SphereGeometry(.12, 16, 10), [door + 2.2, .12, 3.9], '#d5702b', { rough: .6 });
    return { glassy, signs: [{ at: [half * .25, Math.min(height - 2.6, 5.0), .27], size: [Math.min(width * .62, 9), .95], print: 'letters' }] };
  },

  /** A centre whose upper floor reaches out over the glass of the ground floor, with the name on its edge. There is no canopy. */
  recess(plan, time, parts, yard) {
    if (plan.look.frame) return theatreFront(plan, time, parts, yard);
    const glassy = [], { width, height, look } = plan, half = width / 2, deep = 2.2, low = 3.6, { span, x } = recessFace(width, look), tall = Math.min(height - low, 3.2);
    facade(parts, glassy, plan, [-half, half, low], 'punched');
    parts.box([width, low, .1], [0, low / 2, .14], '#6f6c66', { rough: .8 });
    // The floor above, carried out on its own, lit from below.
    parts.box([span, tall, deep], [x, low + tall / 2, deep / 2 + .1], look.over, { soft: .02, rough: .7 });
    parts.box([span - .1, .04, deep - .1], [x, low - .02, deep / 2 + .1], '#fffaf0', { glow: 1.3 }).box([span + .02, .22, deep + .02], [x, low + .11, deep / 2 + .1], look.band, { soft: .01, ...painted });
    parts.box([span - .5, low - .2, .04], [x, (low - .2) / 2 + .1, .2], '#ded8c9', { glow: 1, rough: .9 });
    for (let at = 0; at <= 5; at++) parts.box([.07, low - .1, .1], [x - (span - .6) / 2 + (span - .6) * at / 5, low / 2, .3], steel, metal);
    doors(parts, glassy, x - look.side * 1.2, .32, 2.0, 2.4, .05);
    glassy.push([[x - (span - .6) / 2, .3], [x + (span - .6) / 2, .3], .05, low - .1, .18]);
    yard.box([span, .05, deep + 1], [x, .025, (deep + 1) / 2], '#b2ada3', { rough: .8 });
    addPlanter(yard, [x - look.side * (span / 2 + 1.2), 0, 1.1], 1.6, 2);
    folk(yard, time, [[x - look.side * .4, 0, 3.0, Math.PI - .4, 5, 'stand', { skirt: '#3b3f52' }], [x + look.side * 2.0, 0, 1.6, .6, 2, 'phone']]);
    return { glassy, signs: [nameSign(plan)] };
  },

  /** A small house used as a clinic or a museum: a door up a few steps from the side under a small roof, and a signboard on posts by the path. */
  house(plan, time, parts, yard) {
    const glassy = [], { width, look } = plan, half = width / 2, door = -half + 1.6, rise = .45;
    facade(parts, glassy, plan, [door - .7, door + .7, 2.4], 'punched');
    yard.box([1.6, rise, 1.4], [door, rise / 2, .7], granite, stone);
    for (let at = 1; at < 3; at++) yard.box([.33, rise - at * .15, 1.4], [door + .8 + (at - .5) * .33, (rise - at * .15) / 2, .7], at % 2 ? '#aba599' : granite, stone);
    parts.box([1.0, 2.1, .1], [door, rise + 1.05, .24], look.cross ? '#e9e6dc' : '#7a5232', { rough: .6 }).box([.04, .25, .06], [door + .35, rise + 1.05, .31], pale, metal);
    // A small roof of tiles over the door.
    for (const side of [-1, 1]) parts.box([1.0, .06, 1.5], [door + side * .45, 2.98, .75], '#5d4a3c', { turn: [0, 0, side * -.42], rough: .8 });
    parts.box([.08, .5, .08], [door - .75, 2.6, 1.4], '#5d4a3c').box([.08, .5, .08], [door + .75, 2.6, 1.4], '#5d4a3c');
    // A signboard on two posts where the path leaves the street.
    const mid = door + 3.5, wide = 2.6;
    for (const x of [mid - wide / 2 + .1, mid + wide / 2 - .1]) yard.bar([x, 0, 3.6], [x, 1.75, 3.6], .045, look.cross ? pale : '#5d4632', { sides: 8, ...painted });
    yard.box([wide, .62, .08], [mid, 1.4, 3.6], look.accent, { soft: .01, rough: .5 });
    if (look.cross) for (const [w, h] of [[.4, .13], [.13, .4]]) yard.box([w, h, .03], [mid + wide / 2 - .35, 1.4, 3.66], '#2f9a6f', { soft: .004, rough: .4 });
    bench(yard, [half - 1.3, 0, 1.3], 0, 1.6);
    folk(yard, time, look.cross ? [[half - 1.5, .47, 1.3, 0, 2, 'sit', { hair: '#b9b5ad' }]] : [[door + 1.0, 0, 2.5, 2.9, 1, 'stand', { bag: '#7a5a3a' }]]);
    if (!look.cross) for (const [x, size, tone] of [[door - .2, .9, '#c9a45c'], [door + .7, .66, '#b98f4a']]) {
      const jar = [[0, 0], [.34, 0], [.46, .22], [.50, .5], [.42, .78], [.28, .9], [.32, .98], [.26, .98]].map(([r, y]) => new THREE.Vector2(r * size, y * size));
      yard.add(new THREE.LatheGeometry(jar, 16), [x, .02, 2.0], tone, { rough: .95 });
    }
    return { glassy, signs: [nameSign(plan)] };
  },

  /** A village hall, shaped by its record. A one-storey shed of sheet metal has a sliding door and no canopy. Older halls of two floors have a small tiled porch, newer ones a steel stair up the front, and halls of three floors a long slab with the name on the parapet. */
  hall(plan, time, parts, yard) {
    const glassy = [], { width, height, look, floors, year = 2010, name } = plan, half = width / 2, digit = Number(name.match(/\d/)?.[0] ?? 0);
    const form = floors < 2 ? 'shed' : floors > 2 ? 'tall' : year < 2006 ? 'porch' : 'stair', side = digit % 2 ? 1 : -1, door = form === 'shed' || form === 'stair' ? side * (half - 1.7) : 0, wide = form === 'tall' ? 3 : 2.2, rise = form === 'shed' ? .12 : .3;
    facade(parts, glassy, plan, [door - wide / 2 - .1, door + wide / 2 + .1, 2.5], 'punched');
    yard.box([wide + 1.2, rise, 1.6], [door, rise / 2, .8], granite, stone);
    doors(parts, glassy, door, .3, wide, 2.2, rise, form === 'tall' ? 4 : 2, form === 'shed' ? '#c9ccca' : steel);
    const board = (x, y, w) => { yard.box([w + .1, .7, .08], [x, y, .3], steel, painted); return { at: [x, y, .36], size: [w, .62], print: 'board' }; }, signs = [];
    if (form === 'shed') signs.push(board(door - side * .9, 2.95, Math.min(width - .6, 5.2)));
    if (form === 'stair') {
      // A slab over the door and a steel stair up the front to the floor above.
      parts.box([wide + 1.0, .18, 1.4], [door, 2.85, .7], concrete, { soft: .02, rough: .7 });
      const run = 4.2, from = door - side * 1.8, up = Math.min(height - 1, 3.2);
      parts.box([Math.hypot(run, up), .12, 1.1], [from - side * run / 2, up / 2, .75], '#5f6669', { turn: [0, 0, side * Math.atan2(up, run)], ...painted });
      parts.box([1.4, .12, 1.2], [from + side * .2, up, .75], '#5f6669', painted);
      doors(parts, glassy, from + side * .2, .3, 1.0, 2.1, up + .06, 1);
      for (const z of [.2, 1.3]) parts.bar([from - side * run, .95, z], [from, up + .95, z], .025, pale, metal);
      signs.push(board(0, Math.min(height - .8, up + 1.4), Math.min(width - 2, 6)));
    }
    if (form === 'porch') {
      // A small porch with a tiled gable on two round posts.
      for (const x of [-1.5, 1.5]) parts.bar([x, 0, 1.7], [x, 2.75, 1.7], .1, '#ebe7dd', { sides: 12, rough: .6 });
      for (const way of [-1, 1]) parts.box([2.1, .1, 2.5], [way * .95, 3.18, 1.0], '#4d585b', { turn: [0, 0, way * -.45], rough: .7 });
      parts.box([3.5, .32, 2.2], [0, 2.86, 1.0], '#ebe7dd', { soft: .02, rough: .7 });
      signs.push(board(0, Math.min(height - .8, 4.5), Math.min(width - 2, 5.4)));
    }
    if (form === 'tall') {
      parts.box([width - 1.2, .22, 1.9], [0, 2.95, .95], concrete, { soft: .02, rough: .7 }).box([width - 1.16, .3, .06], [0, 2.95, 1.9], '#8a857b', { rough: .8 });
      signs.push(board(0, 3.85, Math.min(width - 1.6, 7)));
    }
    if (form !== 'shed') {
      // A stone with the name where the path meets the road.
      yard.add(new THREE.DodecahedronGeometry(.8, 1).scale(1.5, .9, .55), [side * -(half - 1.2), .62, 3.6], '#8e887d', { rough: .95 });
      if (form !== 'porch') signs.push({ at: [side * -(half - 1.2), .66, 4.06], size: [1.7, .56], print: 'stone' });
    }
    // A pole with the loudspeakers of the village.
    const px = -side * (half - .5);
    yard.bar([px, 0, 2.4], [px, 6.6, 2.4], .05, pale, { sides: 10, end: .03, ...metal }).box([.7, .25, .7], [px, .12, 2.4], granite, { soft: .03 });
    for (const turn of [-.5, .5]) yard.add(new THREE.ConeGeometry(.22, .34, 12, 1, true).rotateX(Math.PI / 2), [px + turn * .5, 6.0, 2.52], '#b9bec0', metal);
    if (form === 'shed') {
      // The low table where people sit, and their shoes before it.
      const x = -side * Math.min(half - 1.6, 2.8), z = 2.3;
      for (const [ax, az] of [[-1, -.7], [1, -.7], [-1, .7], [1, .7]]) yard.box([.10, .36, .10], [x + ax, .18, z + az], '#7a5230', { rough: .8 });
      for (let slat = 0; slat < 11; slat++) yard.box([2.3, .05, .15], [x, .39, z - .8 + slat * .16], slat % 2 ? '#a87644' : '#9a6a3c', { soft: .01, rough: .7 });
      for (const ax of [-.5, -.25]) yard.box([.09, .06, .25], [x + ax, .03, z + 1.15], '#d9d6cd', { soft: .02 });
      folk(yard, time, [[x - .6, -.07, z + .35, .2, 5, 'sit', { hair: '#b9b5ad' }], [x + .55, -.07, z + .3, -.3, 3, 'sit', { hair: '#cfccc4', skirt: '#4a4f66' }]]);
    } else {
      const x = form === 'stair' ? side * -(half - 3.4) : side * (half - 1.8);
      bench(yard, [x, 0, 1.3], 0, 1.6);
      folk(yard, time, form === 'porch' ? [[.6, rise, 2.2, 2.7, 3, 'stand', { hair: '#cfccc4', skirt: '#4a4f66' }]] : form === 'tall' ? [[x - .2, .47, 1.3, 0, 5, 'sit', { hair: '#b9b5ad' }], [-1.2, 0, 3.4, 2.2, 7, 'stand']] : [[x - .2, .47, 1.3, 0, 5, 'sit', { hair: '#b9b5ad' }]]);
    }
    return { glassy, signs };
  },
};

/** 정류장의 재질이 정문에도 비추던 등(partsMaterial 의 `lamp`)의 빛을 꼭짓점에 적는다. 벽은 조각의 좌표로 묶이므로 셰이더가 정문의 자리를 모른다. */
function lamplit({ position, normal, finish }) {
  const [half, up, deep] = doorLamp;
  for (let at = 0; at < position.length; at += 3) {
    if (finish[at + 2] < 0 || position[at + 1] < .5) continue;
    const x = Math.max(-half, Math.min(half, position[at])) - position[at], y = up - position[at + 1], z = deep - position[at + 2], away = x * x + y * y + z * z;
    finish[at + 2] += Math.max(0, (x * normal[at] + y * normal[at + 1] + z * normal[at + 2]) / Math.sqrt(away) * .85 + .15) / (.5 + away) * 4.4;
  }
}

/** 정문의 벽, 창, 캐노피, 기둥. 건물의 벽과 같은 재질의 단계와 끝을 쓰고(shared/draw-rules.js 의 `wall`), 조각마다 한 메시로 묶인다(part-spans.js). `breaks` 면 정문이 붙은 건물이 무너질 때 함께 지운다. 쓴 재질을 돌려준다. */
export function* civicWallSteps(group, fronts, detail, breaks) {
  const kept = fronts.filter(({ look }) => look.style);
  if (!kept.length) return;
  const material = partsMaterial('Facade civic', detail, [0, -1000, 0]);
  for (const plan of kept) {
    const parts = new Parts();
    styles[plan.look.style](plan, undefined, parts, skipped);
    lamplit(parts);
    // 바닥의 높이는 메시에 두고 자리와 방향만 꼭짓점에 옮긴다. 셰이더가 바닥에서 잰 높이로 먼지를 칠한다.
    const mesh = new THREE.Mesh(yield* parts.buildSteps({ compact: true }), material);
    mesh.geometry.applyMatrix4(seat(plan, () => 0, { lift: 0 }));
    mesh.position.y = plan.floor;
    mesh.name = 'Facade civic';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.ringed = true;
    if (breaks) mesh.userData.house = plan.host;
    group.add(mesh);
    yield;
  }
  return material;
}

/** 정문의 앞마당과 유리, 글자. 벽은 `civicWallSteps` 가 짓는다. */
export function assembleCivicFronts(group, fronts, ground, { sheet, prints, unlit, cut, solid, clear, signs, time }) {
  fronts.forEach((plan, index) => {
    if (!plan.look.style) return;
    const matrix = [seat(plan, () => plan.floor, { lift: 0 })], name = 'Park piece';
    let built;
    const yard = new Parts(), body = () => built ??= styles[plan.look.style](plan, time, skipped, yard);
    crowd(group, () => { body(); return modelled(yard); }, solid, matrix, { name, derived: true });
    if (ownership.on && plan.look.style === 'terminal') for (const [x, z, tone, turn] of coachesOf(plan)) {
      const parts = new Parts(), at = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z).premultiply(matrix[0]).multiply(new THREE.Matrix4().makeTranslation(0, 0, 5.6));
      coach(parts, 0, -5.6, tone);
      const mesh = new THREE.InstancedMesh(parts.build({ compact: true }), solid, 1);
      mesh.setMatrixAt(0, at);
      mesh.name = 'Coach'; Object.assign(mesh.userData, { look: tone, far: coachFar(tone) }); mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    // Custom shells already have glazing. Their entrance uses just the opaque inserts.
    if (!plan.custom) crowd(group, () => panes(body().glassy), clear, matrix, { name, cast: false });
    const quads = which => sheet.quads(body().signs.filter(({ print }) => (print === 'letters') === which).map(({ at, size, print }) => ({ at, size, run: [1, 0], box: print === 'notices' ? signs.notices : signs[print][index] })));
    lettered(group, () => quads(false), prints, matrix);
    if (plan.look.prints.includes('letters')) lettered(group, () => quads(true), cut, matrix);
    // The cloth shows on both sides, mirrored on the back.
    if (plan.look.style === 'portico') lettered(group, () => {
      const at = body().flag, [left, up, w, h] = signs.flag, waves = 9, cloth = Array.from({ length: waves }, (_, part) => {
        const bend = step => Math.sin(step * 1.1) * .10 * step / waves, from = [at[0] + 1.8 * part / waves, at[1] + bend(part)], to = [at[0] + 1.8 * (part + 1) / waves, at[1] + bend(part + 1)], size = Math.hypot(to[0] - from[0], to[1] - from[1]);
        return { at: [(from[0] + to[0]) / 2, at[2] - part * .03, (from[1] + to[1]) / 2], run: [(to[0] - from[0]) / size, (to[1] - from[1]) / size], size: [size, 1.2], box: [left + w * part / waves, up, w / waves, h] };
      });
      return sheet.quads(cloth.flatMap(part => [part, { ...part, run: part.run.map(value => -value), box: [part.box[0] + part.box[2], part.box[1], -part.box[2], part.box[3]] }]));
    }, unlit, matrix, { cast: true });
  });
}

// Where the eye stands before each style: what it looks at, what must show and how far off it stands, all along the front, out of it and up.
const views = {
  portico: ({ width, height }) => ({ target: [0, height > 12 ? 4.2 : 2.2, 3.0], shown: [[0, height > 12 ? 7.2 : 4.5, 4.4], [-4.2, 1.2, 4.0], [width / 2 - 2.2, .6, 6.5]], away: height > 12 ? [16, 18, 20] : [13, 15, 17.5], ideal: 26, wide: 54 }),
  post: ({ width }) => ({ target: [width / 2 - 2.4, 2.2, 1.2], shown: [[0, 3.85, .5], [width / 2 - 1.5, 1.6, 1.6], [-width / 2 + .9, 1, 3.2]], away: [11, 12.5, 14.5], ideal: 22, wide: 50 }),
  terminal: ({ width }) => ({ target: [.6, 2.2, 4.0], shown: [[0, 4.8, 7.6], [-4.9, 1.6, .6], [2, 1.6, 4.6], [8, 2.2, 8], [-width / 2 + 2.2, 2, 9]], away: [17, 19, 21], ideal: 16, wide: 44 }),
  library: ({ width }) => ({ target: [width / 2 - 4.4, 2.4, 2.2], shown: [[width / 2 - 2.3, 2.4, 2.4], [width / 2 - 2.3, 3.6, 4.4], [0, 4.7, .3], [-width / 2 + 3, 3, .4]], away: [12, 14, 16.5], ideal: 28, wide: 54, tight: true }),
  gym: ({ width }) => ({ target: [-width / 8, 2.8, 1.4], shown: [[-width / 2 + 2.4, 2.4, 1.4], [width / 8, 4.2, .3], [width / 2 - 1, 4, .3]], away: [12.5, 14.5, 17], ideal: 22, wide: 50 }),
  recess: ({ width, look: { side, span } }) => ({ target: [side * (width / 2 - span / 2), 2.4, 2.0], shown: [[side * (width / 2 - span / 2), 5.2, 2.5], [side * (width / 2 - span / 2) - side * 1.2, 1.2, .5], [-side * (width / 2 - 1), 2, 1]], away: [11, 13, 15.5], ideal: 24, wide: 56 }),
  house: ({ width }) => ({ target: [-width / 2 + 3.2, 1.4, 2.0], shown: [[-width / 2 + 1.6, 2.4, .6], [-width / 2 + 4.5, 1.4, 3.6], [width / 2 - 1.3, 1, 1.3]], away: [9, 10.5, 12.5], ideal: 22, wide: 56, small: true }),
  hall: ({ width }) => ({ target: [0, 1.6, 1.8], shown: [[0, 3, .4], [-width / 2 + 1.7, 1.6, 1.2], [width / 2 - 1.7, 1.6, 1.2], [0, 1, 3.4]], away: [9, 10.5, 13], ideal: 24, wide: 60, small: true }),
};

export const civicSubjects = fronts => fronts.filter(({ look }) => look.style).map(plan => {
  const { name, point, toRoad, look } = plan, { small, tight, ...view } = views[look.style](plan);
  if (plan.origin) {
    const { floor, origin, kind } = plan, sign = nameSign(plan);
    if (sign) {
      const { at: [along, up, out], size: [length, tall] } = sign;
      const high = up > 6, house = look.style === 'house', library = look.style === 'library';
      const target = [along - (house ? 1 : 0), out, library ? 4.7 : look.style === 'recess' ? up - 1.4 : up * .55 + .35];
      const shown = [-1, 1].flatMap(side => [-tall / 2, tall / 2].map(dy => [along + side * length / 2, out, up + dy]));
      shown.push([library ? plan.width / 2 - 2.3 : along - (house ? 3.5 : (look.side ?? 0) * 1.2), library ? 2.42 : .4, 1.2]);
      return { kind, name, point, origin, floor, toRoad, reach: 80, target, shown, ideal: 8, wide: look.style === 'recess' ? 24 : 52, sun: 34,
        zoom: house ? 1.32 : library ? 1.35 : undefined, away: high || library ? [14, 16, 18] : house ? [8, 9, 11] : look.style === 'recess' ? [8, 9, 10, 12, 14] : [10, 12, 14], up: [1.6, 1.8, 2], narrow: 1.2, frontage: true, recess: look.style === 'recess' };
    }
  }
  // A door among close walls keeps them out of the sides of the picture.
  return { kind: plan.kind, name, point, toRoad, reach: 45, sun: 34, up: small ? [1.7, 2.2, 3.2] : [1.8, 2.5, 3.6], narrow: 1.4, ...tight && { small: true }, ...view };
});
export { coach, coachesOf, kinds as civicKinds };
