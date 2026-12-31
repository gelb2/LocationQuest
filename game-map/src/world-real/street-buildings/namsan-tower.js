// 정본: [남산 정상 부위 · N서울타워](../../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#n서울타워) — R04, R18, R23
import * as THREE from 'three';
import { Parts, partsMaterial } from '../parts.js';
import { compactParts } from '../small-attributes.js';
import { lofted, seeded, turnedProfile } from '../mesh-utils.js';
import { drain } from '../steps.js';
import { plazaRoof, plazaSteps } from './namsan-tower-plaza.js';

// OSM relation 16474080, EPSG:5186. Model coordinates are metres relative to the shaft.
export const towerSite = [198958.1, 550191.7];
const height = 236.7;
const rim = '#f0efea', frame = '#ecebe6', rail = '#d9dbdb', red = '#c8262e', white = '#f2f2ef';
const paint = { rough: .5 }, metal = { metal: .7 }, glass = { rough: .16, metal: .25 };
const tau = 2 * Math.PI;
const radial = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];

/** The tower's place in a tile, or undefined if the tile does not hold it. `grid` is the tiles' grid, `anchor` the tile's middle from its corner. */
export function namsanTowerPlan(data, grid) {
  const [ax, az] = data.manifest.anchor, x = towerSite[0] - grid.west - ax, z = grid.north - towerSite[1] - az, half = grid.size / 2;
  if (x < -half || x >= half || z < -half || z >= half) return undefined;
  // It rises through the roof of the building it stands in.
  const inside = ring => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
  const item = data.structures.buildings.filter(found => inside(found.ring)).sort((a, b) => a.baseY - b.baseY)[0];
  const relay = data.manifest.namsanTower && data.structures.buildings.find(b => b.sourceId === 'gis_buildings/11170000087930');
  return { x, z, base: item?.baseY, item, relay };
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

// One continuous mullion across sill, recessed glass and spandrel in each bay.
function windows(parts, radius, bottom, top, color) {
  const bays = Math.round(tau * radius / 1.6), rand = seeded(Math.round(bottom * 10));
  const lower = radius > 14;
  const sill = bottom + (lower ? 1.8 : .95), head = sill + (lower ? 2.6 : 2.15);
  const step = tau / bays;
  for (let i = 0; i < bays; i++) {
    const a = step * i, b = a + step;
    const row = (y, r = radius) => [radial(r, y, a), radial(r, y, b)];
    const panel = rand() < .25 ? '#dbdcd8' : frame;
    parts.skin([row(bottom), row(sill), row(sill, radius - .18)], bottom === 100.2 ? '#7ca7a4' : panel, paint);
    parts.skin([row(head, radius - .18), row(head), row(top)], panel, paint);
    const start = parts.color.length, shade = .7 + rand() * .3;
    parts.skin([row(sill, radius - .16), row(sill + .55, radius - .16), row(head - .25, radius - .16),
      row(head, radius - .16)], color, { ...glass, glow: -(.12 + rand() ** 2 * .85) });
    for (let k = 0; k < 24; k++) {
      parts.color[start + k] *= shade * (k < 6 ? .52 : k < 12 ? .85 : k < 18 ? 1.45 : .42);
    }
    const rib = y => [radial(radius - .19, y, a - .006), radial(radius + .09, y, a - .005),
      radial(radius + .09, y, a + .005), radial(radius - .19, y, a + .006)];
    parts.skin([rib(bottom), rib(top)], i % 5 ? '#868e90' : '#414b54', paint);
  }
}

// The maintenance track stands off the facade and returns under the lower lip.
function track(parts, a, r, bottom, top) {
  const point = (x, y, depth) => [(r + depth) * Math.sin(a) + x * Math.cos(a),
    y, (r + depth) * Math.cos(a) - x * Math.sin(a)];
  for (const x of [-.95, 0, .95]) {
    for (const depth of [.2, 1.1]) beam(parts, point(x, bottom, depth), point(x, top, depth), .085, rail, metal);
    beam(parts, point(x, bottom, 1.1), point(x, bottom + .25, -1.3), .1, frame);
    for (let y = bottom; y <= top; y += 2) beam(parts, point(x, y, 1.1), point(x, y, 0), .07, '#56616b');
  }
  for (let y = bottom; y <= top; y += 1) beam(parts, point(-.95, y, 1.1), point(.95, y, 1.1), .055, rail);
  parts.box([2.3, .28, 1.6], point(0, top, .55), frame, { turn: [0, a, 0] });
}

function railing(parts, r, y, posts = 40) {
  for (const lift of [.54, 1.05]) {
    const h = y + lift;
    turn(parts, [[r - .05, h - .05], [r, h], [r - .05, h + .05], [r - .1, h], [r - .05, h - .05]], rail, metal, posts);
  }
  for (let i = 0; i < posts; i++) {
    const a = tau * i / 40;
    beam(parts, radial(r - .05, y, a), radial(r - .05, y + 1.05, a), .06, rail, metal);
  }
}

function observatory(parts) {
  turn(parts, [[5.8, 94.6], [6, 95.5], [6.8, 96.9], [8.4, 97.25], [11, 97.8],
    [14.9, 98.65], [15.4, 99]], '#3e4246', { rough: .6 });
  band(parts, 6.35, 94.6, 95.65, 5.75);
  for (const r of [7, 8.3, 9.6, 10.9, 12.2, 13.5, 14.8]) {
    const y = 96.95 + .21 * (r - 7);
    turn(parts, [[r - .18, y], [r, y - .28], [r + .12, y + .12]], '#858687', metal);
  }
  band(parts, 15.4, 99, 100.2);
  windows(parts, 15.4, 100.2, 106, '#5f6f78');
  for (const [r, y] of [[15.4, 101.9], [15.4, 109], [13.2, 117.05], [13.2, 122.55]]) {
    turn(parts, [[r, y - .09], [r + .12, y], [r + .12, y + .09], [r, y + .1]], '#677279', paint);
  }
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
  track(parts, 3.34, 15.4, 98.55, 114.55);
  track(parts, 2.18, 13.2, 114.15, 127.15);
  band(parts, 13.78, 126.55, 126.94, 13.05);
  band(parts, 9.5, 126.9, 131.3, 8);
  band(parts, 9.92, 130.98, 131.34, 8.36);
  for (let i = 0; i < 24; i++) {
    const a = i * tau / 24;
    parts.box([1.65, .83, .18], radial(9.52, 129.9, a), '#545e62', { turn: [0, a, 0] });
    for (const y of [129.68, 129.97, 130.26]) {
      beam(parts, radial(9.65, y, a - .09), radial(9.65, y, a + .09), .06, frame);
    }
  }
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
  // The equipment column behind the lattice follows the paint breaks.
  const column = [[135.7, 4], [150.4, 2.83], [165, 2.83], [176.4, 2.64], [187.8, 2.51],
    [196.15, 2.05], [204.5, 1.52], [212.4, 1.34]];
  for (let i = 1; i < column.length; i++) {
    const [y, r] = column[i - 1], [end, radius] = column[i];
    turn(parts, [[r, y], [radius, end]], i % 2 ? '#a22029' : '#d5d5ce', paint, 12);
  }
  // Bottom, top, bottom width, top width, bays, lower and upper paint.
  const sections = [
    [135.7, 150.4, 9.5, 6.6, 6, red, red],
    [150.4, 165, 6.6, 6.6, 6, white, white],
    [165, 187.8, 6.6, 5.9, 9, red, white],
    [187.8, 204.5, 5.9, 3.6, 9, red, white],
    [204.5, 212.4, 3.6, 2.9, 5, red, red],
  ];
  const corner = (side, w, y) => [side % 4 < 2 ? w / 2 : -w / 2, y, (side + 1) % 4 < 2 ? w / 2 : -w / 2];
  for (const [bottom, top, w0, w1, count, lower, upper] of sections) {
    const node = (side, i) => corner(side, w0 + (w1 - w0) * i / count, bottom + (top - bottom) * i / count);
    for (let i = 0; i < count; i++) {
      const color = i < count / 2 ? lower : upper;
      const r = THREE.MathUtils.lerp(w0, w1, (i + .5) / count) * .021;
      // The red/white boundary crosses the middle X in a nine-bay section.
      const strut = (a, b) => {
        if (i + .5 !== count / 2) return beam(parts, a, b, r, color);
        const mid = a.map((v, k) => (v + b[k]) / 2);
        beam(parts, a, mid, r, lower);
        beam(parts, mid, b, r, upper);
      };
      for (let s = 0; s < 4; s++) {
        const a = node(s, i), b = node(s + 1, i), c = node(s, i + 1), d = node(s + 1, i + 1);
        strut(a, c);
        beam(parts, a, b, r, color);
        strut(a, d);
        strut(b, c);
        if (bottom === 135.7) {
          const mid = a.map((v, k) => (v + b[k]) / 2);
          const tip = [mid[0] * 1.58, mid[1], mid[2] * 1.58];
          beam(parts, mid, tip, .12, red);
          const end = sign => tip.map((v, k) => v + (a[k] - b[k]) * .28 * sign);
          beam(parts, end(-1), end(1), .095, '#bd6565');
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
  for (const [y, r, color] of [[140, 6.7, red], [165, 5.8, red], [187.8, 5, white], [204.5, 3.15, red]]) {
    turn(parts, [[r * .5, y - .48], [r, y - .2], [r, y + .22], [r * .5, y + .22]], color, paint, 24);
    railing(parts, r, y + .22, 16);
  }
  turn(parts, [[0, 212.4], [1.86, 212.55], [1.86, 222.75], [1.46, 223.5], [.2, 223.5]], white, paint, 16);
  for (let i = 0; i < 7; i++) {
    const y = 212.7 + i * 1.65;
    turn(parts, [[1.8, y], [1.96, y + .07], [1.96, y + .28], [1.8, y + .3]], '#626669', metal, 16);
  }
  for (const x of [-.5, .5]) beam(parts, [x, 223.5, 0], [x, 236, 0], .13, red);
  turn(parts, [[.25, 223.5], [.15, 231], [.075, height]], '#d9d9d6', metal, 16);
  turn(parts, [[.075, height - .65], [.34, height - .5], [.34, height - .2], [.01, height]], red, { glow: 6 }, 16);
}

// OSM way 238866254, archival views 08 and 09. Open truss, batched with the panorama tower.
export function drawRelay(parts, { point, baseY }, x, y, z) {
  const at = (i, h, r) => [point[0] - x + (i & 1 ? r : -r), baseY - y + h, point[1] - z + (i & 2 ? r : -r)];
  const levels = [6.4, 4.6, 3.4, 2.5, 1.85, 1.45, 1.15, .95, .8];
  for (let j = 0; j < 8; j++) {
    const tint = j % 2 ? red : white, h = j * 6;
    const lower = i => at(i, h, levels[j]), upper = i => at(i, h + 6, levels[j + 1]);
    for (let i = 0; i < 4; i++) {
      const next = i ^ (i === 0 || i === 3 ? 1 : 2);
      beam(parts, lower(i), upper(i), .22, tint);
      beam(parts, lower(i), upper(next), .105, tint);
      beam(parts, lower(next), upper(i), .105, tint);
      beam(parts, upper(i), upper(next), .16, tint);
    }
  }
  for (const h of [24, 36, 48]) {
    for (let i = 0; i < 4; i++) {
      const next = i ^ (i === 0 || i === 3 ? 1 : 2);
      beam(parts, at(i, h, 2.3), at(next, h, 2.3), .25, rail, metal);
      beam(parts, at(i, h, 2.3), at(i, h, .75), .15, rail, metal);
    }
  }
  beam(parts, at(0, 46, 0), at(0, 54, 0), .58, white);
  beam(parts, at(0, 54, 0), at(0, 60, 0), .36, red);
}

let body;
/** 탑 몸통은 어디에 세워도 같다. 로딩 때 먼 배경이 만든 것을 가까운 모형이 다시 쓴다. */
function towerBody() {
  if (body) return body;
  const parts = new Parts(), { flood } = shaft(parts);
  observatory(parts);
  mast(parts);
  body = { index: Uint32Array.from(parts.index), flood };
  for (const name of streams) body[name] = Float32Array.from(parts[name]);
  return body;
}
const streams = ['position', 'normal', 'color', 'finish'];

/** 광장, 몸통, 중계소를 이 순서로 한 도형에 잇는다. */
function joined(before, after) {
  const tower = towerBody(), geometry = new THREE.BufferGeometry();
  for (const name of streams) {
    const all = new Float32Array(before[name].length + tower[name].length + after[name].length);
    all.set(before[name]);
    all.set(tower[name], before[name].length);
    all.set(after[name], before[name].length + tower[name].length);
    geometry.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  const count = geometry.attributes.position.count, index = new (count > 65535 ? Uint32Array : Uint16Array)(before.index.length + tower.index.length + after.index.length);
  let at = 0, base = 0;
  for (const part of [before, tower, after]) {
    for (let i = 0; i < part.index.length; i++) index[at++] = part.index[i] + base;
    base += part.position.length / 3;
  }
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

export const namsanTowerMeshes = (...args) => drain(namsanTowerSteps(...args));

export function* namsanTowerSteps(group, plan, ground, detail) {
  const { x, z } = plan, y = plan.base ?? ground(x, z), parts = new Parts(), relay = new Parts();
  if (plan.item) yield* plazaSteps(parts, plan.item.ring.map(([px, pz]) => [px - x, pz - z]), (u, v) => ground(x + u, z + v) - y);
  if (plan.relay) drawRelay(relay, plan.relay, x, y, z);
  yield;
  const geometry = compactParts(joined(parts, relay)).translate(x, y, z), light = new Float32Array(geometry.attributes.position.count);
  light.set(towerBody().flood, parts.position.length / 3);
  const mesh = towerMesh(geometry, light, detail);
  group.add(mesh);
  return { top: y + height, material: mesh.material };
}

/** `light` 는 버텍스마다 밤 조명을 받는 정도다. */
function towerMesh(geometry, light, detail) {
  const mesh = new THREE.Mesh(geometry, partsMaterial('N Seoul Tower', detail, [1, -500, 0]));
  geometry.setAttribute('shaftLight', new THREE.BufferAttribute(light, 1));
  // Dusk and night share the window switch. Only the night profile has a blue key light.
  const night = { value: 0 }, compile = mesh.material.onBeforeCompile, key = mesh.material.customProgramCacheKey();
  mesh.material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.towerNight = night;
    // 가까운 셰이더와 멀어진 단계의 셰이더(wall-far.js farParts)는 마감을 담는 이름과 적는 자리가 다르다.
    shader.vertexShader = 'attribute float shaftLight; uniform float towerNight;\n' + (shader.vertexShader.includes('partFinish')
      ? shader.vertexShader.replace('#include <project_vertex>', 'partFinish.z += shaftLight * towerNight;\n#include <project_vertex>')
      : shader.vertexShader.replace('vPart = finish.xyz;', 'vPart = finish.xyz; vPart.z += shaftLight * towerNight;'));
  };
  // 단계가 있는 재질의 열쇠는 붙인 글을 담지 않는다(stage-paint.js). 다른 전용 모형의 셰이더를 받지 않게 가른다.
  mesh.material.customProgramCacheKey = () => key + '|tower';
  mesh.onBeforeRender = (_, scene) => {
    const sun = scene.children.find(child => child.isDirectionalLight);
    night.value = sun && sun.color.b > sun.color.r ? 1 : 0;
  };
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'N Seoul Tower';
  return mesh;
}

/** 탑과 같은 재질의 작은 도형. 탑이 있는 조각은 전투 중에 처음 서므로 로딩에서 이것으로 셰이더를 준비한다(street-rehearsal.js). */
export function towerStandIn(detail) {
  const parts = new Parts(), geometry = new THREE.BufferGeometry();
  beam(parts, [0, 0, 0], [0, 1, 0], 1, white);
  for (const name of streams) geometry.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(parts[name]), 3));
  return towerMesh(geometry.setIndex([...parts.index]), new Float32Array(parts.position.length / 3), detail);
}
