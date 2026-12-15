// 정본: [종로·광화문 랜드마크](../../../../design/JONGNO-LANDMARKS-CANON.md#광화문광장과-청계광장)
import * as THREE from 'three';
import { bakeVerticalAO, chiseled, lofted as tube } from '../mesh-utils.js';
import { metal, turned } from './facade-kit.js';
import { addPerson } from '../people.js';
import { dress } from '../scenery.js';

// Swept parts take the shared height shading at their own foot.
const lofted = (...args) => bakeVerticalAO(tube(...args), .72, 1);

// The statues, fixtures and stone of 광화문광장 and 청계광장. Every model faces +z (south) and stands on y = 0.
const bronze = '#5b4a33', patina = '#4f5a49', dark = '#3b3226', gilt = '#a6874a';
const granite = ['#bdb7aa', '#b3ad9f', '#c6c0b3'], paler = '#d3cdbf';
const cast = { rough: .42, metal: .78 }, dull = { rough: .88 };
const curve = points => new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));

/** A stone block whose edges are worn: ShuraHall's chiseled stone. */
function block(parts, [w, h, d], at, hex, seed, finish = dull) {
  parts.add(chiseled(w, h, d, seed), at, hex, finish);
}

/** 세종대왕상 (2009, 김영원): the king seated 6.2 m high on a granite pedestal 4.2 m high, a book in his left hand, the right hand held out. */
export function sejong(parts) {
  const bronze = '#b08a4a', dark = '#8c6c3a', cast = { rough: .5, metal: .35 };
  block(parts, [11.6, .5, 9.4], [0, .25, 0], granite[1], 3);
  block(parts, [10.6, .5, 8.4], [0, .75, 0], granite[0], 4);
  block(parts, [9.2, 2.7, 7.0], [0, 2.35, 0], granite[2], 5);
  block(parts, [9.6, .5, 7.4], [0, 3.95, 0], paler, 6);
  // Carved panels on the long sides and the bronze name plate on the front.
  for (const side of [-1, 1]) block(parts, [.08, 1.7, 5.2], [side * 4.62, 2.35, 0], '#a49e91', 7 + side);
  parts.box([3.4, .9, .06], [0, 2.5, 3.52], dark, { soft: .02, ...cast });
  const b = 4.2;
  // The throne: a low seat, a back panel with a curved crest and arm rests.
  block(parts, [4.6, 1.2, 3.2], [0, b + .6, -.5], bronze, 11, cast);
  parts.add(lofted(curve([[-2.1, b + 1.2, -1.95], [-1.9, b + 3.4, -2.0], [0, b + 3.8, -2.05], [1.9, b + 3.4, -2.0], [2.1, b + 1.2, -1.95]]), () => [.24, .5], 32, 8), undefined, bronze, cast);
  parts.box([3.9, 2.4, .35], [0, b + 2.35, -2.0], bronze, { soft: .1, ...cast });
  for (const side of [-1, 1]) parts.add(lofted(curve([[side * 2.2, b + 1.2, -1.7], [side * 2.25, b + 2.0, -.6], [side * 2.2, b + 2.0, .7]]), () => .2, 12, 8), undefined, bronze, cast);
  // The robe falls over the knees to the seat's front; the boots show below its hem.
  parts.add(lofted(curve([[0, b + 1.0, 1.45], [0, b + 1.5, 1.2], [0, b + 1.9, .2], [0, b + 2.2, -.6]]), u => [1.4 - u * .35, .75 - u * .2], 18, 16, .03), undefined, bronze, cast);
  for (const side of [-1, 1]) {
    parts.add(lofted(curve([[side * .6, b + 1.85, -.4], [side * .62, b + 1.9, .6], [side * .64, b + 1.75, 1.15]]), () => .48, 14, 12, .02), undefined, bronze, cast);
    parts.add(lofted(curve([[side * .64, b + 1.6, 1.25], [side * .66, b + .7, 1.35], [side * .68, b + .05, 1.45]]), u => .46 + u * .12, 12, 12, .03), undefined, bronze, cast);
    parts.add(turned([[.22, 0], [.24, .1], [.18, .22]], 12).scale(1.4, 1, 2.2), [side * .66, b - .02, 1.7], dark, cast);
  }
  // Body: the dragon robe with its jade belt and the round badge on the chest.
  parts.add(lofted(curve([[0, b + 1.9, -.55], [0, b + 2.8, -.6], [0, b + 3.7, -.62], [0, b + 4.2, -.6]]), u => [1.05 - u * .1 + Math.sin(u * Math.PI) * .08, .72 - u * .12], 16, 18, .025), undefined, bronze, cast);
  parts.add(new THREE.TorusGeometry(1.02, .08, 6, 28).scale(1, 1, .7).rotateX(Math.PI / 2), [0, b + 2.55, -.6], gilt, cast);
  parts.add(new THREE.CylinderGeometry(.42, .42, .05, 20).rotateX(Math.PI / 2), [0, b + 3.45, -.02], gilt, cast);
  // Arms in wide sleeves: the left rests the open book on the lap, the right is held out, palm forward.
  const arm = (points, wide) => parts.add(lofted(curve(points), u => .28 + u * wide, 18, 12, .02), undefined, bronze, cast);
  arm([[-1.05, b + 4.0, -.6], [-1.25, b + 3.2, -.4], [-1.1, b + 2.65, .2], [-.6, b + 2.55, .85]], .18);
  arm([[1.05, b + 4.0, -.6], [1.3, b + 3.2, -.35], [1.25, b + 3.0, .35], [1.0, b + 3.35, .95]], .16);
  parts.ball([.3, .42, .14], [1.0, b + 3.65, 1.1], bronze, cast);
  for (let finger = 0; finger < 4; finger++) parts.bar([.9 + finger * .07, b + 3.85, 1.1], [.9 + finger * .075, b + 4.12, 1.12], .035, bronze, { sides: 6, ...cast });
  block(parts, [.95, .12, .7], [-.45, b + 2.62, 1.0], dark, 13, cast);
  parts.box([.9, .02, .62], [-.45, b + 2.69, 1.0], '#6a5a40', { rough: .5, metal: .6 });
  // Head with the short beard and the winged cap (익선관).
  parts.add(lofted(curve([[0, b + 4.15, -.55], [0, b + 4.4, -.55]]), () => .3, 4, 12), undefined, bronze, cast);
  parts.ball([.7, .92, .78], [0, b + 4.85, -.45], bronze, cast);
  parts.add(turned([[.06, 0], [.22, -.3], [.08, -.45]], 10), [0, b + 4.6, -.12], bronze, cast);
  parts.add(turned([[.42, 0], [.44, .32], [.36, .5], [.22, .58]], 20), [0, b + 5.1, -.48], dark, cast);
  for (const side of [-1, 1]) parts.add(lofted(curve([[side * .12, b + 5.5, -.85], [side * .35, b + 5.85, -.88], [side * .45, b + 6.05, -.82]]), u => [.09 + u * .03, .02], 6, 6), undefined, dark, cast);
}

/** 이순신장군상 (1968, 김세중): the admiral in armour, his long sword held upright in his right hand, 6.5 m on a pedestal 10.5 m high. */
export function yiSunsin(parts) {
  block(parts, [7.8, .6, 7.8], [0, .3, 0], granite[1], 21);
  block(parts, [6.4, 2.4, 6.4], [0, 1.8, 0], granite[2], 22);
  block(parts, [6.8, .4, 6.8], [0, 3.2, 0], paler, 23);
  // The tall pedestal narrows a little to its cornice.
  parts.add(turned([[2.0, 3.4], [1.82, 9.7], [2.1, 9.9], [2.15, 10.5]], 4).rotateY(Math.PI / 4), undefined, granite[0], dull);
  parts.box([1.6, 3.2, .06], [0, 6.6, 1.95], '#9a948a', { soft: .02, ...dull });
  for (let row = 0; row < 3; row++) parts.box([.18, 2.6, .07], [-.4 + row * .4, 6.6, 1.97], '#2d2a25', dull);
  const b = 10.5;
  block(parts, [2.2, .3, 1.8], [0, b + .15, 0], bronze, 24, cast);
  // Legs in boots under the armour skirt, which reaches the knees.
  for (const side of [-1, 1]) {
    parts.add(lofted(curve([[side * .36, b + .3, .05], [side * .38, b + 1.4, 0], [side * .38, b + 2.4, -.02]]), u => .32 - u * .05, 10, 12), undefined, bronze, cast);
    parts.add(turned([[.3, 0], [.32, .1], [.22, .25]], 12).scale(1, 1, 1.5), [side * .36, b + .3, .18], dark, cast);
  }
  parts.add(lofted(curve([[0, b + 1.6, 0], [0, b + 2.6, -.02], [0, b + 3.5, -.05]]), u => [1.25 - u * .4, .8 - u * .25], 12, 18, .05), undefined, bronze, cast);
  // Plates of the armour in rows down the skirt.
  for (let row = 0; row < 5; row++) parts.add(new THREE.TorusGeometry(1.18 - row * .08, .035, 4, 26).scale(1, 1, .66).rotateX(Math.PI / 2), [0, b + 1.75 + row * .35, 0], patina, cast);
  parts.add(lofted(curve([[0, b + 3.4, -.05], [0, b + 4.3, -.08], [0, b + 4.9, -.1]]), u => [.95 + Math.sin(u * Math.PI) * .12, .62], 12, 18, .02), undefined, bronze, cast);
  // The cape falls behind from the shoulders.
  parts.skin([0, .25, .5, .75, 1].map(t => Array.from({ length: 9 }, (_, at) => { const a = (at / 8 - .5) * 2.2; return [Math.sin(a) * (1.0 + t * .35), b + 4.8 - t * 3.3, -.35 - Math.cos(a) * (.5 + t * .25) - t * .2]; })), bronze, cast);
  parts.add(lofted(curve([[-1.0, b + 4.7, -.1], [1.0, b + 4.7, -.1]]), () => .32, 8, 10), undefined, bronze, cast);
  // Arms: the right hand grips the sword before the body, the left rests at the side.
  parts.add(lofted(curve([[.95, b + 4.65, -.05], [1.15, b + 3.9, .2], [.75, b + 3.4, .55]]), u => .27 - u * .05, 12, 10), undefined, bronze, cast);
  parts.add(lofted(curve([[-.95, b + 4.65, -.05], [-1.12, b + 3.8, .05], [-1.05, b + 3.05, .12]]), u => .27 - u * .05, 12, 10), undefined, bronze, cast);
  parts.ball([.26, .3, .26], [.7, b + 3.35, .62], bronze, cast);
  parts.ball([.24, .28, .24], [-1.05, b + 2.9, .14], bronze, cast);
  // The sword in its scabbard, tip down at the feet, hilt and guard at the hand.
  parts.bar([.68, b + .35, .78], [.68, b + 3.15, .66], .075, dark, { sides: 8, ...cast });
  parts.box([.5, .07, .16], [.68, b + 3.2, .65], gilt, { soft: .02, ...cast });
  parts.bar([.68, b + 3.25, .65], [.68, b + 3.75, .63], .05, dark, { sides: 8, ...cast });
  // Head in the helmet with its neck guard and the tassel on top.
  parts.ball([.62, .78, .66], [0, b + 5.25, .02], bronze, cast);
  parts.add(turned([[.42, 0], [.44, .3], [.34, .48], [.1, .62]], 20), [0, b + 5.42, 0], dark, cast);
  parts.add(turned([[.55, 0], [.5, .1], [.42, .3]], 20), [0, b + 5.1, -.05], dark, cast);
  parts.bar([0, b + 6.0, 0], [0, b + 6.35, 0], .05, gilt, { sides: 6, ...cast });
  parts.ball([.14, .28, .14], [0, b + 6.45, 0], '#7d2a1f', { rough: .7 });
}

/** 스프링 (2006, Claes Oldenburg·Coosje van Bruggen): a band coiled into a cone 20 m high, blue outside and red inside, in a shallow pool. */
export function spring(parts) {
  parts.add(turned([[4.8, 0], [4.8, .35], [4.4, .4], [4.4, .3]], 40), undefined, granite[1], dull);
  parts.add(new THREE.CylinderGeometry(4.4, 4.4, .05, 40), [0, .3, 0], '#3f5459', { rough: .08, metal: .3, glow: .15 });
  const turns = 10, steps = 400, band = .78, thick = .14;
  const at = (t, out, lift) => { const angle = t * turns * Math.PI * 2, r = (2.3 * (1 - t) ** .9 + .35 + Math.sin(t * Math.PI) * .25) + out, y = .3 + t * 19.4 + lift; return [Math.cos(angle) * r, y, Math.sin(angle) * r]; };
  const sheet = (out, hex) => parts.skin([-band, band].map(lift => Array.from({ length: steps + 1 }, (_, s) => at(s / steps, out, lift * (1 - s / steps * .55)))), hex, { rough: .38, metal: .25 });
  sheet(thick, '#4a3d8f');
  sheet(-thick, '#c43a33');
  for (const lift of [-band, band]) parts.skin([thick, -thick].map(out => Array.from({ length: steps + 1 }, (_, s) => at(s / steps, out, lift * (1 - s / steps * .55)))), '#e9e6de', { rough: .5 });
}

/** 해치상 before 광화문's terrace: a heavy lion-like beast crouching on a carved stone base, forelegs straight under a broad
 * chest, head large with round eyes, a curled mane and a single horn, facing south. Statue about 2 m long and 1.9 m high on a
 * base 1.0 m high (표현값 from photographs, Sadopaul CC BY-SA 4.0). */
export function haechi(parts) {
  const stoneHex = '#ddd7ca', shade = '#cbc4b5', b = 1.0;
  block(parts, [1.5, .55, 2.3], [0, .275, 0], granite[0], 31);
  parts.add(turned([[.95, 0], [1.05, .12], [.9, .3], [.95, .42], [1.08, .45]], 24).scale(.78, 1, 1.15), [0, .55, 0], granite[2], dull);
  // The body: haunches low at the back, the chest high at the front.
  parts.add(lofted(curve([[0, b + .45, -.85], [0, b + .62, -.3], [0, b + .85, .25], [0, b + 1.05, .55]]), u => [.6 - u * .05, .5 + u * .08], 16, 18, .03), undefined, stoneHex, dull);
  for (const side of [-1, 1]) {
    parts.add(lofted(curve([[side * .42, b + .55, -.7], [side * .5, b + .45, -.4], [side * .45, b + .22, -.1]]), u => .3 - u * .08, 10, 12), undefined, stoneHex, dull);
    parts.ball([.3, .18, .44], [side * .48, b + .1, -.02], shade, dull);
    parts.add(lofted(curve([[side * .3, b + .95, .55], [side * .32, b + .5, .7], [side * .33, b + .12, .78]]), u => .17 - u * .03, 10, 10), undefined, stoneHex, dull);
    parts.ball([.3, .18, .38], [side * .33, b + .1, .92], shade, dull);
  }
  // A head as wide as the chest, the snout, round eyes under heavy brows, the nose; a horn on the crown.
  parts.ball([.95, .82, .8], [0, b + 1.48, .78], stoneHex, dull);
  parts.ball([.62, .4, .4], [0, b + 1.32, 1.12], stoneHex, dull);
  parts.ball([.3, .16, .14], [0, b + 1.4, 1.3], shade, dull);
  parts.box([.5, .05, .08], [0, b + 1.14, 1.3], '#8f887b', { soft: .02, ...dull });
  for (const side of [-1, 1]) { parts.ball([.2, .2, .14], [side * .2, b + 1.6, 1.12], shade, dull); parts.ball([.24, .1, .14], [side * .21, b + 1.74, 1.08], stoneHex, dull); parts.ball([.16, .22, .12], [side * .42, b + 1.72, .78], stoneHex, dull); }
  parts.add(turned([[.06, 0], [.05, .12], [.015, .22]], 8), [0, b + 1.86, .7], stoneHex, dull);
  // The mane: rows of curls round the head and down the neck and chest.
  for (let row = 0; row < 4; row++) for (let curl = 0; curl < 11; curl++) {
    const a = (curl / 10 - .5) * 3.6, r = .5 + row * .05;
    parts.ball([.2, .2, .16], [Math.sin(a) * r, b + 1.55 - row * .18, .6 + Math.cos(a) * r * .45 - row * .08], row % 2 ? shade : stoneHex, dull);
  }
  for (let curl = 0; curl < 8; curl++) parts.ball([.18, .16, .16], [Math.cos(curl * .8) * .35, b + .85 - curl * .02, -.15 - curl * .08], curl % 2 ? shade : stoneHex, dull);
  // The tail curls up over the haunch.
  parts.add(lofted(curve([[0, b + .4, -1.0], [.25, b + .7, -1.05], [.3, b + .95, -.8], [.15, b + .95, -.6]]), u => .12 - u * .05, 12, 8), undefined, stoneHex, dull);
}

// The two carved heads terminate the sloping stones flanking the central stair.
function stairGuardian(parts, x, z, rise) {
  const stone = '#ccc8bd', shade = '#96948e';
  const slope = Math.atan2(rise, 1.68), length = Math.hypot(rise, 1.68);
  parts.box([.54, .44, length], [x, rise / 2 + .12, z + .84], stone, { ...dull, soft: .04, turn: [slope, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const h = rise * (4 - i) / 4;
    parts.box([.5, h, .42], [x, h / 2, z + .21 + i * .42], granite[0], dull);
  }
  const at = (u, y, v) => [x + u, y, z + 1.86 + v];
  const carve = (size, u, y, v, color = stone) => parts.ball(size, at(u, y, v), color, dull);
  parts.box([.77, .1, .96], at(0, .045, .04), granite[0], dull);
  carve([.64, .58, .66], 0, .43, 0);
  carve([.47, .29, .37], 0, .4, .24);
  carve([.27, .15, .16], 0, .49, .36, granite[0]);
  carve([.38, .026, .12], 0, .348, .363, shade);
  for (const side of [-1, 1]) {
    carve([.23, .18, .41], .135 * side, .17, .18);
    for (const toe of [-1, 0, 1]) carve([.075, .105, .15], side * .135 + toe * .068, .145, .35);
    carve([.18, .11, .16], .145 * side, .592, .21);
    carve([.09, .078, .08], .148 * side, .54, .28, shade);
    const curl = new THREE.TorusGeometry(.097, .035, 5, 12).rotateY(side * Math.PI / 2);
    parts.add(curl, at(side * .287, .52, -.015), stone, dull);
  }
}

/** 광화문 월대 (restored 2023): a granite terrace 48.7 m by 29.7 m before the gate, its royal path raised in the middle,
 * stone railings round it and steps at the south end. Its front edge lies at z = +half length. */
export function woldae(parts, length = 48.7, width = 29.7, rise = .9) {
  const half = length / 2, wide = width / 2;
  // The platform is laid in dressed blocks, larger along the edge.
  for (let x = -wide + 1.5; x < wide; x += 3) for (const z of [-half + .75, half - .75]) block(parts, [2.95, rise, 1.45], [x, rise / 2, z], granite[Math.abs(Math.round(x * 3)) % 3], Math.round(x * 7 + z));
  for (let z = -half + 2.25; z < half - 1; z += 3) for (const x of [-wide + .75, wide - .75]) block(parts, [1.45, rise, 2.95], [x, rise / 2, z], granite[Math.abs(Math.round(z * 3)) % 3], Math.round(z * 5 + x));
  parts.box([width - 2.9, rise - .04, length - 2.9], [0, (rise - .04) / 2, 0], '#b9b3a6', { soft: .02, ...dull });
  // The royal path (어도): a raised strip 7 m wide down the middle, between two rows of stone.
  parts.box([7, .22, length - .4], [0, rise + .11, 0], paler, { soft: .03, ...dull });
  for (const side of [-1, 1]) parts.box([.35, .3, length - .4], [side * 3.6, rise + .15, 0], '#a7a194', { soft: .03, ...dull });
  // Thin joints break the long uninterrupted slab of the royal path.
  for (let row = 0; row < 40; row++) {
    const depth = (length - .4) / 40, y = rise + .225;
    const back = -half + .2 + row * depth, front = back + depth - .026;
    for (let col = 0; col < 5; col++) {
      const x = -3.5 + col * 1.4;
      const edge = z => [[x, y, z], [x + 1.375, y, z]];
      parts.skin([edge(front), edge(back)], [paler, '#c9c4ba', '#d0cabe'][(row * 7 + col * 5 + row * col) % 3], dull);
    }
  }
  for (const side of [-1, 1]) stairGuardian(parts, side * 4, half, rise);
  // Railing: posts every 2.4 m with a rail of round stone between them, open at the steps.
  const post = (x, z) => { block(parts, [.32, .95, .32], [x, rise + .47, z], paler, Math.round(x * 13 + z)); parts.add(turned([[.16, 0], [.12, .14], [.05, .24]], 10), [x, rise + .95, z], paler, dull); };
  const rail = (a, b) => parts.add(lofted(curve([[a[0], rise + .62, a[1]], [b[0], rise + .62, b[1]]]), () => .07, 2, 8), undefined, paler, dull);
  for (let z = -half + .4; z <= half - .3; z += 2.4) for (const x of [-wide + .3, wide - .3]) { post(x, z); if (z + 2.4 <= half - .3) rail([x, z], [x, z + 2.4]); }
  for (let x = -wide + .3; x <= wide - .3; x += 2.4) if (Math.abs(x) > 9) { post(x, half - .3); if (x + 2.4 <= wide - .3 && Math.abs(x + 2.4) > 9) rail([x, half - .3], [x + 2.4, half - .3]); }
  // Steps at the south end: the middle flight for the royal path, two flights beside it.
  for (let n = 0; n < 16; n++) { const x = ((n * 37) % 23 - 11) * 1.15, z = ((n * 53) % 41 - 20) * 1.05, look = dress(n * 5 + 2); addPerson(parts, [x, rise + (Math.abs(x) < 3.5 ? .22 : 0), z], (n * 2.39) % 6.28, { ...look, pose: n % 6 === 0 ? 'phone' : 'stand' }); }
  for (let step = 0; step < 4; step++) for (const [x, w] of [[0, 7.4], [-6.4, 4.2], [6.4, 4.2]]) block(parts, [w, rise / 4, .42], [x, rise / 4 * (step + .5), half + .42 * (3.5 - step)], granite[(step + 1) % 3], step * 3 + x);
}

/** The floor fountain of 12·23 (in winter its jets are off): wet dark granite with rings of nozzles round the admiral. */
export function fountainFloor(parts, ring) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  parts.add(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), [0, .02, 0], '#555a5b', { rough: .25, metal: .15 });
  const xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  for (let x = Math.min(...xs) + 1.2; x < Math.max(...xs) - .8; x += 1.6) for (let z = Math.min(...zs) + 1.2; z < Math.max(...zs) - .8; z += 1.6) {
    if (Math.hypot(x - cx, z - cz) < 5) continue;
    parts.add(new THREE.CylinderGeometry(.07, .09, .04, 10), [x, .04, z], '#8d9294', { rough: .3, metal: .8 });
  }
}

/** The armillary sphere (혼천의), rain gauge (측우기) and hemispherical sundial (앙부일구) before 세종대왕상, on granite plinths. */
export function instruments(parts) {
  for (const [x, size] of [[-4.5, 1], [0, 1.3], [4.5, 1]]) block(parts, [1.4 * size, .8, 1.4 * size], [x, .4, 0], granite[2], x * 3 + 41);
  for (const [tilt, turn] of [[0, 0], [Math.PI / 2, 0], [.41, .6]]) parts.add(new THREE.TorusGeometry(.72, .04, 6, 40).rotateX(tilt).rotateY(turn), [0, 1.85, 0], bronze, cast);
  parts.bar([0, .8, 0], [0, 1.2, 0], .12, bronze, cast).ball([.1, .1, .1], [0, 1.85, 0], gilt, cast);
  parts.add(turned([[.16, 0], [.18, .62], [.2, .66]], 16), [-4.5, .8, 0], bronze, cast);
  parts.add(new THREE.SphereGeometry(.55, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), [4.5, 1.45, 0], bronze, { ...cast, flip: true });
  for (let leg = 0; leg < 4; leg++) { const a = leg * Math.PI / 2 + .78; parts.bar([4.5 + Math.cos(a) * .4, .8, Math.sin(a) * .4], [4.5 + Math.cos(a) * .48, 1.3, Math.sin(a) * .48], .05, bronze, cast); }
  parts.bar([4.5, 1.45, -.4], [4.5, 1.2, .2], .02, gilt, cast);
}

/** The turtle ship (거북선) model before the admiral: a hull with a spiked plated roof and the dragon head at the bow. */
export function turtleShip(parts) {
  const wood = '#5b3d28', plate = '#3d3f3c';
  block(parts, [2.4, .4, 5.8], [0, .2, 0], granite[0], 51);
  parts.add(lofted(curve([[0, .95, -2.3], [0, .9, 0], [0, 1.05, 2.3]]), u => [.95 - Math.abs(u - .5) * .9, .5], 16, 14), undefined, wood, { rough: .8 });
  parts.add(lofted(curve([[0, 1.35, -2.0], [0, 1.45, 0], [0, 1.4, 1.9]]), u => [.85 - Math.abs(u - .5) * .7, .35], 16, 14), undefined, plate, { rough: .6, metal: .4 });
  for (let z = -1.6; z < 1.7; z += .35) for (const x of [-.45, 0, .45]) parts.add(new THREE.ConeGeometry(.04, .14, 5), [x, 1.8 - Math.abs(x) * .4, z], '#2a2a28', cast);
  parts.ball([.36, .42, .5], [0, 1.4, 2.55], '#6a4b33', { rough: .7 });
  for (let oar = 0; oar < 8; oar++) for (const side of [-1, 1]) parts.bar([side * .8, .95, -1.6 + oar * .45], [side * 1.25, .5, -1.6 + oar * .45], .025, wood, { sides: 5, rough: .8 });
}

/** 경복궁's wall either side of 광화문 over the recorded wall line: white lime plaster from a low stone sill up, a white mortar line,
 *  and a heavy tiled coping in sections about 9.6 m long whose ridge ends stand up (Huntsmanleader CC0, JONGNO-LANDMARKS-CANON
 *  광화문 부위표). Plaster 6.4, coping eaves 6.6, ridge 8.0 m: 표현값 measured on the photograph. Each path point is [x, ground, z]. */
export function palaceWall(parts, paths) {
  const tiles = { '#2a2d30': [], '#383b3f': [] }, section = 9.6;
  for (const path of paths) {
    let run = 0;
    for (let i = 1; i < path.length; i++) {
      const [ax, ay, az] = path[i - 1], [bx, by, bz] = path[i], length = Math.hypot(bx - ax, bz - az);
      if (length < .3) continue;
      const turn = [0, -Math.atan2(bz - az, bx - ax), 0], x = (ax + bx) / 2, z = (az + bz) / 2, y = Math.min(ay, by), ux = (bx - ax) / length, uz = (bz - az) / length, nx = -uz, nz = ux;
      parts.box([length + .04, .45, 1.9], [x, y + .02, z], '#cfc9bb', { turn, soft: .03, rough: .9 });
      parts.box([length + .02, 6.25, 1.8], [x, y + 3.3, z], '#ebe7dd', { turn, soft: .02, rough: .96 });
      parts.box([length + .06, .12, 1.96], [x, y + 6.44, z], '#f4f1ea', { turn, soft: .01, rough: .95 });
      parts.box([length + .1, .34, 2.75], [x, y + 6.62, z], '#26282b', { turn, soft: .03, rough: .85 });
      // The two slopes of tiles: rows of convex (dark) and concave (paler) tiles from the eaves to the ridge.
      const at = (along, out, up) => [ax + ux * along + nx * out, y + up, az + uz * along + nz * out];
      for (let along = -.05, row = 0; along < length + .05; along += .19, row++) {
        const end = Math.min(length + .05, along + .19), own = tiles[row % 2 ? '#383b3f' : '#2a2d30'];
        for (const side of [1, -1]) {
          const [p, q, r, t] = [at(along, side * 1.36, 6.78), at(end, side * 1.36, 6.78), at(end, side * .16, 7.45), at(along, side * .16, 7.45)];
          own.push(...(side > 0 ? [p, q, r, p, r, t] : [p, r, q, p, t, r]).flat());
        }
      }
      parts.box([length + .04, .2, .66], [x, y + 7.5, z], '#d9d4c9', { turn, soft: .02, rough: .9 });
      parts.box([length + .06, .42, .44], [x, y + 7.78, z], '#2c2f32', { turn, soft: .08, rough: .85 });
      // Where one section of coping ends the ridge ends stand up a little.
      for (let mark = Math.ceil(run / section) * section; mark < run + length; mark += section) {
        const [px, py, pz] = at(mark - run, 0, 8.04);
        parts.box([.7, .4, .5], [px, py, pz], '#2a2d30', { turn, soft: .07, rough: .85 });
      }
      run += length;
    }
  }
  for (const [hex, positions] of Object.entries(tiles)) if (positions.length) parts.flat(positions, hex, { rough: .82 });
}

/** People about a square, planters with benches along its long sides and dark granite bands across its paving, inside a ring
 * (x, z around the square's middle; `keep` are [x, z, radius] spots left clear for the statues and fountains). The counts and
 * spacing are 표현값 for a busy afternoon, after the reference of dense, lived-in squares (user rule 2026-12-13). */
export function squareLife(parts, ring, keep = [], { people = 60, seed = 7, bands = 9 } = {}) {
  const rand = (() => { let s = seed * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; })();
  const inside = (x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
  const free = (x, z, margin = 0) => inside(x, z) && keep.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r + margin);
  const xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const long = z1 - z0 > x1 - x0;
  // Bands of dark granite across the paving.
  for (let t = (long ? z0 : x0) + bands; t < (long ? z1 : x1); t += bands) {
    let run = null;
    for (let u = long ? x0 : z0; u <= (long ? x1 : z1) + .5; u += .5) {
      const [x, z] = long ? [u, t] : [t, u], on = inside(x, z);
      if (on && run === null) run = u;
      if ((!on || u > (long ? x1 : z1)) && run !== null) {
        const a = run, b = u - .5, mid = (a + b) / 2;
        if (b - a > 1) parts.box(long ? [b - a, .03, .6] : [.6, .03, b - a], long ? [mid, .02, t] : [t, .02, mid], '#8f8b84', { rough: .7, soft: .005 });
        run = null;
      }
    }
  }
  // Planters with low shrubs and a bench before each, in rows 6 m inside each long edge.
  for (let t = (long ? z0 : x0) + 12; t < (long ? z1 : x1) - 8; t += 24) for (const side of [-1, 1]) {
    for (let u = side < 0 ? (long ? x0 : z0) : (long ? x1 : z1); side < 0 ? u < (long ? x1 : z1) : u > (long ? x0 : z0); u -= side * .5) {
      const [x, z] = long ? [u, t] : [t, u];
      if (!inside(x, z)) continue;
      const [px, pz] = long ? [x - side * 6, z] : [x, z - side * 6];
      if (free(px, pz, 4)) {
        parts.add(chiseled(long ? 2.2 : 6, .6, long ? 6 : 2.2, Math.round(t)), [px, .3, pz], '#b7b1a5', dull);
        for (let k = 0; k < 7; k++) parts.ball([.9, .65, .9], [px + (long ? (k % 2 - .5) * .9 : (k - 3) * .8), .85, pz + (long ? (k - 3) * .8 : (k % 2 - .5) * .9)], k % 3 ? '#3f6b3a' : '#56804a', { rough: .9 });
        const [bx, bz] = long ? [px + side * 1.9, pz] : [px, pz + side * 1.9];
        parts.box(long ? [.55, .08, 2.4] : [2.4, .08, .55], [bx, .45, bz], '#7a5a3e', { rough: .7, soft: .02 });
        for (const end of [-1, 1]) parts.box([.08, .42, .08], long ? [bx, .21, bz + end * 1.05] : [bx + end * 1.05, .21, bz], '#3b3e40', metal);
      }
      break;
    }
  }
  // People walking in loose groups, standing at the statues, looking at phones.
  let placed = 0;
  for (let tries = 0; placed < people && tries < people * 40; tries++) {
    const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0);
    if (!free(x, z, 1.5)) continue;
    const group = 1 + Math.floor(rand() * 3), heading = rand() * Math.PI * 2;
    for (let g = 0; g < group && placed < people; g++, placed++) {
      const gx = x + Math.cos(heading + 1.57) * g * .7, gz = z + Math.sin(heading + 1.57) * g * .7, look = dress(placed * 7 + seed);
      addPerson(parts, [gx, 0, gz], heading + (rand() - .5) * .4, { ...look, pose: rand() < .18 ? 'phone' : 'stand', bag: rand() < .3 ? ['#4a6b52', '#8a4a34', '#3b4f6e', '#2b2b2b'][placed % 4] : undefined, skirt: rand() < .15 ? look.coat : undefined });
    }
  }
}
