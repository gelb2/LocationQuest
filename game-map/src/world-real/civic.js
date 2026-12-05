import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { shotsIn } from '../mapped/shots.js';
import { within } from '../mapped/stop-sites.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { write } from './print-sheet.js';
import { addPlanter, crowd, dress, panes, seat } from './scenery.js';
import { wallFrame } from './street-buildings/exterior-geometry.js';

const kinds = {
  우체국: { accent: '#a81e25', ink: '#fff', stone: ['#c9c3b7', '#c2bbad', '#cfc9be'] },
  행정복지센터: { accent: '#20528f', ink: '#fff', stone: ['#cbc7bd', '#c3beb2', '#d2cec5'] },
  버스터미널: { accent: '#1d4f91', ink: '#fff' },
  도서관: { accent: '#2f6146', ink: '#fff', stone: ['#b98e6f', '#b08463', '#c1977a'] },
  문화센터: { accent: '#6b3550', ink: '#fff', stone: ['#b9b3ab', '#aea79e', '#c4beb6'] },
  체육관: { accent: '#17667f', ink: '#fff', stone: ['#d5d8d8', '#cbd0d1', '#dde0df'] },
  가족센터: { accent: '#c8642c', ink: '#fff', stone: ['#ded2bb', '#d5c8af', '#e4dac6'] },
  박물관: { accent: '#5a3c24', ink: '#f3e3bd', stone: ['#b8a17c', '#ad9570', '#c3ad89'] },
  보건진료소: { accent: '#f4f5f1', ink: '#1f6f63', stone: ['#e6e6df', '#dcddd5', '#eeeee8'], small: true },
  마을회관: { small: true, looks: [
    { accent: '#f3efe3', ink: '#23402f', stone: ['#a45c45', '#9a533d', '#ae6750'] }, { accent: '#2c6149', ink: '#fff', stone: ['#ddd3bd', '#d3c8b0', '#e5dcc8'] }, { accent: '#f3efe3', ink: '#1f3f66', stone: ['#b5ab9b', '#a99f8f', '#c1b7a7'] },
  ] },
  // Only one map has a station. Its entrance is built with that map.
  역: {},
};
const steel = '#3a4044', pale = '#bcc1c2', granite = '#a19b90';
const metal = { rough: .3, metal: .7 }, painted = { rough: .45, metal: .3 };

/** The wall of each public building that holds its main door: the one nearest to the photographed spot with room before it. */
export function civicPlans(data, ground) {
  const { buildings } = data.structures, built = areaIndex(buildings), street = areaIndex(data.street.roadSurfaces);
  return shotsIn(data.manifest).filter(shot => kinds[shot.kind]).flatMap(({ point: [x, z], kind, name }) => {
    const walls = buildings.flatMap(item => item.ring.slice(1).map((end, index) => ({ item, wall: wallFrame(item.ring[index], end) })))
      .filter(({ item, wall }) => wall.length > (kinds[kind].small ? 5 : 6.5) && Math.hypot(item.point[0] - x, item.point[1] - z) < 160)
      .map(found => {
        // A front takes the piece of a long wall next to the spot.
        const { wall } = found, width = Math.min(wall.length - .3, kinds[kind].small ? 11 : 17), middle = Math.max(width / 2, Math.min(wall.length - width / 2, wall.project(x, z)[0]));
        const before = out => { const [px, , pz] = wall.at(middle, 0, out); return [px, pz]; }, [px, pz] = before(0), steps = [2, 4, 6, 8, 10, 12, 14, 16];
        const blocked = steps.filter(out => built(...before(out))).length, open = steps.some(out => street(...before(out)));
        return { ...found, width, middle, away: Math.hypot(px - x, pz - z) + blocked * 5 + (open ? 0 : 12) - (found.item.name === name ? 30 : 0) };
      });
    const best = walls.sort((a, b) => a.away - b.away)[0];
    if (!best || best.away > 24) return [];
    const { wall, item, width, middle } = best, [px, , pz] = wall.at(middle, 0), [ox, , oz] = wall.at(middle, 0, 1);
    const point = [px, pz], floor = ground(px + (ox - px) * 2, pz + (oz - pz) * 2);
    const { looks = [], ...own } = kinds[kind], look = { ...own, ...looks[Number(name.match(/\d/)?.[0] ?? 0) % looks.length] };
    return [{ kind, name, look, point, toRoad: [ox - px, oz - pz], width, height: Math.max(kinds[kind].small ? 3.4 : 6.4, item.baseY + item.heightM - floor), floor }];
  });
}

/** Whether a wall carries one of these fronts. */
export const facedBy = fronts => wall => fronts.some(({ point }) => { const [along, off] = wall.project(...point); return Math.abs(off) < .3 && along > 0 && along < wall.length; });
/** Small fixtures do not stand between a main door and its street. */
export const inForecourt = fronts => point => fronts.some(front => { const [along, out] = within(front, point); return Math.abs(along) < front.width / 2 + 6 && out > -1 && out < 13; });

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

export function civicPrints(sheet, fronts) {
  if (!fronts.some(({ look }) => look.accent)) return undefined;
  return {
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
    boards: fronts.map(({ look, name }) => look.accent && sheet.add(1000, 96, (ctx, width, height) => {
      ctx.fillStyle = look.accent;
      ctx.fillRect(0, 0, width, height);
      write(ctx, name, [30, 6, width - 60, height - 12], look.ink);
    })),
    plaques: fronts.map(({ look, name }) => look.accent && sheet.add(90, 420, (ctx, width, height) => {
      const letters = [...name.replace(/ /g, '')], step = Math.min(64, (height - 20) / letters.length);
      ctx.fillStyle = '#f5f2e8';
      ctx.fillRect(0, 0, width, height);
      letters.forEach((letter, at) => write(ctx, letter, [6, height / 2 + (at - letters.length / 2) * step, width - 12, step], '#17191b', 900));
    })),
  };
}

const deck = .45, porch = { half: 2.9, out: 2.3, tall: 3.2 };

/** Stone slabs with open joints, and rows of windows around and above the door. */
function cladding(parts, { width, height }, stone, open = porch.half) {
  const half = width / 2, columns = Math.round(width / 1.15), slab = width / columns, storeys = Math.round((height - 3.6) / 3.3), storey = (height - 3.7) / storeys;
  const bays = Math.max(2, Math.round(width / 2.9)), bay = width / bays;
  parts.box([width + .1, height + .55, .12], [0, (height + .55) / 2, .08], '#56544e', { rough: .9 });
  for (let row = 0, rows = Math.ceil((height + .5) / .78); row < rows; row++) for (let column = 0; column < columns; column++) {
    const low = row * .78, x = -half + (column + .5) * slab, top = Math.min(low + .765, height + .5);
    if (top - low < .1 || (Math.abs(x) < open && low < 3)) continue;
    parts.box([slab - .016, top - low, .06], [x, (low + top) / 2, .17], row < 1 ? granite : stone[(row * 5 + column * 3 + (row * column) % 4) % 3], { soft: .006, rough: .82 });
  }
  parts.box([width + .3, .12, .5], [0, height + .6, .12], pale, painted);
  const pane = (x, y, wide, tall, lit) => {
    parts.box([wide + .16, tall + .16, .10], [x, y, .23], steel, painted).box([wide, tall, .02], [x, y, .285], '#51656f', { rough: .08, metal: .85, glow: lit ? -.6 : 0 });
    parts.box([.05, tall, .05], [x, y, .30], steel, painted).box([wide, .04, .05], [x, y + tall * .22, .30], steel, painted).box([wide + .34, .06, .26], [x, y - tall / 2 - .10, .30], pale, { rough: .6 });
  };
  for (let at = 0; at < bays; at++) {
    const x = -half + (at + .5) * bay;
    for (let floor = 0; floor < storeys; floor++) pane(x, 3.9 + floor * storey + storey * .48, bay * .64, storey * .52, (at * 5 + floor * 3) % 4 > 1);
    if (Math.abs(x) > open + bay * .4) pane(x, 1.9, bay * .64, 1.7, at % 2);
  }
}

/** The door of a village hall under its flat roof, with a low table where people sit. */
function smallFront(plan) {
  const parts = new Parts(), { accent, stone } = plan.look, { width, kind } = plan, half = width / 2, wide = 1.25, top = 2.72, clinic = kind === '보건진료소';
  cladding(parts, plan, stone, wide + .2);
  parts.box([wide * 2 + 1.6, .30, 2.5], [0, .0, 1.25], granite, { soft: .02, rough: .85 }).box([wide * 2 + .9, .14, 1.9], [0, .21, .95], '#b0aa9e', { soft: .02, rough: .85 });
  parts.box([wide * 2 + .1, top, .06], [0, top / 2 + .2, .16], '#d9d2c2', { glow: 1, rough: .9 }).box([1.2, 1.9, .10], [-.5, 1.2, .22], '#8a6544', { rough: .6 });
  for (const x of [-wide, 0, wide]) parts.box([.09, top, .10], [x, top / 2 + .2, .42], pale, metal);
  for (const y of [.32, 1.0, 2.3, top + .18]) parts.box([wide * 2, .08, .09], [0, y, .42], pale, metal);
  for (const x of [-.12, .12]) parts.box([.03, .5, .07], [x, 1.35, .48], steel, painted);
  // The roof over the door carries the name.
  const reach = 1.9, long = Math.min(width - .4, 6.2);
  parts.box([long, .20, reach], [0, top + .42, reach / 2], '#c9c4b8', { soft: .02, rough: .8 }).box([long + .04, .70, .12], [0, top + .78, reach - .02], accent, { soft: .015, ...painted }).box([long - .4, .03, reach - .3], [0, top + .31, reach / 2], '#9c7248', { rough: .6 });
  for (const x of [-long / 2 + .22, long / 2 - .22]) parts.bar([x, 0, reach - .22], [x, top + .34, reach - .22], .075, pale, { sides: 12, ...metal });
  parts.bar([0, top + .30, 1.0], [0, top + .27, 1.0], .10, '#fff6e2', { sides: 12, glow: 6 });
  parts.box([.42, 1.96, .06], [-wide - .48, 1.5, .34], '#6b5233', { soft: .015, rough: .6 });
  // A pole with the flag and, at a hall, the loudspeakers of the village.
  parts.bar([-half + .5, 0, 2.5], [-half + .5, 7.2, 2.5], .045, pale, { sides: 10, end: .03, ...metal }).ball([.13, .13, .13], [-half + .5, 7.25, 2.5], '#d7b45a', metal).box([.7, .25, .7], [-half + .5, .12, 2.5], granite, { soft: .03 });
  addPlanter(parts, [clinic ? half - 1.2 : -wide - 2.1, 0, .75], 1.6, clinic ? 0 : 1);
  if (clinic) {
    for (const [w, h] of [[.42, .14], [.14, .42]]) parts.box([w, h, .03], [long / 2 - .45, top + .78, reach + .06], '#2f9a6f', { soft: .004, rough: .4 });
    for (const x of [1.9, 2.9]) parts.box([.06, .42, .4], [x, .2, 1.2], steel, painted);
    parts.box([1.5, .06, .42], [2.4, .44, 1.2], '#9a6a3c', { soft: .01, rough: .6 });
    addPerson(parts, [2.4, .03, 1.22], .1, { ...dress(2), pose: 'sit', hair: '#b9b5ad' });
  } else {
    // The low table, shoes before it and peppers drying on a mat.
    const [x, z] = [Math.max(3.5, Math.min(half - 1, 4.2)), 2.4];
    for (const [px, pz] of [[-1, -.7], [1, -.7], [-1, .7], [1, .7]]) parts.box([.10, .36, .10], [x + px, .18, z + pz], '#7a5230', { rough: .8 });
    for (let slat = 0; slat < 11; slat++) parts.box([2.3, .05, .15], [x, .39, z - .8 + slat * .16], slat % 2 ? '#a87644' : '#9a6a3c', { soft: .01, rough: .7 });
    for (const px of [-.5, -.25]) parts.box([.09, .06, .25], [x + px, .03, z + 1.15], '#d9d6cd', { soft: .02 });
    addPerson(parts, [x - .6, -.07, z + .35], .2, { ...dress(5), pose: 'sit', hair: '#b9b5ad' });
    addPerson(parts, [x + .55, -.07, z + .3], -.3, { ...dress(3), pose: 'sit', hair: '#cfccc4', skirt: '#4a4f66' });
    parts.box([1.9, .02, 1.3], [-3.0, .08, 3.6], '#6f8a5a', { soft: .004, rough: .95 });
    for (let pepper = 0; pepper < 150; pepper++) parts.bar([-3.8 + pepper * .8192 % 1 * 1.6, .11, 3.05 + pepper * .671 % 1 * 1.1], [-3.8 + pepper * .8192 % 1 * 1.6 + Math.sin(pepper) * .10, .11, 3.05 + pepper * .671 % 1 * 1.1 + Math.cos(pepper) * .10], .02, pepper % 5 ? '#b3261e' : '#8f1c18', { sides: 4, end: .006, rough: .5 });
    for (const turn of [-.5, .5]) parts.add(new THREE.ConeGeometry(.22, .34, 12, 1, true).rotateX(Math.PI / 2), [-half + .5 + turn * .5, 5.4, 2.62], '#b9bec0', metal);
  }
  addPerson(parts, [.7, .28, 1.4], .4, { ...dress(1), bag: '#4a6b52' });
  return { solid: parts, glass: panes([[[-wide, .46], [wide, .46], .3, top + .2, .18]]), name: { at: [0, top + .78, reach + .05], size: [long - .1, Math.min(.62, (long - .1) * .096)] }, plaque: [-wide - .48, 1.5, .376] };
}

/** The main door of one public building and all that stands around it. x runs along the wall, z out of it. */
function front(plan) {
  const parts = new Parts(), { accent, stone } = plan.look, { kind, width } = plan, glassy = [], half = width / 2;
  if (stone) cladding(parts, plan, stone);

  // A glazed porch with sliding doors, its floor three steps up.
  parts.box([porch.half * 2 + 1.1, deck, porch.out + 1.5], [0, deck / 2, (porch.out + 1.5) / 2], granite, { soft: .02, rough: .85 });
  for (let step = 1; step < 3; step++) parts.box([porch.half * 2 + 1.1, deck - step * .15, .33], [0, (deck - step * .15) / 2, porch.out + 1.5 + step * .33 - .165], step % 2 ? '#aba599' : granite, { soft: .015, rough: .85 });
  for (let step = 0; step < 3; step++) parts.box([porch.half * 2 + 1.0, .006, .05], [0, deck - step * .15 + .002, porch.out + 1.46 + step * .33], '#3b3d3c', { rough: .9 });
  const { half: side, out, tall } = porch, top = deck + tall;
  parts.box([side * 2, .03, out], [0, deck + .015, out / 2], '#8d8a84', { rough: .25 });
  parts.box([side * 2 - .2, tall, .04], [0, deck + tall / 2, .24], '#d9d2c2', { glow: 1.1, rough: .9 });
  parts.box([side * 2 - .1, .06, out - .1], [0, top - .06, out / 2], '#efe9dc', { glow: 1.5 });
  for (const x of [-1.5, 0, 1.5]) parts.box([.9, .03, .12], [x, top - .10, out * .55], '#fffaf0', { glow: 5, rough: .5 });
  parts.box([1.9, 1.05, .5], [-1.4, deck + .53, .62], '#8a6544', { rough: .6, soft: .02 });
  parts.box([2.0, .05, .62], [-1.4, deck + 1.08, .62], '#e8e4d8', { rough: .3 });
  parts.box([.5, .42, .05], [-1.1, deck + 1.36, .55], '#15181a', { rough: .3 });
  parts.box([1.2, 2.2, .06], [1.5, deck + 1.1, .30], '#4c5a5e', { rough: .2, metal: .3 });
  for (const x of [-side, -1.25, 1.25, side]) parts.box([.10, tall, .10], [x, deck + tall / 2, out], steel, painted);
  for (const x of [-side, side]) { parts.box([.10, tall, .10], [x, deck + tall / 2, .2], steel, painted); parts.box([.08, .08, out], [x, deck + 2.36, out / 2], steel, painted); }
  for (const y of [deck + .05, deck + 2.36, top - .04]) parts.box([side * 2, y > 3 ? .14 : .09, .11], [0, y, out], steel, painted);
  for (const x of [-.62, .62]) { parts.box([.04, 2.2, .06], [x < 0 ? -.03 : .03, deck + 1.18, out + .03], pale, metal); parts.box([1.16, .12, .05], [x, deck + .12, out + .03], pale, metal); }
  parts.box([2.5, .16, .16], [0, deck + 2.40, out + .06], pale, metal);
  glassy.push([[-side, out], [side, out], deck, top, .16], [[-side, .2], [-side, out], deck, top, .2], [[side, .2], [side, out], deck, top, .2], [[-1.2, out + .03], [1.2, out + .03], deck + 1.1, deck + 1.24, .55]);

  // The canopy carries the name.
  const reach = out + 1.5;
  parts.box([side * 2 + 1.4, .30, reach + .3], [0, top + .19, reach / 2 + .1], pale, { soft: .03, rough: .5 });
  parts.box([side * 2 + 1.5, .92, .14], [0, top + .34, reach + .3], accent, { soft: .02, ...painted });
  for (const x of [-side - .68, side + .68]) parts.box([.10, .92, reach], [x, top + .34, reach / 2 + .2], accent, { soft: .02, ...painted });
  parts.box([side * 2 + 1.0, .03, reach - out - .1], [0, top + .02, (reach + out) / 2 + .1], '#9c7248', { rough: .6 });
  for (const x of [-2.2, 0, 2.2]) parts.bar([x, top + .0, out + .8], [x, top - .02, out + .8], .09, '#fff6e2', { sides: 12, glow: 6 });
  for (const x of [-side - .3, side + .3]) {
    parts.bar([x, deck, reach - .05], [x, top + .05, reach - .05], .13, '#d4d0c6', { sides: 16, rough: .5 });
    parts.bar([x, deck, reach - .05], [x, deck + .08, reach - .05], .17, steel, { sides: 16, ...painted });
  }

  // A ramp runs along the wall, with rails on both sides of it.
  const start = side + .55, length = 4.6, near = reach - .1, far = reach - 1.5;
  const at = [near, far].flatMap(z => [[start, 0, z], [start + length, 0, z], [start, deck, z]]);
  parts.flat([0, 1, 2, 3, 5, 4, 2, 1, 4, 2, 4, 5].flatMap(index => at[index]), '#a7a196', { rough: .85 });
  for (const z of [near - .04, far + .04]) for (const y of [.55, .85]) {
    parts.bar([start, deck + y, z], [start + length, y + .02, z], .02, pale, metal);
    parts.bar([start, deck + y, z], [start - .3, deck + y, z], .02, pale, metal);
  }
  for (const z of [near - .04, far + .04]) for (let post = 0; post <= 4; post++) parts.bar([start + length * post / 4, 0, z], [start + length * post / 4, deck * (1 - post / 4) + .86, z], .02, pale, metal);
  for (const y of [.55, .88]) parts.bar([-side - .4, deck + y, reach - .4], [-side - .4, y, reach + .75], .02, pale, metal);

  // What stands around the door.
  addPlanter(parts, [-half + 1.3, 0, 1.0], 2.2, 1);
  if (half > 6.6) addPlanter(parts, [half - 1.0, 0, 1.0], 1.6, 2);
  parts.bar([-side - 1.6, 0, reach + .2], [-side - 1.6, 8.4, reach + .2], .05, pale, { sides: 10, end: .035, ...metal });
  parts.ball([.14, .14, .14], [-side - 1.6, 8.45, reach + .2], '#d7b45a', metal);
  parts.box([.9, .3, .9], [-side - 1.6, .15, reach + .2], granite, { soft: .03 });
  parts.box([.46, 2.14, .07], [-side - .44, deck + 1.55, out + .02], '#6b5233', { soft: .015, rough: .6 });
  parts.box([.10, 2.5, .08], [-side - .44, deck + 1.25, out - .04], steel, painted);
  if (kind === '우체국') {
    // The red letter box.
    const x = side + 1.2, z = reach + 1.0;
    parts.box([.14, .62, .14], [x, .31, z], '#8e1a1f', painted).box([.52, .78, .42], [x, 1.0, z], accent, { soft: .06, rough: .35 }).box([.56, .07, .46], [x, 1.41, z], '#a51d23', { soft: .03, rough: .35 });
    parts.box([.34, .035, .03], [x, 1.24, z + .21], '#1a1415').box([.40, .22, .012], [x, .96, z + .212], '#f7f4ec', { rough: .4 });
  } else if (kind === '박물관') {
    // Baskets and jars woven from straw.
    for (const [x, size, tone] of [[side + 1.1, 1, '#c9a45c'], [side + 2.1, .72, '#b98f4a'], [side + 1.6, .5, '#d6b777']]) {
      const z = reach + .9 + (size < .6 ? .7 : 0), jar = [[0, 0], [.34, 0], [.46, .22], [.50, .5], [.42, .78], [.28, .9], [.32, .98], [.26, .98]].map(([r, y]) => new THREE.Vector2(r * size, y * size));
      parts.add(new THREE.LatheGeometry(jar, 20), [x, .02, z], tone, { rough: .95 });
      for (let row = 1; row < 9; row++) { const y = row * .1 * size, r = row < 3 ? .40 + row * .035 : row < 6 ? .50 : .50 - (row - 5) * .055; parts.add(new THREE.TorusGeometry(r * size, .022 * size, 5, 22).rotateX(Math.PI / 2), [x, .02 + y, z], row % 2 ? '#a67c3a' : '#dcc083', { rough: .95 }); }
    }
  } else if (kind === '체육관') {
    const x = side + 2.6, z = reach + .7;
    parts.box([.9, .4, .9], [x, .2, z], granite, { soft: .04 }).add(new THREE.SphereGeometry(.48, 36, 24), [x, .84, z], '#d5702b', { rough: .6 });
    for (const turn of [[0, 0, 0], [0, Math.PI / 2, 0], [Math.PI / 2, 0, 0]]) parts.add(new THREE.TorusGeometry(.481, .011, 5, 40), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(x, .84, z), '#2a1d16', { rough: .7 });
  } else if (kind === '도서관') {
    const x = side + 1.3, z = reach + .9;
    parts.box([.8, 1.25, .6], [x, .63, z], accent, { soft: .04, rough: .4 }).box([.56, .07, .03], [x, 1.02, z + .30], '#101413').box([.6, .24, .012], [x, .68, z + .302], '#f5f2e6');
  }
  if (half > 7.5) {
    const x = 3.2 - half;
    parts.box([1.9, 1.2, .10], [x, 1.45, 1.9], steel, painted).box([2.0, .07, .34], [x, 2.09, 1.95], steel, painted);
    for (const leg of [-.85, .85]) parts.box([.07, 1.5, .07], [x + leg, .75, 1.9], steel, painted);
  }
  addPerson(parts, [1.9, 0, reach + 2.3], 2.8, { ...dress(1), bag: '#7a5a3a' });
  addPerson(parts, [-1.3, deck, reach - .4], .5, { ...dress(3), pose: 'phone' });
  addPerson(parts, [-3.6, 0, reach + 1.6], 1.4, { ...dress(6), skirt: '#3a3f55' });
  return { solid: parts, glass: panes(glassy) };
}

export function assembleCivicFronts(group, fronts, ground, { sheet, prints, unlit, solid, clear, signs }) {
  fronts.forEach((plan, index) => {
    if (!plan.look.accent) return;
    const matrix = [seat(plan, () => plan.floor, { lift: 0 })], range = [0, 190], { half, out, tall } = porch, reach = out + 1.5, top = deck + tall, { small } = plan.look;
    let built;
    const body = () => built ??= small ? smallFront(plan) : front(plan);
    crowd(group, () => body().solid.build(), solid, matrix, { range });
    crowd(group, () => body().glass, clear, matrix, { range, cast: false });
    const [left, up, w, h] = signs.flag, waves = 9, flagAt = small ? [-plan.width / 2 + .5, 2.5, 6.5] : [-half - 1.6, reach + .2, 7.6], cloth = Array.from({ length: waves }, (_, part) => {
      const bend = at => Math.sin(at * 1.1) * .10 * at / waves, from = [flagAt[0] + 1.8 * part / waves, flagAt[1] + bend(part)], to = [flagAt[0] + 1.8 * (part + 1) / waves, flagAt[1] + bend(part + 1)], size = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return { at: [(from[0] + to[0]) / 2, flagAt[2] - part * .03, (from[1] + to[1]) / 2], run: [(to[0] - from[0]) / size, (to[1] - from[1]) / size], size: [size, 1.2], box: [left + w * part / waves, up, w / waves, h] };
    });
    crowd(group, () => sheet.quads(small ? [
      { ...body().name, run: [1, 0], box: signs.boards[index] }, { at: body().plaque, run: [1, 0], size: [.38, 1.8], box: signs.plaques[index] },
    ] : [
      { at: [0, top + .34, reach + .376], run: [1, 0], size: [half * 2 + 1.3, (half * 2 + 1.3) * .096], box: signs.boards[index] },
      { at: [-half - .44, deck + 1.55, out + .06], run: [1, 0], size: [.42, 1.96], box: signs.plaques[index] },
      ...(plan.width > 15 ? [{ at: [-plan.width / 2 + 3.2, 1.45, 1.955], run: [1, 0], size: [1.76, 1.07], box: signs.notices }] : []),
    ]), prints, matrix, { range, cast: false });
    // Cloth shows on both sides, mirrored on the back.
    crowd(group, () => sheet.quads(cloth.flatMap(part => [part, { ...part, run: part.run.map(value => -value), box: [part.box[0] + part.box[2], part.box[1], -part.box[2], part.box[3]] }])), unlit, matrix, { range });
  });
}

export const civicSubjects = fronts => fronts.filter(({ look }) => look.accent).map(({ name, look, point, toRoad }) => look.small
  ? { name, point, toRoad, reach: 45, sun: 34, ideal: 26, wide: 60, target: [.3, 1.2, 2.0], shown: [[0, 2, 3.5], [-2.4, 2, 2], [3, 2.6, 1]], away: [8.5, 10, 12.5], up: [1.7, 2.2, 3.2], narrow: 1.4 }
  : { name, point, toRoad, reach: 45, sun: 34, ideal: 28, wide: 56, target: [-.3, 1.6, 2.6], shown: [[0, 3.4, 4], [-3.4, 2, 2.4], [2.4, 1.2, 2.6]], away: [11.5, 13.5, 16], up: [1.9, 2.6, 3.8], narrow: 1.4 });
