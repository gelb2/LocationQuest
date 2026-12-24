import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hashId } from '../mapped/spatial.js';
import { fitted } from '../pictures/fitted.js';
import { sizes } from './picture-size.js';

const golden = 2.39996;
/**
 * Six kinds in the order of `species` in woodland.js: pine, oak, acacia, cherry, ginkgo and maple.
 * Heights are parts of the tree, reaches are parts of its half width. The pine carries its crown high on a bare trunk,
 * the acacia an open, uneven one, the cherry a low wide one, the ginkgo a narrow one.
 */
const habits = [
  { limbs: 7, from: [.50, .70], to: [.64, .90], reach: [.52, .80], crown: .40, wobble: .08 },
  { limbs: 7, from: [.24, .42], to: [.50, .80], reach: [.54, .74], crown: .50, wobble: .03 },
  { limbs: 6, from: [.28, .52], to: [.54, .86], reach: [.48, .84], crown: .42, wobble: .09 },
  { limbs: 7, from: [.20, .34], to: [.44, .70], reach: [.62, .82], crown: .50, wobble: .04 },
  { limbs: 9, from: [.18, .62], to: [.30, .86], reach: [.34, .56], crown: .40, wobble: .02 },
  { limbs: 8, from: [.22, .56], to: [.40, .84], reach: [.46, .66], crown: .46, wobble: .03 },
];

/** Limbs of one kind in tree units: the root sits on the trunk, the tip carries leaves. */
export const skeletons = habits.map(({ limbs, from, to, reach, crown, wobble }, variant) => {
  const random = key => hashId(`limb:${variant}:${key}`) % 1000 / 1000;
  const mix = ([a, b], part) => a + (b - a) * part;
  return { crown, limbs: Array.from({ length: limbs }, (_, index) => {
    const part = index / (limbs - 1), angle = index * golden + random(index) * .5;
    // Upper limbs reach less far, so the crown closes towards its top.
    const far = mix(reach, random('r' + index)) * (1 - .45 * part * part);
    return { root: mix(from, part), tip: [Math.cos(angle) * far, mix(to, part) + random('t' + index) * wobble, Math.sin(angle) * far] };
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

function wood({ limbs }) {
  const at = (x, y, z) => new THREE.Vector3(x, y, z), sides = 7;
  // A flared foot, then a trunk that thins towards the crown.
  const parts = [tube([at(0, -.03, 0), at(0, .02, 0), at(0, .10, 0), at(0, .34, 0), at(0, .80, 0)], [.085, .056, .042, .034, .010], sides)];
  for (const { root, tip: [x, y, z] } of limbs) {
    const start = at(0, root, 0), end = at(x, y, z), elbow = at(x * .42, root + (y - root) * .34, z * .42);
    parts.push(tube([start, elbow, end], [.021, .014, .004], 5));
    for (const side of [-1, 1]) {
      const reach = at(x + z * side * .45, y + .07, z - x * side * .45).multiplyScalar(.96);
      parts.push(tube([elbow, reach], [.010, .003], 3));
    }
  }
  return mergeGeometries(parts);
}

/** Leaf sprays on the skin of a clump around every limb tip. Their normals follow the clump, so it is lit as one round mass. */
function leaves({ limbs, crown }) {
  const clumps = [...limbs.map(({ tip }, index) => ({ at: tip, size: crown * (.92 + index % 3 * .07) })), { at: [0, .82, 0], size: crown * .95 }];
  const positions = [], normals = [], colors = [], uv = [], index = [];
  const spot = new THREE.Vector3(), out = new THREE.Vector3(), facing = new THREE.Quaternion(), corner = new THREE.Vector3(), normal = new THREE.Vector3();
  const count = 19, flat = .42; // Half width over height of a usual tree, so clumps stay round.
  clumps.forEach(({ at: [cx, cy, cz], size }, clump) => {
    for (let piece = 0; piece < count; piece++) {
      const seed = hashId(`spray:${clump}:${piece}`), lift = 1 - (piece + .5) / count * 1.72, ring = Math.sqrt(Math.max(0, 1 - lift * lift));
      out.set(Math.cos(piece * golden + clump) * ring, lift, Math.sin(piece * golden + clump) * ring);
      const deep = .70 + seed % 100 / 320;
      spot.set(cx + out.x * size * deep, cy + out.y * size * flat * deep, cz + out.z * size * deep);
      facing.setFromUnitVectors(normal.set(0, 0, 1), corner.copy(out).add({ x: (seed >>> 4) % 10 / 9 - .5, y: (seed >>> 8) % 10 / 9 - .3, z: (seed >>> 12) % 10 / 9 - .5 }).normalize());
      const wide = size * .78 * (.85 + (seed >>> 16) % 10 / 30), turn = (seed >>> 20) % 628 / 100;
      // Light reaches the top and the outside of the crown. The heart of it and its underside stay dark.
      const outer = Math.min(1, Math.hypot(spot.x, spot.z) / .85), height = Math.min(1, Math.max(0, (spot.y - .28) / .6));
      const shade = (.5 + .5 * Math.max(outer * .75, height)) * (.8 + .2 * (lift * .5 + .5));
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

export const treeModels = () => skeletons.map(skeleton => ({ wood: wood(skeleton), leaves: leaves(skeleton) }));

function picture(paint) {
  const size = 256, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false });
  paint(ctx, size);
  return fitted(canvas, sizes.leaf);
}

/**
 * One twig with its leaves, in grey: the season colours it in the shader. Colour and outline are separate pictures,
 * so no dark fringe shows between the leaves.
 */
export function leafPictures() {
  const greys = ['#c8c8c8', '#dcdcdc', '#b0b0b0', '#e6e6e6', '#bebebe', '#a2a2a2'];
  const paint = cut => (ctx, size) => {
    ctx.fillStyle = cut ? '#000' : '#bdbdbd';
    ctx.fillRect(0, 0, size, size);
    const leaf = (x, y, angle, length, tone) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = cut ? '#fff' : greys[tone % greys.length];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(length * .25, -length * .42, length * .72, -length * .34, length, 0);
      ctx.bezierCurveTo(length * .72, length * .34, length * .25, length * .42, 0, 0);
      ctx.fill();
      if (!cut) {
        ctx.fillStyle = '#2a2a2a3d';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(length * .25, length * .42, length * .72, length * .34, length, 0);
        ctx.fill();
        ctx.strokeStyle = '#f0f0f066';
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
  };
  return textures(paint(false), paint(true));
}

/**
 * Bare side shoots of a winter crown. The grey is the frost: dark wood, white where frost lies on its top.
 * The outline keeps gaps between the shoots, so the crowns stay see-through from far.
 */
export function twigPictures() {
  const paint = cut => (ctx, size) => {
    ctx.fillStyle = cut ? '#000' : '#2c2c2c';
    ctx.fillRect(0, 0, size, size);
    ctx.lineCap = 'round';
    const shoot = (x, y, angle, length, width, depth, seed) => {
      const ex = x + Math.cos(angle) * length, ey = y + Math.sin(angle) * length;
      ctx.strokeStyle = cut ? '#fff' : '#383838';
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      if (!cut) {
        // Frost on the upper edge.
        ctx.strokeStyle = '#e8e8e8';
        ctx.lineWidth = Math.max(.8, width * .45);
        ctx.beginPath();
        ctx.moveTo(x, y - width * .3);
        ctx.lineTo(ex, ey - width * .3);
        ctx.stroke();
      }
      if (depth > 0) for (const side of [-1, 1]) {
        const turn = side * (.42 + (seed >>> (side + 4)) % 10 / 30);
        shoot(ex, ey, angle + turn, length * .66, width * .66, depth - 1, hashId(`shoot:${seed}:${side}`));
      }
    };
    for (let twig = 0; twig < 7; twig++) {
      const angle = twig / 7 * Math.PI * 2 + .3, seed = hashId('bare' + twig);
      shoot(128, 128, angle, 46 + seed % 16, 4.2, 3, seed);
    }
  };
  return textures(paint(false), paint(true));
}

function textures(colour, outline) {
  const map = new THREE.CanvasTexture(picture(colour)), alphaMap = new THREE.CanvasTexture(picture(outline));
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, alphaMap };
}
