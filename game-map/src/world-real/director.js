import { regionLight } from '../lighting.js';

const strides = [3, 6, 10, 15, 21, 28, 37, 48, 62, 80, 105, 140, 190, 260];
const across = [-.56, -.36, -.17, 0, .17, .36, .56], down = [-.30, -.14, .02];

/** How far a look goes before it meets a roof or a crown, and whether it met the ground instead. */
function look({ topAt, leafAt, ground }, [x, y, z], [dx, dy, dz]) {
  for (const reach of strides) {
    const px = x + dx * reach, py = y + dy * reach, pz = z + dz * reach;
    if (py < ground(px, pz)) return { reach, ground: true };
    if (py < Math.max(topAt(px, pz), leafAt(px, pz))) return { reach };
  }
  return { reach: strides.at(-1) * 1.4, sky: true };
}

function clear({ topAt, leafAt }, from, to) {
  let leaves = 0;
  for (let part = .06; part < .97; part += .045) {
    const [x, y, z] = from.map((value, axis) => value + (to[axis] - value) * part);
    if (y < topAt(x, z)) return 0;
    if (y < leafAt(x, z)) leaves++;
  }
  return Math.max(0, 1 - leaves * .4);
}

/** Picks where to stand to show a place: in plain sight, with room in front, depth behind and as low as the surroundings allow. */
export function frameShot(stage, [x, y, z], { facing = [], narrow = false } = {}) {
  const posts = stage.posts.filter(([px, pz]) => Math.hypot(px - x, pz - z) < 75);
  let best, most = -Infinity;
  for (let step = 0; step < 28; step++) {
    const turn = step / 28 * Math.PI * 2, sin = Math.sin(turn), cos = Math.cos(turn);
    const front = Math.max(0, ...facing.map(angle => Math.cos(angle - turn)));
    for (const [away, high] of [[33, 5.5], [43, 8], [52, 14], [58, 26], [60, 44]]) {
      const eye = [x + sin * away, 0, z + cos * away];
      eye[1] = Math.max(y + high, stage.ground(eye[0], eye[2]) + 4);
      if (eye[1] < Math.max(stage.topAt(eye[0], eye[2]), stage.leafAt(eye[0], eye[2])) + 1.5) continue;
      // A roof or crown right below would fill the foreground.
      let roofs = 0;
      for (const [dx, dz] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7], [5, 5], [-5, 5], [5, -5], [-5, -5]]) {
        const px = eye[0] + dx - sin * 7, pz = eye[2] + dz - cos * 7;
        if (Math.max(stage.topAt(px, pz), stage.leafAt(px, pz)) > eye[1] - 12) roofs++;
      }
      // Nor should a post stand right before the lens or in front of the place.
      for (const [px, pz] of posts) {
        const ahead = (eye[0] - px) * sin + (eye[2] - pz) * cos, aside = Math.abs((eye[0] - px) * cos - (eye[2] - pz) * sin);
        if (ahead > 0 && ahead < 12 && aside < ahead * .8) roofs += 1.6 - ahead / 12;
        else if (ahead > 0 && ahead < away - 4 && aside < 1) roofs += 2;
      }
      const seen = clear(stage, eye, [x, y + 1, z]);
      let score = 5 * seen + clear(stage, eye, [x, y + 6, z]) + front * 2.4 - high * .075 - roofs * .42;
      for (const side of [-9, 9]) score += .5 * clear(stage, eye, [x + cos * side, y + 2, z - sin * side]);
      if (score < most - 5) continue;
      const tilt = Math.atan2(y + 2 - eye[1], away);
      let crowded = 0, deep = 0, street = 0;
      for (const u of across) for (const v of down) {
        const yaw = turn + Math.PI - u * (narrow ? .5 : 1), pitch = tilt + v + .08, flat = Math.cos(pitch);
        const { reach, ground, sky } = look(stage, eye, [Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat]);
        if (ground) street++;
        else if (!sky) crowded += Math.max(0, 1 - reach / (away * .75));
        if (reach > away * 2) deep++;
      }
      score += 3.6 * Math.min(1, deep / 8) + 1.4 * Math.min(1, street / 8) - .62 * crowded;
      if (score > most) [best, most] = [eye, score];
    }
  }
  return best;
}

/** Moves the sun around the upper left of the shot until it reaches the place, higher up if it must, and opens the lens for a place left in the shade. */
export function lightShot(stage, time, eye, target) {
  const along = [target[0] - eye[0], target[2] - eye[2]];
  let best, most = -Infinity;
  for (const raise of [0, 10, 20]) for (let shift = -24; shift <= 30; shift += 6) {
    const profile = regionLight(time, { along, shift, raise }), [dx, dy, dz] = profile.sun.position;
    let lit = 0;
    for (const [part, high] of [[1, .5], [1, 5], [.86, .5], [.7, .5], [.5, .5], [1.2, .5]]) {
      const x = eye[0] + along[0] * part, z = eye[2] + along[1] * part, y = stage.ground(x, z) + high;
      if (strides.every(reach => y + dy * reach > stage.topAt(x + dx * reach, z + dz * reach))) lit += part === 1 ? .25 : .125;
    }
    const score = lit - Math.abs(shift) * .006 - raise * .016;
    if (score > most) [best, most] = [{ ...profile, exposure: profile.exposure * (1.3 - .3 * lit) }, score];
  }
  return best;
}
