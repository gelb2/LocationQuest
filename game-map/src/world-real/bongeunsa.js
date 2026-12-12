import * as THREE from 'three';
import { frameOf } from '../mapped/frame.js';
import { Parts } from './parts.js';
import { crowd } from './scenery.js';

export const bongeunsaKind = '봉은사';
export const jinyeomun = 'w382059900';
export const mireuk = '미륵대불';

// Exterior rings from seoul-261211.osm.pbf, in longitude and latitude.
const outlines = {
  'w338284128': [[127.057507, 37.514961], [127.0573824, 37.515148], [127.0577073, 37.5152842], [127.0578319, 37.5150972], [127.057507, 37.514961]],
  'w338284135': [[127.0573724, 37.5156975], [127.0571308, 37.5155921], [127.0572505, 37.5154196], [127.057492, 37.515525], [127.0573724, 37.5156975]],
  'w338324435': [[127.0577452, 37.5155984], [127.0575311, 37.5155049], [127.0576167, 37.5153814], [127.0578309, 37.5154749], [127.0577452, 37.5155984]],
  'w338324436': [[127.0572443, 37.5153847], [127.0571287, 37.5153342], [127.0572078, 37.5152202], [127.0573235, 37.5152707], [127.0572443, 37.5153847]],
  'w338324437': [[127.0567385, 37.5151111], [127.0566478, 37.5151845], [127.0567724, 37.5152812], [127.056863, 37.5152078], [127.0567385, 37.5151111]],
  'w338324438': [[127.0569982, 37.515348], [127.0569633, 37.5154033], [127.0570468, 37.5154364], [127.0570816, 37.5153811], [127.0569982, 37.515348]],
  'w338324439': [[127.0572243, 37.5149107], [127.0571519, 37.5150215], [127.0573764, 37.5151139], [127.0574488, 37.5150031], [127.0572243, 37.5149107]],
  'w338324442': [[127.0562541, 37.5150315], [127.0561415, 37.5151334], [127.0562871, 37.5152346], [127.0563997, 37.5151327], [127.0562541, 37.5150315]],
  [jinyeomun]: [[127.057856, 37.514392], [127.0578994, 37.514254], [127.0579847, 37.5142709], [127.058086, 37.5142909], [127.0580427, 37.5144289], [127.0579371, 37.514408], [127.057856, 37.514392]],
  'w458214049': [[127.0569823, 37.5158013], [127.0569991, 37.5157651], [127.0570735, 37.5157864], [127.0570567, 37.5158225], [127.0569823, 37.5158013]],
  'w458214050': [[127.056692, 37.5155717], [127.0567235, 37.5155169], [127.0568248, 37.515552], [127.0567919, 37.5156063], [127.056692, 37.5155717]],
  'w1343275372': [[127.0575379, 37.5158634], [127.0576076, 37.5156995], [127.057849, 37.5157932], [127.0577739, 37.515957], [127.0575379, 37.5158634]],
};

// The passage points from the temple courtyard to Bongeunsa-ro (OSM w382059901).
const passage = [[127.0579371, 37.514408], [127.0579847, 37.5142709]];
const stone = '#c5baaa', shade = '#b3a693', pale = '#d5ccba';
const timber = '#753b2c', green = '#245445';
const matte = { rough: .89 };
const eaves = 5.35;

export function bongeunsaPlan(plan, project, ground) {
  if (plan.thing === mireuk) {
    // OSM n3453489899: direction=130, measured clockwise from north.
    const bearing = 130 * Math.PI / 180;
    return { ...plan, axis: [Math.sin(bearing), -Math.cos(bearing)] };
  }

  const outline = outlines[plan.thing];
  if (!outline) return undefined;
  const ring = outline.map(spot => project(...spot));
  const { x, z, u, long, wide } = frameOf(ring);
  let axis = [-u[1], u[0]];
  const [back, front] = plan.thing === jinyeomun ? passage.map(spot => project(...spot)) : [[x, z - 1], [x, z]];
  if (axis[0] * (front[0] - back[0]) + axis[1] * (front[1] - back[1]) < 0) axis = axis.map(value => -value);
  const floor = ground(x, z), bottom = Math.min(floor, ...ring.map(spot => ground(...spot))) - floor - .35;
  return { ...plan, ring, point: [x, z], long, wide, axis, floor, bottom };
}

/** Find generic shells to hide where an OSM-based temple model is drawn. */
export function bongeunsaShells(plan, buildings) {
  if (!plan.ring) return [];
  const sourceId = 'osm/way/' + plan.thing.slice(1);
  const [x, z] = plan.point, [dx, dz] = plan.axis;
  return buildings.filter(item => {
    if (item.sourceId === sourceId) return true;
    const [ox, oz] = item.point;
    const east = ox - x, south = oz - z;
    return Math.abs(east * dz - south * dx) < plan.long && Math.abs(east * dx + south * dz) < plan.wide;
  });
}

export function jinyeomunPlaque(wide) {
  return { at: [0, 4.84, wide - 1.10], size: [2.85, .78] };
}

function drawGate(parts, { long, wide, bottom }, roof, plain) {
  const halfFront = long - 1.15, halfSide = wide - 1.4;
  for (const face of [-1, 1]) {
    const z = face * halfSide;
    for (const x of [-halfFront, -halfFront / 3, halfFront / 3, halfFront]) {
      const top = 4.35;
      parts.box([.76, top - bottom, .82], [x, (top + bottom) / 2, z], stone, { soft: .045, ...matte });
      parts.box([.92, .17, .96], [x, top, z], pale, matte);
      for (const [y, size, hue] of [[4.55, .9, timber], [4.82, 1.1, green], [5.10, 1.25, '#39705b']]) {
        parts.box([size, .23, size], [x, y, z], hue, { soft: .035, ...matte });
      }
    }
    for (const [y, height, hue] of [[4.48, .24, timber], [4.84, .49, green], [5.17, .16, '#446f57']]) {
      parts.box([2 * halfFront + 1.15, height, .48], [0, y, z], hue, matte);
    }
  }
  for (const x of [-halfFront, halfFront]) {
    parts.box([.48, .60, halfSide * 2], [x, 4.89, 0], green, matte);
    parts.box([.5, 4.15 - bottom, .55], [x, (4.15 + bottom) / 2, 0], timber, matte);
  }
  for (const x of [-halfFront / 3, halfFront / 3]) {
    parts.box([.42, .40, halfSide * 2], [x, 4.62, 0], timber, matte);
  }
  // The photograph shows the 奉恩寺 plaque on the street side; the middle bay stays open.
  parts.box([3.03, .94, .14], [0, 4.84, wide - 1.18], '#31251c', { soft: .035, ...matte });
  parts.box([2.88, .80, .05], [0, 4.84, wide - 1.115], '#181c1a', matte);
  roof(parts, long, wide, eaves, plain, { rise: 2.6, gable: true });
}

const hipAndGable = new Set(['w338284128', 'w338284135', 'w338324435', 'w338324437']);

function drawHall(parts, { thing, long, wide, bottom }, roof, frame) {
  const pavilion = thing === 'w338284128', bell = thing === 'w338324439';
  const floor = pavilion ? 3 : .55, tall = pavilion ? 3.9 : Math.max(2.5, Math.min(4.3, wide * .42));
  const [halfFront, halfSide] = [long * .87, wide * .83];
  const bays = pavilion ? [7, 4] : thing === 'w338284135' ? [5, 4] : [3, 2];
  const base = (width, x) => parts.box([width, floor - bottom, 2 * halfSide], [x, (floor + bottom) / 2, 0], shade, matte);
  if (pavilion) {
    // Leave the mapped passage through the ground storey open.
    const gap = 2.25, wing = halfFront - gap;
    for (const side of [-1, 1]) base(wing, side * (gap + wing / 2));
    parts.box([2 * halfFront, .33, 2 * halfSide], [0, floor, 0], timber, matte);
  } else base(2 * halfFront, 0);

  frame(parts, halfFront, halfSide, floor, tall, bays);
  if (!bell) {
    parts.box([2 * halfFront - .38, tall - .32, 2 * halfSide - .38], [0, floor + (tall - .32) / 2, 0], pavilion ? timber : '#8a775f', matte);
    const bay = 2 * halfFront / bays[0];
    for (const side of [-1, 1]) for (let at = 0; at < bays[0]; at++) {
      const x = -halfFront + (at + .5) * bay;
      parts.box([bay * .76, tall * .62, .10], [x, floor + tall * .35, side * (halfSide - .13)], '#554433', matte);
      for (const slat of [-.24, 0, .24]) {
        parts.box([.065, tall * .62, .12], [x + slat * bay, floor + tall * .35, side * (halfSide - .09)], timber, matte);
      }
    }
  }
  roof(parts, long, wide, floor + tall + .36, true, { rise: Math.min(4.4, wide * .60), gable: hipAndGable.has(thing) });
}

function stoneProfile(parts, rings, color, petals = 0) {
  const grid = rings.map(([y, width, depth, z = 0, relief = 0]) => Array.from({ length: 49 }, (_, at) => {
    const angle = at / 48 * 2 * Math.PI, fluting = 1 + relief * Math.cos(petals * angle);
    return [width * Math.sin(angle) * fluting, y, z + depth * Math.cos(angle) * fluting];
  }));
  parts.skin(grid, color, matte);
}

function fold(parts, width, y, sag, front, color, radius) {
  const line = Array.from({ length: 9 }, (_, at) => {
    const side = at / 4 - 1;
    return new THREE.Vector3(width * side, y + sag * side ** 2, front - .35 * side ** 2);
  });
  parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 12, radius, 5), undefined, color, matte);
}

function drawBuddha(parts, plain) {
  // The documented 23 m runs from the plaza to the ornament on the canopy.
  for (const [width, height, y] of [[8.8, .30, .06], [8.2, .33, .375], [7.6, .34, .71], [7.1, .28, 1.02]]) {
    parts.box([width, height, width * .90], [0, y, 0], stone, { soft: .065, ...matte });
  }
  parts.bar([0, 1.14, 0], [0, 5.68, 0], 2.75, shade, { sides: 12, ...matte });
  for (let at = 0; at < 8; at++) {
    const angle = (at + .5) * Math.PI / 4, x = 3.20 * Math.sin(angle), z = 3.20 * Math.cos(angle);
    parts.bar([x, 1.16, z], [x, 5.58, z], .26, stone, { sides: 8, end: .23, ...matte });
    parts.ball([.66, .36, .66], [x, 5.42, z], pale, matte);
  }
  parts.bar([0, 5.55, 0], [0, 6.05, 0], 3.65, stone, { sides: 16, end: 3.82, ...matte });
  stoneProfile(parts, [[6.05, 3.30, 3.30], [6.35, 3.26, 3.26, 0, .028], [6.82, 2.90, 2.90, 0, .06],
    [7.12, 2.45, 2.45], [7.48, 2.60, 2.60, 0, .038], [7.98, 2.85, 2.85, 0, .047], [8.28, 2.75, 2.75]], pale, 16);
  parts.bar([0, 8.22, 0], [0, 8.46, 0], 2.77, stone, { sides: 24, ...matte });

  // An unbroken robe silhouette, with a raised right palm and the left palm held at the waist.
  stoneProfile(parts, [[8.40, 1.67, .96, 0, .04], [9.2, 1.45, .90, 0, .05], [11.2, 1.39, .86, 0, .04],
    [13.1, 1.29, .83], [14.9, 1.34, .89], [16.7, 1.51, .86], [17.65, 1.47, .76], [18.14, 1.20, .62], [18.34, .63, .53]], pale, 8);
  for (const side of [-1, 1]) {
    parts.ball([.76, .28, .85], [side * .57, 8.52, .72], stone, matte);
    parts.bar([side * 1.17, 17.79, -.06], [side * 1.53, 15.69, .18], .50, pale, { sides: 12, end: .43, ...matte });
  }
  parts.bar([-1.53, 15.68, .18], [-1.47, 16.76, 1.10], .43, pale, { sides: 12, end: .24, ...matte });
  parts.ball([.65, .96, .38], [-1.47, 17.12, 1.22], pale, matte);
  parts.bar([1.53, 15.68, .18], [.92, 15.50, 1.04], .43, pale, { sides: 12, end: .26, ...matte });
  parts.ball([1.02, .38, .62], [.48, 15.53, 1.08], pale, matte);

  parts.bar([0, 18.0, 0], [0, 18.94, 0], .52, pale, { sides: 16, end: .60, ...matte });
  parts.ball([1.86, 2.52, 1.55], [0, 19.45, .12], pale, matte);
  parts.ball([1.92, .84, 1.60], [0, 20.46, .05], shade, matte);
  for (const side of [-1, 1]) parts.ball([.33, 1.12, .46], [side * .86, 19.42, .13], pale, matte);
  parts.box([4.95, .53, 3.88], [0, 21.0, 0], shade, { soft: .15, ...matte });
  parts.box([5.10, .23, 4.02], [0, 21.37, 0], pale, { soft: .065, ...matte });
  parts.bar([0, 21.48, 0], [0, 21.94, 0], .48, stone, { sides: 10, end: .34, ...matte });
  parts.ball([.63, 1.10, .63], [0, 22.45, 0], pale, matte);

  if (!plain) {
    for (const [width, y, sag, front] of [[.78, 17.70, .40, .77], [1.02, 17.29, .63, .90],
      [1.12, 16.85, .86, 1], [1.06, 16.37, .92, 1.02], [1, 14.60, 1.07, .91],
      [1.04, 13.43, 1.28, .92], [1.12, 12.14, 1.40, .94], [1.22, 10.49, 1.80, .97]]) {
      fold(parts, width, y, sag, front, stone, .059);
    }
    for (const side of [-1, 1]) {
      parts.ball([.41, .06, .12], [side * .38, 19.59, .835], shade, matte);
      parts.bar([side * 1.05, 9.06, .62], [side * 1.23, 14.85, .51], .075, stone, { sides: 6, ...matte });
    }
    parts.ball([.27, .55, .28], [0, 19.43, .90], pale, matte);
    parts.ball([.43, .08, .10], [0, 19.05, .858], shade, matte);
  }
}

export function assembleBongeunsa(group, plan, material, roof, frame) {
  const [x, z] = plan.point;
  const matrix = [new THREE.Matrix4().makeRotationY(Math.atan2(...plan.axis)).setPosition(x, plan.floor, z)];
  const model = plain => {
    const parts = new Parts();
    if (plan.thing === mireuk) drawBuddha(parts, plain);
    else if (plan.thing === jinyeomun) drawGate(parts, plan, roof, plain);
    else drawHall(parts, plan, roof, frame);
    return parts.build();
  };
  if (plan.thing === mireuk || plan.thing === jinyeomun) {
    crowd(group, () => model(false), material, matrix, { range: [0, 170] });
    crowd(group, () => model(true), material, matrix, { range: [170, 3000] });
  } else crowd(group, () => model(true), material, matrix, { range: [0, 3000] });
}
