import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hashId } from '../mapped/spatial.js';

const golden = 2.39996;
/** Four habits: round, upright, spreading and narrow. Heights are parts of the tree, reaches are parts of its half width. */
const habits = [
  { limbs: 7, from: [.24, .42], to: [.50, .80], reach: [.54, .74], crown: .50 },
  { limbs: 8, from: [.22, .56], to: [.40, .84], reach: [.46, .66], crown: .46 },
  { limbs: 7, from: [.20, .34], to: [.46, .72], reach: [.60, .80], crown: .52 },
  { limbs: 9, from: [.18, .62], to: [.30, .86], reach: [.38, .62], crown: .42 },
];

/** Limbs of one habit in tree units: the root sits on the trunk, the tip carries leaves. */
export const skeletons = habits.map(({ limbs, from, to, reach, crown }, variant) => {
  const random = key => hashId(`limb:${variant}:${key}`) % 1000 / 1000;
  const mix = ([a, b], part) => a + (b - a) * part;
  return { crown, limbs: Array.from({ length: limbs }, (_, index) => {
    const part = index / (limbs - 1), angle = index * golden + random(index) * .5;
    // Upper limbs reach less far, so the crown closes towards its top.
    const far = mix(reach, random('r' + index)) * (1 - .45 * part * part);
    return { root: mix(from, part), tip: [Math.cos(angle) * far, mix(to, part) + random('t' + index) * .03, Math.sin(angle) * far] };
  }) };
});

function tube(points, radii, sides) {
  const positions = [], index = [], axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), spot = new THREE.Vector3();
  points.forEach((point, ring) => {
    axis.subVectors(points[Math.min(points.length - 1, ring + 1)], points[Math.max(0, ring - 1)]).normalize();
    turn.setFromUnitVectors(up, axis);
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2;
      positions.push(...spot.set(Math.cos(angle) * radii[ring], 0, Math.sin(angle) * radii[ring]).applyQuaternion(turn).add(point));
      if (!ring) continue;
      const a = (ring - 1) * sides + side, b = (ring - 1) * sides + (side + 1) % sides;
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function wood({ limbs }, compact) {
  const at = (x, y, z) => new THREE.Vector3(x, y, z), sides = compact ? 5 : 7;
  // A flared foot, then a trunk that thins towards the crown.
  const parts = [tube([at(0, -.03, 0), at(0, .02, 0), at(0, .10, 0), at(0, .34, 0), at(0, .80, 0)], [.085, .056, .042, .034, .010], sides)];
  for (const { root, tip: [x, y, z] } of limbs) {
    const start = at(0, root, 0), end = at(x, y, z), elbow = at(x * .42, root + (y - root) * .34, z * .42);
    parts.push(tube([start, elbow, end], [.021, .014, .004], compact ? 3 : 5));
    if (compact) continue;
    for (const side of [-1, 1]) {
      const reach = at(x + z * side * .45, y + .07, z - x * side * .45).multiplyScalar(.96);
      parts.push(tube([elbow, reach], [.010, .003], 3));
    }
  }
  return mergeGeometries(parts);
}

/** Leaf sprays on the skin of a clump around every limb tip. Their normals follow the clump, so it is lit as one round mass. */
function leaves({ limbs, crown }, compact) {
  const clumps = [...limbs.map(({ tip }, index) => ({ at: tip, size: crown * (.92 + index % 3 * .07) })), { at: [0, .82, 0], size: crown * .95 }];
  const positions = [], normals = [], colors = [], uv = [], index = [];
  const spot = new THREE.Vector3(), out = new THREE.Vector3(), facing = new THREE.Quaternion(), corner = new THREE.Vector3(), normal = new THREE.Vector3();
  const count = compact ? 8 : 19, flat = .42; // Half width over height of a usual tree, so clumps stay round.
  clumps.forEach(({ at: [cx, cy, cz], size }, clump) => {
    for (let piece = 0; piece < count; piece++) {
      const seed = hashId(`spray:${clump}:${piece}`), lift = 1 - (piece + .5) / count * 1.72, ring = Math.sqrt(Math.max(0, 1 - lift * lift));
      out.set(Math.cos(piece * golden + clump) * ring, lift, Math.sin(piece * golden + clump) * ring);
      const deep = .70 + seed % 100 / 320;
      spot.set(cx + out.x * size * deep, cy + out.y * size * flat * deep, cz + out.z * size * deep);
      facing.setFromUnitVectors(normal.set(0, 0, 1), corner.copy(out).add({ x: (seed >>> 4) % 10 / 9 - .5, y: (seed >>> 8) % 10 / 9 - .3, z: (seed >>> 12) % 10 / 9 - .5 }).normalize());
      const wide = size * (compact ? 1.12 : .78) * (.85 + (seed >>> 16) % 10 / 30), turn = (seed >>> 20) % 628 / 100;
      // Light reaches the top and the outside of the crown. The heart of it and its underside stay dark.
      const outer = Math.min(1, Math.hypot(spot.x, spot.z) / .85), height = Math.min(1, Math.max(0, (spot.y - .28) / .6));
      const shade = (.34 + .66 * Math.max(outer * .75, height)) * (.74 + .26 * (lift * .5 + .5));
      const first = positions.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const x = (u - .5) * wide, y = (v - .5) * wide;
        corner.set(x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), 0).applyQuaternion(facing);
        positions.push(spot.x + corner.x, spot.y + corner.y * flat, spot.z + corner.z);
        normal.copy(out).multiplyScalar(.75).add({ x: spot.x * .6, y: (spot.y - .5) * 1.1 + .15, z: spot.z * .6 }).normalize();
        normals.push(normal.x, normal.y, normal.z);
        colors.push(shade, shade, shade);
        uv.push(u, v);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  });
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, size] of [['position', positions, 3], ['normal', normals, 3], ['color', colors, 3], ['uv', uv, 2]]) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  }
  geometry.setIndex(index);
  return geometry;
}

export const treeModels = compact => skeletons.map(skeleton => ({ wood: wood(skeleton, compact), leaves: leaves(skeleton, compact) }));

/** One twig with its leaves. Colour and outline are separate pictures, so no dark fringe shows between the leaves. */
export function leafPictures() {
  const size = 256, inks = ['#738a52', '#889e60', '#5d7544', '#98a86b', '#6b844d', '#51683e'];
  const paint = cut => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = cut ? '#000' : '#6a8a47';
    ctx.fillRect(0, 0, size, size);
    const leaf = (x, y, angle, length, tone) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = cut ? '#fff' : inks[tone % inks.length];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(length * .25, -length * .42, length * .72, -length * .34, length, 0);
      ctx.bezierCurveTo(length * .72, length * .34, length * .25, length * .42, 0, 0);
      ctx.fill();
      if (!cut) {
        ctx.fillStyle = '#23361b3d';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(length * .25, length * .42, length * .72, length * .34, length, 0);
        ctx.fill();
        ctx.strokeStyle = '#d3dd9c66';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(2, 0);
        ctx.lineTo(length * .9, 0);
        ctx.stroke();
      }
      ctx.restore();
    };
    for (let twig = 0; twig < 7; twig++) {
      const angle = twig / 7 * Math.PI * 2 + .3, reach = 78 + hashId('twig' + twig) % 22;
      for (let step = 5; step >= 0; step--) {
        const seed = hashId(`leaf:${twig}:${step}`), along = 14 + step / 5 * reach, x = 128 + Math.cos(angle) * along, y = 128 + Math.sin(angle) * along;
        for (const side of [-1, 1]) leaf(x, y, angle + side * (.75 + seed % 10 / 22), 25 + (seed >>> 5) % 11, seed >>> (side + 9));
      }
      leaf(128 + Math.cos(angle) * reach, 128 + Math.sin(angle) * reach, angle, 27, twig);
    }
    return canvas;
  };
  const map = new THREE.CanvasTexture(paint(false)), alphaMap = new THREE.CanvasTexture(paint(true));
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, alphaMap };
}
