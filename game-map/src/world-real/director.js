import { regionLight, sunLight } from '../lighting.js';
import { subjectName } from '../mapped/subject-name.js';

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

function clear({ topAt, leafAt }, from, to, leafFloor = 0) {
  let leaves = 0;
  for (let part = .06; part < .97; part += .045) {
    const [x, y, z] = from.map((value, axis) => value + (to[axis] - value) * part);
    if (y < topAt(x, z)) return 0;
    if (y < leafAt(x, z)) leaves++;
  }
  return Math.max(leafFloor, 1 - leaves * .4);
}

/** Picks where to stand to show a place: in plain sight, with room in front, depth behind and as low as the surroundings allow. */
export function frameShot(stage, [x, y, z], { narrow = false } = {}) {
  const posts = stage.posts.filter(([px, pz]) => Math.hypot(px - x, pz - z) < 75);
  let best, most = -Infinity;
  for (let step = 0; step < 28; step++) {
    const turn = step / 28 * Math.PI * 2, sin = Math.sin(turn), cos = Math.cos(turn);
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
      let score = 5 * seen + clear(stage, eye, [x, y + 6, z]) - high * .075 - roofs * .42;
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

/** Whether the way from an eye to its target meets a wall, seen from above. */
function crosses([ex, , ez], [tx, , tz], [ax, az], [bx, bz]) {
  const side = (px, pz, qx, qz, x, z) => Math.sign((qx - px) * (z - pz) - (qz - pz) * (x - px));
  return side(ex, ez, tx, tz, ax, az) !== side(ex, ez, tx, tz, bx, bz) && side(ax, az, bx, bz, ex, ez) !== side(ax, az, bx, bz, tx, tz);
}

// Lookup uses the mission's recorded position even if its wall or kerb lies elsewhere.
// The title distinguishes different missions with the same coordinates.
export function arrivalSubjects(subjects, [x, z], records, focus) {
  const title = subjectName(focus?.title);
  const namedMission = title && title !== '미션 장소';
  const own = records.find(item => subjectName(item.name) === title && (!focus?.kind || !item.kind || item.kind === focus.kind))
    ?? (!namedMission && (records.find(item => item.kind === focus?.kind) ?? records[0]));
  let best, least = Infinity;
  for (const item of subjects) {
    const [px, pz] = item.origin ?? item.point, distance = Math.hypot(px - x, pz - z);
    if (distance >= item.reach) continue;
    const record = own && item.name === own.name && item.number === own.number;
    if (namedMission && subjectName(item.name) !== title) continue;
    const sameKind = item.kind && item.kind === focus?.kind;
    if (focus?.kind === '버스정류장' && (!sameKind || own?.number && item.number !== own.number)) continue;
    const rank = distance - (record ? 100 : 0) - (sameKind ? 50 : 0);
    if (rank < least) { best = item; least = rank; }
  }
  // A gate may have two views of the very same point.
  return best ? subjects.filter(item => item.point === best.point && item.name === best.name) : [];
}

function crossesStop([ex, , ez], [tx, , tz], { point: [x, z], toRoad: [dx, dz], roofed }) {
  for (let t = 0; t < 1; t += .04) {
    const u = ex + (tx - ex) * t - x, v = ez + (tz - ez) * t - z;
    const a = u * dz - v * dx, b = u * dx + v * dz;
    if (roofed && Math.abs(a) < 2.45 && b > -2.45 && b < -.2) return true;
    if (Math.abs(a + (roofed ? 3.05 : 0)) < .4 && Math.abs(b + .88) < .7) return true;
  }
  return false;
}

/** Stands before a subject as a person would, with the street running on behind it. Its places are given along its front, out of it and up.
 * `least`, `ideal` and `wide` are the angles off its axis, `small` ones stand among walls, `sun` is how much further round to the side the sun stands than in a wide view. */
export function nearShot(stage, subject, { narrow = false, time = 'day' } = {}) {
  const { point: [x, z], toRoad: [dx, dz], sun, ideal, wide } = subject, floor = subject.floor ?? stage.ground(x, z), surface = stage.surface ?? stage.ground, found = [];
  const spot = ([along, out, up]) => [x + dz * along + dx * out, floor + up, z - dx * along + dz * out], target = spot(subject.target), shown = subject.shown.map(spot);
  const posts = stage.posts.filter(([px, pz]) => { const away = Math.hypot(px - x, pz - z); return away < 40 && away > 1.5; });
  // Whether no bank hides a place. Water lies lower than the ground recorded there.
  const inSight = (eye, part) => [.12, .25, .4, .55, .7, .82, .92].every(way => {
    const [px, py, pz] = eye.map((value, axis) => value + (part[axis] - value) * way);
    return surface(px, pz) < py || stage.wet?.(px, pz);
  });
  for (const side of [-1, 1]) {
    if (subject.openSide && side !== subject.openSide) continue;
    let best, most = -Infinity;
    for (let off = subject.least ?? Math.max(0, ideal - 24); off <= wide; off += 4) for (const away of subject.away) for (const up of subject.up) {
      const reach = away * (narrow ? subject.narrow ?? 1.28 : 1), turn = off * Math.PI / 180, out = Math.cos(turn) * reach, along = side * Math.sin(turn) * reach;
      const eye = [target[0] + dz * along + dx * out, 0, target[2] - dx * along + dz * out];
      eye[1] = (subject.low ? surface(eye[0], eye[2]) : Math.max(floor, stage.ground(eye[0], eye[2]))) + up;
      // Nobody stands in the water or on the steep side of a bank.
      if (subject.low && (stage.wet?.(eye[0], eye[2]) || eye[1] < floor + (subject.level ?? -Infinity) || Math.abs(surface(eye[0] + 1.5, eye[2]) - surface(eye[0] - 1.5, eye[2])) + Math.abs(surface(eye[0], eye[2] + 1.5) - surface(eye[0], eye[2] - 1.5)) > 1.5)) continue;
      if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([px, pz]) => stage.topAt(eye[0] + px, eye[2] + pz) > floor)) continue;
      // Nor may a bank rise before it.
      if ([.2, .4, .6, .75].some(part => (subject.low ? surface : stage.ground)(eye[0] + (target[0] - eye[0]) * part, eye[2] + (target[2] - eye[2]) * part) > eye[1] + (target[1] - eye[1]) * part - .8)) continue;
      // The eye of a brook's bridge looks up the brook.
      let score = subject.line === undefined ? 0 : Math.abs(subject.target[0] + along - subject.line) * -.16;
      for (const part of shown) {
        if (subject.low && !inSight(eye, part)) continue;
        // Near trees are cleared on arrival. Prefer open sky, but a wall is permanent.
        const visible = clear(stage, eye, part, subject.sign ? .1 : 0);
        score += 6.6 / shown.length * visible;
        if ((subject.frontage || subject.sign) && (!visible || !inSight(eye, part))) score -= 25;
      }
      // A wall right beside the view would fill half of it.
      if (subject.small) for (const part of [.35, .6, .85]) for (const aside of [-1.6, 1.6]) {
        const [ax, az] = [(target[0] - eye[0]) / reach, (target[2] - eye[2]) / reach];
        if (stage.topAt(eye[0] + ax * reach * part - az * aside, eye[2] + az * reach * part + ax * aside) > floor + 1) score -= 1.8;
      }
      // Nor should a wall close to the lens cut off a side of the picture.
      for (const part of [.12, .25, .4]) for (const aside of [-.52, .52]) {
        const [dx, dz] = [(target[0] - eye[0]) * part, (target[2] - eye[2]) * part];
        if (stage.topAt(eye[0] + dx - dz * aside, eye[2] + dz + dx * aside) > eye[1]) score -= .55;
      }
      for (const [px, pz] of posts) for (const part of shown) {
        const [ax, az] = [part[0] - eye[0], part[2] - eye[2]], length = Math.hypot(ax, az), ahead = ((px - eye[0]) * ax + (pz - eye[2]) * az) / length;
        if (ahead > -.3 && ahead < length - .4 && Math.abs((px - eye[0]) * az - (pz - eye[2]) * ax) / length < (subject.low ? .9 : .55)) score -= 4 / shown.length;
      }
      // Nor should a wall run across the picture.
      for (const path of stage.walls ?? []) if (path.some((b, index) => index && crosses(eye, target, path[index - 1], b))) score -= 3;
      score -= Math.abs(off - ideal) * .03 + Math.abs(up / subject.up[1] - 1) * .7 + (away / subject.away[0] - 1) * .9;
      if (subject.frontage) score -= off * .08;
      if (subject.frontage && subject.recess) {
        for (const part of [0, .15, .35]) for (const side of [-1, 1]) {
          const px = eye[0] + (target[0] - eye[0]) * part + side * dz * 2;
          const pz = eye[2] + (target[2] - eye[2]) * part - side * dx * 2;
          if (stage.topAt(px, pz) > eye[1]) score -= 8;
        }
      }
      if (subject.sign) {
        if (subject.obstacles?.some(other => crossesStop(eye, target, other))) score -= 200;
        score -= Math.abs(off - ideal) * .22 + (away - subject.away[0]) * 2;
        // Leave space for shop awnings and blade signs beyond the building footprint.
        for (const t of [0, .2, .4, .6, .8, 1]) for (const side of [-1, 1]) {
          const px = eye[0] + (target[0] - eye[0]) * t + side * dx * 1.6;
          const pz = eye[2] + (target[2] - eye[2]) * t + side * dz * 1.6;
          if (stage.topAt(px, pz) > eye[1]) score -= 3;
        }
      }
      if (score < most - 2.4) continue;
      const yaw = Math.atan2(target[0] - eye[0], target[2] - eye[2]);
      for (const u of [-.42, -.2, 0, .2, .42]) {
        const view = look(stage, eye, [Math.sin(yaw + u * (narrow ? .5 : 1)), .03, Math.cos(yaw + u * (narrow ? .5 : 1))]);
        score += view.sky ? .22 : Math.min(1, view.reach / 120) * .55;
        // Walls close by crowd a small subject. A building shows itself.
        if (subject.small && !view.sky && !view.ground) score -= Math.max(0, 1 - view.reach / reach / 1.4) * 2.2;
      }
      if (score > most) [best, most] = [eye, score];
    }
    if (!best) continue;
    // The sun should reach the subject and fall on its front.
    const { lit, sun: { position: [sx, , sz] } } = lightShot(stage, time, best, target, sun);
    found.push({ eye: best, target, sun, score: most + (subject.better ?? 0) + (lit * 1.6 + (sx * dx + sz * dz) * 1.2) * (subject.low ? .15 : 1) });
  }
  return found.sort((a, b) => b.score - a.score)[0];
}

/** The share of the ground 15 to 60 m ahead of the eye, up to 20° to either side of the look, that is water. */
export function waterAhead(stage, eye, along) {
  if (!stage.wet) return 0;
  const length = Math.hypot(...along) || 1, heading = Math.atan2(along[1] / length, along[0] / length);
  let wet = 0, all = 0;
  for (const reach of [15, 25, 40, 60]) for (const aside of [-.35, 0, .35]) {
    all++;
    if (stage.wet(eye[0] + Math.cos(heading + aside) * reach, eye[2] + Math.sin(heading + aside) * reach)) wet++;
  }
  return wet / all;
}

/** How much of the place ahead of the eye the sun reaches: the place itself counts twice as much as the ground around it. */
export function sunReach(stage, eye, along, [dx, dy, dz]) {
  let lit = 0;
  for (const [part, high] of [[1, .5], [1, 5], [.86, .5], [.7, .5], [.5, .5], [1.2, .5]]) {
    const x = eye[0] + along[0] * part, z = eye[2] + along[1] * part, y = stage.ground(x, z) + high;
    if (strides.every(reach => y + dy * reach > stage.topAt(x + dx * reach, z + dz * reach))) lit += part === 1 ? .25 : .125;
  }
  return lit;
}

/** Moves the sun around the upper left of the shot until it reaches the place, higher up if it must, and opens the lens for a place left in the shade.
 * `reach` gives the share of sun on the place; while the clock runs the map hands in one that changes little by little.
 * Looking over a river at dusk the sun comes round to 10° left of the look, low enough that its path on the water falls in the picture. */
export function lightShot(stage, time, eye, target, side = 0, reach = sunReach) {
  const along = [target[0] - eye[0], target[2] - eye[2]];
  // A sun on the clock stays where the sky puts it: the shot only opens the lens and the sky for a place it leaves in the shade.
  if (typeof time === 'object') {
    const profile = sunLight(time), lit = reach(stage, eye, along, profile.sun.position);
    return { ...profile, lit, exposure: profile.exposure * (1 + (side ? .5 : .3) * (1 - lit)), sky: { ...profile.sky, intensity: profile.sky.intensity * (side ? 3 - 2 * lit : 1) } };
  }
  const glint = time === 'dusk' && !side && waterAhead(stage, eye, along) >= .5, turns = [];
  if (glint) turns.push(10 - regionLight(time).sun.side);
  else for (let turn = -24; turn <= 30; turn += 6) turns.push(turn);
  let best, most = -Infinity;
  for (const raise of side ? [0, 10, 20, 32] : [0, 10, 20]) for (const turn of turns) {
    const shift = turn + side, profile = regionLight(time, { along, shift, raise }), lit = sunReach(stage, eye, along, profile.sun.position);
    const score = lit - Math.abs(glint ? 0 : turn) * .006 - raise * .016;
    if (score > most) [best, most] = [{ ...profile, lit, exposure: profile.exposure * (1 + (side ? .5 : .3) * (1 - lit)), sky: { ...profile.sky, intensity: profile.sky.intensity * (side ? 3 - 2 * lit : 1) } }, score];
  }
  return best;
}
