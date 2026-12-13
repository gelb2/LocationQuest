// 정본: [삼성 랜드마크 부위 표](../../../design/landmarks/SAMSEONG-LANDMARKS-CANON.md)
// The squares of the samseong region drawn to the floor of the reference diorama: patterned paving, planters with trees,
// benches, granite steps and people. 코엑스 동쪽 광장(말춤 조형물), 삼성역 밀레니엄 광장, 봉은사 대웅전 마당.
// Every size here is an expression value; where each square lies comes from OpenStreetMap (see the part table).
import * as THREE from 'three';
import { addPerson } from './people.js';
import { bench } from './pocket-parks.js';
import { addPlanter, dress } from './scenery.js';

const stone = { rough: .86 };
const card = new THREE.PlaneGeometry(.55, .42);

/** A ring of the floor between two radii, `segments` around, as flat triangles a little above the ground. */
function ring(parts, ground, inner, outer, hex, segments = 48, from = 0, to = Math.PI * 2) {
  const at = (r, a) => [Math.cos(a) * r, ground(Math.cos(a) * r, Math.sin(a) * r) + .03, Math.sin(a) * r];
  const tris = [];
  for (let i = 0; i < segments; i++) {
    const a = from + (to - from) * i / segments, b = from + (to - from) * (i + 1) / segments;
    const [p, q, r, s] = [at(inner, a), at(outer, a), at(outer, b), at(inner, b)];
    tris.push(...p, ...r, ...q, ...p, ...s, ...r);
  }
  parts.flat(tris, hex, stone);
}

/** Paving: concentric bands and an eight-pointed star of darker granite (the compass floor of the reference). */
export function compassFloor(parts, ground, radius) {
  ring(parts, ground, 0, radius, '#c9c3b6', 64);
  for (const [r, w, hex] of [[radius * .32, .5, '#8e877b'], [radius * .62, .45, '#9c9488'], [radius - .6, .6, '#857e73']]) ring(parts, ground, r - w / 2, r + w / 2, hex, 64);
  const tris = [];
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, long = k % 2 ? radius * .3 : radius * .55, half = Math.PI / 16;
    const tip = [Math.cos(a) * long, 0, Math.sin(a) * long], l = [Math.cos(a - half) * radius * .1, 0, Math.sin(a - half) * radius * .1], r = [Math.cos(a + half) * radius * .1, 0, Math.sin(a + half) * radius * .1];
    for (const p of [l, tip, r]) p[1] = ground(p[0], p[2]) + .05;
    tris.push(...l, ...r, ...tip);
  }
  parts.flat(tris, '#6f685e', stone);
}

/** A small ornamental tree in a granite planter: a tapering trunk, three limbs and a crown of leaf cards. */
export function plazaTree(parts, [x, y, z], height, seed, crown = ['#5d7f3a', '#6b8c40', '#4f7134', '#7d9a4a']) {
  parts.box([2.2, .55, 2.2], [x, y + .27, z], '#b3ada1', { soft: .06, ...stone });
  parts.box([1.9, .04, 1.9], [x, y + .56, z], '#3c2f24', { rough: 1 });
  const trunk = height * .45;
  parts.bar([x, y + .5, z], [x, y + trunk, z], .14, '#5a4a3b', { sides: 8, end: .09, rough: .9 });
  const top = new THREE.Vector3(x, y + trunk, z), place = new THREE.Object3D(), out = new THREE.Vector3();
  for (let limb = 0; limb < 3; limb++) {
    const a = seed + limb * 2.1, end = [x + Math.cos(a) * height * .18, y + trunk + height * .22, z + Math.sin(a) * height * .18];
    parts.bar(top.toArray(), end, .07, '#5a4a3b', { sides: 6, end: .04, rough: .9 });
  }
  const centre = [x, y + trunk + height * .3, z], radius = height * .32;
  for (let i = 0; i < 140; i++) {
    const around = i * 2.39996 + seed, rise = 1 - 2 * ((i * 37 % 140) / 140);
    const flatR = Math.sqrt(1 - rise * rise);
    out.set(Math.cos(around) * flatR, rise * .8, Math.sin(around) * flatR);
    place.position.set(centre[0] + out.x * radius, centre[1] + out.y * radius, centre[2] + out.z * radius);
    place.lookAt(place.position.x + out.x + Math.sin(i) * .5, place.position.y + out.y, place.position.z + out.z + Math.cos(i * 3) * .5);
    place.updateMatrix();
    parts.add(card, place.matrix, crown[i % crown.length], { rough: .8 });
    // The crown catches light as one round mass.
    for (let corner = 1; corner <= 4; corner++) parts.normal.splice(-3 * corner, 3, ...out.toArray());
  }
}

/** People about a square: standing, talking in twos, looking at a phone. `count` of them inside `radius`. */
export function plazaPeople(parts, ground, radius, count, seed, keepOut = 0, [cx, cz] = [0, 0]) {
  for (let i = 0; i < count; i++) {
    const a = seed + i * 2.399, r = keepOut + (radius - keepOut) * Math.sqrt(((i * 53 + seed * 7) % 97) / 97);
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    addPerson(parts, [x, ground(x, z), z], a * 1.7, { ...dress(i + Math.round(seed)), pose: i % 4 === 1 ? 'phone' : 'stand' });
    if (i % 5 === 2) addPerson(parts, [x + .7, ground(x + .7, z), z + .3], a * 1.7 + Math.PI * .8, dress(i + 3));
  }
}

/** 코엑스 동쪽 광장 around the 말춤 sculpture: compass floor, a ring of planter trees, benches and people. */
export function coexEastSquare(parts, ground) {
  compassFloor(parts, ground, 22);
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + k * Math.PI / 4, [x, z] = [Math.cos(a) * 17, Math.sin(a) * 17];
    plazaTree(parts, [x, ground(x, z), z], 6.5, k);
    const [bx, bz] = [Math.cos(a + .22) * 15, Math.sin(a + .22) * 15];
    bench(parts, [bx, ground(bx, bz), bz], a + Math.PI / 2, 1.8);
  }
  for (const a of [0, Math.PI]) addPlanter(parts, [Math.cos(a) * 11, ground(Math.cos(a) * 11, 0), Math.sin(a) * 11], 4.6, 1);
  plazaPeople(parts, ground, 20, 16, 1.3, 6);
}

/** 봉은사 대웅전 앞마당: granite paving, a stone lantern, lantern rows on lines over the court, benches and visitors. */
export function templeCourt(parts, ground, [long, wide]) {
  const tones = ['#c3bcae', '#bab3a5', '#cbc5b9', '#b1aa9d'], byTone = tones.map(() => []);
  for (let i = -long; i < long; i += 1.2) for (let j = -wide; j < wide; j += .9) {
    const p = [[i, j], [i + 1.15, j], [i + 1.15, j + .85], [i, j + .85]].map(([x, z]) => [x, ground(x, z) + .03, z]);
    byTone[(Math.round(i / 1.2) * 3 + Math.round(j / .9) * 5 + 400) % 4].push(...p[0], ...p[2], ...p[1], ...p[0], ...p[3], ...p[2]);
  }
  byTone.forEach((tris, t) => tris.length && parts.flat(tris, tones[t], stone));
  // A granite lantern on an octagonal post in front of the hall (photograph 13).
  const y = ground(0, 0);
  parts.box([1.4, .3, 1.4], [0, y + .15, 0], '#a9a397', { soft: .05, ...stone });
  parts.add(new THREE.CylinderGeometry(.28, .34, 1.6, 8), [0, y + 1.1, 0], '#b7b1a5', stone);
  parts.add(new THREE.CylinderGeometry(.62, .5, .3, 8), [0, y + 2.05, 0], '#a49e92', stone);
  parts.add(new THREE.CylinderGeometry(.42, .42, .8, 8), [0, y + 2.6, 0], '#b7b1a5', stone);
  parts.add(new THREE.ConeGeometry(.85, .6, 8), [0, y + 3.3, 0], '#a49e92', stone);
  // Rows of lotus lanterns on wires across the court.
  const colours = ['#e7569a', '#f08bbd', '#3f6fd6', '#f3d35b', '#ef6b4a'];
  for (let row = -wide + 2; row <= wide - 2; row += 2.2) {
    const h = ground(0, row) + 4.2;
    parts.bar([-long, h + .3, row], [long, h + .3, row], .015, '#3a3a3a', { sides: 4 });
    for (let x = -long + .6, n = 0; x < long; x += .75, n++) {
      parts.add(new THREE.SphereGeometry(.24, 8, 6).scale(1, .9, 1), [x, h, row], colours[(n + Math.round(row)) % colours.length], { rough: .6, glow: -1.1 });
    }
  }
  for (const side of [-1, 1]) for (const along of [-.6, .6]) bench(parts, [long * along, ground(long * along, side * (wide - 1)), side * (wide - 1)], side > 0 ? Math.PI : 0, 2);
  plazaPeople(parts, ground, Math.min(long, wide) - 1, 12, 4.1, 3);
}

/** A pair of granite haetae on tall pedestals flanking the way to the street (photograph 08 shows them in the foreground). */
export function haetaePair(parts, [x0, y0, z0], spacing, plain) {
  for (const side of [-1, 1]) {
    const x = x0 + side * spacing / 2, y = y0, z = z0;
    parts.box([1.3, 1.6, 1.3], [x, y + .8, z], '#a8a294', { soft: .06, ...stone });
    parts.box([1.5, .2, 1.5], [x, y + 1.7, z], '#b3ad9f', { soft: .04, ...stone });
    if (plain) { parts.box([.9, 1.4, 1.2], [x, y + 2.5, z], '#bdb7ab', { soft: .25, ...stone }); continue; }
    // Seated beast: haunches, chest, mane and head, a curled tail.
    const h = y + 1.8;
    parts.ball([.95, .7, 1.1], [x, h + .35, z - .15], '#bdb7ab', stone);
    parts.ball([.8, 1.05, .75], [x, h + .85, z + .2], '#c2bcb0', stone);
    parts.ball([.95, .8, .8], [x, h + 1.55, z + .3], '#b8b2a6', stone);
    parts.ball([.6, .45, .55], [x, h + 1.45, z + .7], '#c7c1b5', stone);
    parts.add(new THREE.ConeGeometry(.12, .4, 6), [x, h + 2.05, z + .25], '#b8b2a6', stone);
    for (const leg of [-.22, .22]) parts.bar([x + leg, h, z + .45], [x + leg, h + .75, z + .35], .11, '#bdb7ab', { sides: 8, ...stone });
    parts.bar([x, h + .5, z - .65], [x, h + 1.3, z - .85], .1, '#b3ad9f', { sides: 6, end: .05, ...stone });
  }
}
