import * as THREE from 'three';

const skin = '#c99a7b', joint = new THREE.SphereGeometry(.5, 7, 5), place = new THREE.Matrix4();

/** A standing, waiting or sitting person, 1.7 m tall. `at` is the place of the feet, or of the hips on a seat. */
export function addPerson(parts, at, turn, { coat, legs = '#2b3038', hair = '#1d1815', pose = 'stand', bag, skirt }) {
  const c = Math.cos(turn), s = Math.sin(turn), sitting = pose === 'sit', hip = sitting ? .47 : .90, drop = hip - .90;
  const put = ([x, y, z]) => [at[0] + x * c + z * s, at[1] + y, at[2] + z * c - x * s];
  const bar = (from, to, radius, hex, end) => {
    parts.bar(put(from), put(to), radius, hex, { sides: 8, end, rough: .85 });
    parts.add(joint, place.makeScale(end * 2.02, end * 2.02, end * 2.02).setPosition(...put(to)), hex, { rough: .85 });
  };
  const ball = (size, middle, hex, finish) => parts.add(new THREE.SphereGeometry(.5, 12, 9).scale(...size), place.makeRotationY(turn).setPosition(...put(middle)), hex, { rough: .85, ...finish });
  for (const side of [-1, 1]) {
    const knee = sitting ? [side * .11, hip, .42] : [side * .10, .48, side * .03 + .02], foot = sitting ? [side * .12, .07, .46] : [side * .11, .08, side * .05 - .02];
    bar([side * .09, hip, 0], knee, .088, skirt ?? legs, .066);
    bar(knee, foot, .064, skirt ? skin : legs, .042);
    parts.add(new THREE.SphereGeometry(.5, 9, 6).scale(.105, .10, .27), place.makeRotationY(turn).setPosition(...put([foot[0], .05, foot[2] + .05])), '#d9d6cd', { rough: .6 });
    const shoulder = [side * .185, 1.40 + drop, 0];
    const elbow = pose === 'phone' ? [side * .235, 1.13, .05] : sitting ? [side * .23, 1.14 + drop, .05] : [side * .245, 1.12, -.02];
    const hand = pose === 'phone' ? [side * .07, 1.20, .30] : sitting ? [side * .12, .98 + drop, .28] : [side * .25, .86, .06];
    ball([.145, .14, .15], [side * .172, 1.392 + drop, 0], coat);
    bar(shoulder, elbow, .062, coat, .050);
    bar(elbow, hand, .049, coat, .036);
    ball([.075, .09, .09], hand, skin);
  }
  // Chest, waist and the hem of the coat are rings of one body.
  const body = new THREE.LatheGeometry([[0, .86], [.165, .86], [.172, .98], [.150, 1.10], [.176, 1.26], [.184, 1.36], [.150, 1.43], [.085, 1.472], [.052, 1.48], [0, 1.48]].map(([r, y]) => new THREE.Vector2(r, y)), 14).scale(1.08, 1, .68);
  parts.add(body, place.makeRotationY(turn).setPosition(...put([0, drop, 0])), coat, { rough: .88 });
  bar([0, 1.46 + drop, 0], [0, 1.54 + drop, .01], .052, skin, .05);
  ball([.168, .235, .195], [0, 1.625 + drop, .018], skin, { rough: .7 });
  ball([.188, .20, .205], [0, 1.668 + drop, -.012], hair);
  if (skirt) ball([.21, .30, .16], [0, 1.60 + drop, -.045], hair);
  if (pose === 'phone') parts.box([.075, .15, .012], put([0, 1.24, .34]), '#121416', { turn: [-.7, turn, 0], rough: .2, soft: .004 });
  if (bag) {
    parts.box([.27, .38, .14], put([0, 1.19 + drop, -.19]), bag, { turn: [0, turn, 0], soft: .04, rough: .8 });
    for (const side of [-1, 1]) parts.box([.035, .34, .20], put([side * .10, 1.26 + drop, 0]), bag, { turn: [0, turn, 0], soft: .01, rough: .8 });
  }
}
