// 정본: [남산 정상 부위 · N서울타워](../../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#n서울타워) — R04, R18, R23
import * as THREE from 'three';
import { Parts, partsMaterial } from '../parts.js';
import { lofted, seeded, turnedProfile } from '../mesh-utils.js';
import { plaza, plazaRoof } from './namsan-tower-plaza.js';

// OSM relation 16474080, EPSG:5186. Model coordinates are metres relative to the shaft.
const site = [198958.1, 550191.7], height = 236.7;
const rim = '#f0efea', frame = '#ecebe6', rail = '#d9dbdb', red = '#c8262e', white = '#f2f2ef';
const paint = { rough: .5 }, metal = { metal: .7 }, glass = { rough: .12, metal: .5 };
const tau = 2 * Math.PI;
const radial = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];

/** The tower's place in a tile, or undefined if the tile does not hold it. `grid` is the tiles' grid, `anchor` the tile's middle from its corner. */
export function namsanTowerPlan(data, grid) {
  const [ax, az] = data.manifest.anchor, x = site[0] - grid.west - ax, z = grid.north - site[1] - az, half = grid.size / 2;
  if (x < -half || x >= half || z < -half || z >= half) return undefined;
  // It rises through the roof of the building it stands in.
  const inside = ring => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
  const item = data.structures.buildings.filter(found => inside(found.ring)).sort((a, b) => a.baseY - b.baseY)[0];
  return { x, z, base: item?.baseY, item };
}

/** Show the mast and the plaza together from above the surrounding hillside. */
export function namsanTowerSubject({ x, z, base }, ground) {
  return {
    kind: '타워', name: 'N서울타워', point: [x, z], floor: base ?? ground(x, z),
    toRoad: [0, 1], reach: 55, least: 0, ideal: 30, wide: 120,
    target: [0, 0, (115.1 + 126.9) / 2],
    shown: [[0, 0, height], [0, 0, 135.7], [-15.4, 0, 99], [15.4, 0, 99], [-18, 10, plazaRoof], [18, 10, plazaRoof]],
    away: [350, 385, 420], up: [132, 150, 175], narrow: 1.15,
  };
}

function turn(parts, profile, color, finish, sides = 64) {
  parts.add(turnedProfile(profile, sides, [.83, 1]), null, color, finish);
}

// Return both lips to the adjoining surface so the setbacks also read from below.
function band(parts, r, bottom, top, inner = r - .35, color = rim, finish = paint) {
  const cut = Math.min(.08, (top - bottom) / 4);
  turn(parts, [[inner, bottom], [r - cut, bottom], [r, bottom + cut],
    [r, top - cut], [r - cut, top], [inner, top]], color, finish);
}

function shaft(parts) {
  const rand = seeded(16474080), sides = 160;
  const profile = [0, 6, 14, 20, 48, 72, 94.6].map(y => [6.3 - .5 * y / 94.6, y]);
  const body = turnedProfile(profile, sides, [.43, .62]);
  const start = parts.finish.length;
  const flood = new Float32Array(body.attributes.position.count);
  parts.add(body, null, '#dcd9d2', { rough: .72 });
  // LatheGeometry stores a whole vertical profile at each azimuth, repeating the first at the seam.
  const streaks = Array.from({ length: sides }, () => rand() ** 3 * .03);
  for (let i = 0; i <= sides; i++) {
    for (const [j, [, y]] of profile.entries()) {
      const offset = start + (i * profile.length + j) * 3;
      const tint = 1 - streaks[i % sides] * Math.max(0, 1 - y / 20);
      for (let k = 0; k < 3; k++) parts.color[offset + k] *= tint;
      flood[i * profile.length + j] = .14 + .7 * (1 - y / 100) ** 2;
    }
  }
  band(parts, 6.8, 0, 6, 6.2, '#cfccc4', { rough: .85 });
  return { start, flood };
}

function windows(parts, radius, bottom, top, color) {
  const bays = Math.round(tau * radius / 1.6), rand = seeded(Math.round(bottom * 10));
  for (let i = 0; i < bays; i++) {
    const a = tau * i / bays, b = tau * (i + 1) / bays;
    const row = y => [radial(radius - .08, y, a), radial(radius - .08, y, b)];
    // Reflected sky toward the head of the pane, shaded sill and interior at night.
    const start = parts.color.length, shade = .8 + rand() * .2;
    parts.skin([row(bottom), row(bottom + (top - bottom) * .38), row(top)], color,
      { ...glass, glow: -(.16 + rand() ** 2 * .78) });
    for (let k = 0; k < 18; k++) {
      parts.color[start + k] *= shade * (k < 6 ? .62 : k < 12 ? 1 : 1.65);
    }
    parts.box([.19, top - bottom, .22], radial(radius - .11, (top + bottom) / 2, a), frame,
      { ...paint, soft: .035, turn: [0, a, 0] });
  }
}

function railing(parts, r, y) {
  for (const lift of [.54, 1.05]) {
    const h = y + lift;
    turn(parts, [[r - .05, h - .05], [r, h], [r - .05, h + .05], [r - .1, h], [r - .05, h - .05]], rail, metal);
  }
  for (let i = 0; i < 40; i++) {
    const a = tau * i / 40;
    beam(parts, radial(r - .05, y, a), radial(r - .05, y + 1.05, a), .06, rail, metal);
  }
}

function observatory(parts) {
  turn(parts, [[5.8, 94.6], [6, 95.5], [6.8, 96.3], [8.4, 97.1], [11, 97.9],
    [14.9, 98.65], [15.4, 99]], '#3e4246', { rough: .6 });
  band(parts, 15.4, 99, 100.2);
  windows(parts, 15.4, 100.2, 106, '#5f6f78');
  band(parts, 15.4, 106, 106.6);
  band(parts, 15.5, 106.6, 107.3);
  windows(parts, 15.4, 107.3, 113.1, '#5f6f78');
  band(parts, 15.4, 113.1, 113.7, 13.7);
  band(parts, 14, 113.7, 114, 13, rail, metal);
  railing(parts, 14, 114);
  band(parts, 13.2, 114, 116.2);
  windows(parts, 13.2, 116.2, 120.3, '#6a7980');
  band(parts, 13.2, 120.3, 121.7);
  windows(parts, 13.2, 121.7, 125.8, '#6a7980');
  band(parts, 13.2, 125.8, 126.9, 9.2);
  band(parts, 9.5, 126.9, 131.3, 8);
  band(parts, 8.4, 131.3, 131.65, 0, '#d4d6d6');
  railing(parts, 8.4, 131.65);
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8;
    parts.box([2.5, 2.7, 1.65], radial(6.1, 133, a), '#d4d6d6', { soft: .17, turn: [0, a, 0] });
  }
  band(parts, 4.8, 131.65, 135.35, 0, '#d4d6d6');
  band(parts, 7.1, 135.35, 135.7, 0, '#d4d6d6');
}

// Open ends meet at a node. Five-sided struts keep all four faces of the truss open.
function beam(parts, from, to, radius, color, finish = paint) {
  const line = new THREE.LineCurve3(new THREE.Vector3(...from), new THREE.Vector3(...to));
  parts.add(lofted(line, () => radius, 1, 5, 0), null, color, finish);
}

function mast(parts) {
  // Bottom, top, bottom width, top width, bays, lower and upper paint.
  const sections = [
    [135.7, 150.4, 9.5, 6.6, 6, red, red],
    [150.4, 165, 6.6, 6.6, 6, white, white],
    [165, 187.8, 6.6, 5.9, 9, red, white],
    [187.8, 204.5, 5.9, 3.6, 9, red, white],
    [204.5, 223.5, 3.6, 2.4, 12, red, red],
  ];
  const corner = (side, w, y) => [side % 4 < 2 ? w / 2 : -w / 2, y, (side + 1) % 4 < 2 ? w / 2 : -w / 2];
  for (const [bottom, top, w0, w1, count, lower, upper] of sections) {
    const node = (side, i) => corner(side, w0 + (w1 - w0) * i / count, bottom + (top - bottom) * i / count);
    for (let i = 0; i < count; i++) {
      const cap = top === 223.5 && i === count - 1;
      const color = cap ? white : i < count / 2 ? lower : upper;
      const r = THREE.MathUtils.lerp(w0, w1, (i + .5) / count) * .025 / 2;
      // The red/white boundary crosses the middle X in a nine-bay section.
      const strut = (a, b) => {
        if (i + .5 !== count / 2) return beam(parts, a, b, r, color);
        const mid = a.map((v, k) => (v + b[k]) / 2);
        beam(parts, a, mid, r, lower);
        beam(parts, mid, b, r, upper);
      };
      for (let s = 0; s < 4; s++) {
        const a = node(s, i), b = node(s + 1, i), c = node(s, i + 1), d = node(s + 1, i + 1);
        if (cap) {
          parts.skin([[a, b], [c, d]], white, paint);
          beam(parts, c, d, r, white);
        }
        strut(a, c);
        beam(parts, a, b, r, color);
        if (cap) continue;
        strut(a, d);
        strut(b, c);
        if (bottom === 135.7) {
          const mid = a.map((v, k) => (v + b[k]) / 2);
          beam(parts, mid, [mid[0] * 1.7, mid[1], mid[2] * 1.7], .12, red);
        }
        if (bottom === 150.4) {
          const angle = s * tau / 4;
          for (const offset of [-1.8, 0, 1.8]) {
            const [x, y, z] = radial(3.5, (a[1] + c[1]) / 2, angle);
            parts.box([1.24, (top - bottom) / count - .3, .55], [x + offset * Math.cos(angle), y, z - offset * Math.sin(angle)],
              white, { soft: .15, turn: [0, angle, 0] });
          }
        }
      }
    }
  }
  for (const [y, r, color] of [[165, 5.8, red], [187.8, 5, white], [204.5, 3.15, red]]) {
    band(parts, r, y - .46, y + .46, r * .53, color);
  }
  parts.box([2.4, .32, 2.4], [0, 223.34, 0], white, { soft: .09 });
  turn(parts, [[.25, 223.5], [.15, 231], [.075, height]], '#d9d9d6', metal, 16);
  turn(parts, [[.075, height - .65], [.34, height - .5], [.34, height - .2], [.01, height]], red, { glow: 6 }, 16);
}

export function namsanTowerMeshes(group, plan, ground, detail) {
  const { x, z } = plan, y = plan.base ?? ground(x, z), parts = new Parts();
  if (plan.item) plaza(parts, plan.item.ring.map(([px, pz]) => [px - x, pz - z]));
  const { start, flood } = shaft(parts);
  observatory(parts);
  mast(parts);
  const mesh = new THREE.Mesh(parts.build().translate(x, y, z), partsMaterial('N Seoul Tower', detail, [1, -500, 0]));
  // Dusk and night share the window switch. Only the night profile has a blue key light.
  const light = new Float32Array(mesh.geometry.attributes.position.count);
  light.set(flood, start / 3);
  mesh.geometry.setAttribute('shaftLight', new THREE.BufferAttribute(light, 1));
  const night = { value: 0 }, compile = mesh.material.onBeforeCompile;
  mesh.material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.towerNight = night;
    shader.vertexShader = 'attribute float shaftLight; uniform float towerNight;\n' + shader.vertexShader
      .replace('#include <project_vertex>', 'partFinish.z += shaftLight * towerNight;\n#include <project_vertex>');
  };
  mesh.onBeforeRender = (_, scene) => {
    const sun = scene.children.find(child => child.isDirectionalLight);
    night.value = sun && sun.color.b > sun.color.r ? 1 : 0;
  };
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'N Seoul Tower';
  group.add(mesh);
  return { top: y + height, material: mesh.material };
}
