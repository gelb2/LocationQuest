import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { bridgeSites } from '../mapped/bridge-sites.js';
import { waterLevel } from '../mapped/water-level.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { write } from './print-sheet.js';
import { crowd, dress, lettered, modelled } from './scenery.js';
import { drawRules } from '../shared/draw-rules.js';

const granite = ['#bdb7aa', '#b1aa9c', '#c7c1b4'], concrete = '#b4b0a6', dull = { rough: .9 };
// Pale tubes, green bars or dark tubes between posts.
const styles = [
  { post: '#aeb6b8', tube: '#bfc6c7', finish: { rough: .5, metal: .35 } }, { post: '#2f5d57', tube: '#3a6f67', finish: { rough: .45, metal: .3 } }, { post: '#8e959a', tube: '#7a8489', finish: { rough: .5, metal: .35 } },
];

const petal = new THREE.PlaneGeometry(.068, .06), spot = new THREE.Object3D(), blooms = [['#d1447f', '#e98bb2'], ['#8a3fae', '#b57bd0'], ['#e8562f', '#f0a13a'], ['#f2e9ee', '#e27aa6']];

/** Places along a rail: metres from its near end, height over the deck and metres outwards. */
const onRail = ({ a, along, out }, [ox, oz]) => (far, up, off) => [a[0] + along[0] * far + out[0] * off - ox, up, a[1] + along[1] * far + out[1] * off - oz];
const turnOf = ({ along }) => [0, -Math.atan2(along[1], along[0]), 0];

/** The rail at its recorded height, the raised edge it stands on and what hangs from it. */
function railing(parts, run, origin, height, style, near) {
  const at = onRail(run, origin), turn = turnOf(run), { post, tube, finish } = styles[style], count = Math.round(run.length / 2), pitch = run.length / count;
  const beam = (from, to, up, off, size, hex, rest) => parts.box([to - from, ...size], at((from + to) / 2, up, off), hex, { turn, ...rest });
  // The edge beam overhangs the deck. Rain leaves dark runs below its spouts.
  beam(-.1, run.length + .1, -.02, .02, [.46, .56], concrete, { soft: .03, rough: .85 });
  beam(-.1, run.length + .1, -.54, .0, [.62, .50], '#a7a39a', { soft: .02, rough: .9 });
  beam(-.1, run.length + .1, .20, -.02, [.10, .44], '#c3bfb5', { soft: .02, rough: .8 });
  const foot = .25, top = foot + height;
  for (let index = 0; index <= count; index++) {
    const far = index * pitch;
    parts.box([.09, height, .11], at(far, foot + height / 2, .02), post, { turn, soft: .012, ...finish }).box([.20, .025, .24], at(far, foot + .012, .02), post, { turn, soft: .006, ...finish });
    if (near && index % 4 === 2) parts.box([.10, .34, .06], at(far + pitch / 2, -.42, .31), '#6f6d66', { turn, ...dull });
  }
  parts.bar(at(0, top, .02), at(run.length, top, .02), .045, tube, { sides: 8, ...finish });
  if (style === 1) {
    for (const up of [foot + .10, top - .12]) beam(0, run.length, up, .02, [.05, .04], post, finish);
    const bars = [], size = Math.max(.14, run.length / 420), low = foot + .1, high = top - .12;
    for (let far = size; far < run.length; far += size) bars.push(...[[far, low], [far + .022, low], [far + .022, high], [far, low], [far + .022, high], [far, high]].flatMap(([place, up]) => at(place, up, .02)));
    parts.flat(bars, post, finish);
  } else {
    const rows = Math.max(1, Math.round(height / .24) - 1);
    for (let row = 1; row <= rows; row++) parts.bar(at(0, foot + height * row / (rows + 1), .02), at(run.length, foot + height * row / (rows + 1), .02), .024, tube, { sides: 6, ...finish });
  }
  // Flowers hang on the rail near the spot.
  if (near && height > .8) for (let index = 1; index < Math.min(count, 9); index += 2) {
    const far = (index + .5) * pitch, color = blooms[(index >> 1) % blooms.length];
    parts.box([1.1, .20, .24], at(far, top - .20, .19), '#6f4632', { turn, soft: .03, rough: .8 });
    for (let leaf = 0; leaf < 420; leaf++) {
      const x = leaf * .8192 % 1 - .5, fall = (leaf * .671 % 1) ** 1.7, side = leaf * .5497 % 1, out = Math.sin(side * 3.1) * .16;
      spot.position.set(...at(far + x * 1.24, top + .10 - fall * .46 + out * .3, .10 + side * .26));
      spot.lookAt(spot.position.x + run.out[0] + x * .6, spot.position.y + .9 - fall, spot.position.z + run.out[1] + Math.sin(leaf) * .5);
      spot.rotateZ(leaf * 2.4);
      spot.updateMatrix();
      parts.add(petal, spot.matrix, leaf % 3 ? color[leaf % 2] : ['#4c7a33', '#39612a'][leaf % 2], { rough: .85 });
    }
  }
}

/** The stone at the end of a bridge with its name. */
function nameStone(parts, at, turn) {
  parts.box([2.1, 1.0, .62], at(-1.15, .0, .0), granite[1], { turn, soft: .03, ...dull }).box([1.9, 1.28, .46], at(-1.15, 1.0, .0), granite[0], { turn, soft: .035, ...dull }).box([2.06, .14, .58], at(-1.15, 1.70, .0), granite[2], { turn, soft: .04, ...dull });
  for (const off of [-.245, .245]) parts.box([1.62, .66, .03], at(-1.15, 1.10, off), '#1f2326', { turn, soft: .01, rough: .25 });
}

function bridge(site, origin) {
  const parts = new Parts(), { run, runs, rail, deck } = site, style = deck.widthM > 20 ? 0 : site.front ? 2 : deck.lengthM > 60 ? 1 : 0;
  for (const own of runs) railing(parts, own, origin, rail, style, own === run);
  const at = onRail(run, origin), turn = turnOf(run);
  nameStone(parts, at, turn);
  // People cross on the footway. One of them looks at the water.
  const [tx, tz] = run.out, away = Math.atan2(tx, tz);
  addPerson(parts, at(5.2, .17, -.75), away, { ...dress(3), pose: 'phone' });
  addPerson(parts, at(11, .17, -1.5), Math.atan2(run.along[0], run.along[1]), { ...dress(1), bag: '#7a5a3a' });
  addPerson(parts, at(12.2, .17, -1.1), Math.atan2(run.along[0], run.along[1]), { ...dress(6), skirt: '#3a3f55' });
  return parts;
}

export const crossingPrints = (sheet, data) => bridgeSites(data).map(({ name }) => sheet.add(360, 140, (ctx, width, height) => {
  ctx.fillStyle = '#1f2326';
  ctx.fillRect(0, 0, width, height);
  write(ctx, name, [16, 14, width - 32, height - 28], '#ece5cf', 900);
}));

export function assembleCrossings(group, data, { sheet, prints, solid, bridges }) {
  bridgeSites(data).forEach((site, index) => {
    const { run, deck: { deckY } } = site, { a, along, out } = run, at = onRail(run, a), matrix = [new THREE.Matrix4().makeTranslation(a[0], deckY, a[1])], name = 'Park piece', { parkPiece, bridge: whole } = drawRules();
    // 난간의 끝에서 끝까지가 이 거리 안에 든다.
    const wide = Math.max(...site.runs.flatMap(own => [0, own.length].map(far => Math.hypot(own.a[0] + own.along[0] * far - a[0], own.a[1] + own.along[1] * far - a[1]))));
    crowd(group, () => modelled(bridge(site, a)), solid, matrix, { name, wide, derived: true });
    lettered(group, () => sheet.quads([1, -1].map(side => ({ at: at(-1.15, 1.10, side * .264), run: along.map(value => value * side * Math.sign(along[0] * out[1] - along[1] * out[0]) ), size: [1.54, .6], box: bridges[index] }))), prints, matrix);
    crowd(group, () => {
      const parts = new Parts();
      for (const own of site.runs) for (const up of [.3, .25 + site.rail]) parts.box([own.length, .10, .16], onRail(own, a)(own.length / 2, up, .02), '#8e959a', { turn: turnOf(own) });
      return parts.build({ compact: true });
    }, solid, matrix, { name: 'Impostor bridge rails', wide, range: [parkPiece.end.m, whole.end.m] });
  });
}

/** From the bank beside a bridge, with its name at hand, the rail running off and the water below. */
export function crossingSubjects(data) {
  const level = waterLevel(data), wet = areaIndex(data.surface.water);
  return bridgeSites(data).map(({ name, run: { a, along, out, length }, deck, front }) => {
    const far = along[0] * out[1] - along[1] * out[0] > 0 ? 1 : -1, steps = Array.from({ length: Math.ceil(length) }, (_, step) => step), at = (step, off) => [0, 1].map(axis => a[axis] + along[axis] * step + out[axis] * off);
    // The nearest place along the rail where water comes out below it.
    const flows = [2, 5, 9].map(off => steps.filter(step => wet(...at(step, off)))).find(list => list.length) ?? [length / 2], flow = Math.min(flows[flows.length >> 1], flows[0] + 4);
    // Where the river comes up to the street there is no bank to stand on.
    const brook = deck.deckY - level(...at(flow, 2)) < 4.2, above = !brook, near = above || flow < 9.5;
    return { name, point: a, toRoad: out, floor: deck.deckY, reach: 60, low: true, sun: 34, least: 4, ideal: above ? 50 : near ? 38 : 30, wide: above ? 78 : 60, narrow: 1.3, level: above ? 1.2 : undefined, line: above ? undefined : far * flow * (near ? 1 : .65),
      target: [far * Math.min(near ? 3 : 8, .6 + flow * (near ? .24 : .42)), 0, -.2], shown: [[far * -1.1, .3, 1.2], [far * 5, .2, 1], [far * -1.1, .3, .6], front ? [far * 16, .2, 1] : [far * flow, 2, level(...at(flow, 2)) - deck.deckY + .1]], away: [9.5, 12, 15].map(away => away * (near ? 1 : Math.min(1.5, 1 + flow / 40))), up: near ? [1.7, 2.6, 4] : [3.2, 4.4, 5.6] };
  });
}

/** Fences and posts leave the view of its name free. */
export const besideBridge = data => ([x, z]) => bridgeSites(data).some(({ run: { a, along, out } }) => {
  const far = (x - a[0]) * along[0] + (z - a[1]) * along[1], off = (x - a[0]) * out[0] + (z - a[1]) * out[1];
  return far > -12 && far < 20 && off > -.6 && off < 18;
});
/** Whether a photographed bridge draws this rail itself. */
export const ownRail = data => (deck, { start, end }) => bridgeSites(data).some(site => site.deck === deck && site.runs.some(({ a, b }) => Math.hypot(a[0] + b[0] - start[0] - end[0], a[1] + b[1] - start[1] - end[1]) < 2));
