// 정본: [담장과 옹벽](../../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽)
import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { hashId } from '../mapped/spatial.js';
import { box } from './detail-range/boxes.js';
import { GeometryBatch } from './geometry.js';
import { drain } from './steps.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';

const step = 4, capHeight = .09;
// The stone on top is this part of the wall's height in the shared model. It makes 9 cm on a garden wall as it stands, and the shader sets 9 cm on every other.
const capShare = capHeight / 2.15;

// 먼 담장은 벽과 갓돌 두 상자, 더 멀면 벽 하나다. 벽의 색은 콘크리트 사진에 곱하는 값이라 사진의 평균색을 상자에 적는다.
const concrete = '#8b826e', plain = { paint: true, rough: .85 };
const wallFar = { middle: true, lod: [box([1, 1, .22], [.5, .5, 0], concrete, plain), box([1, capShare, .34], [.5, 1 + capShare / 2, 0], concrete, plain)], impostor: [box([1, 1 + capShare, .25], [.5, (1 + capShare) / 2, 0], concrete, plain)] };
const rockFar = { lod: [], impostor: [box([1.02, 1, 1.02], [0, 0, 0], '#ffffff', { paint: true, rough: .92, taper: [.7, .7] })] };

/** One length of wall, shared by every one of a tile: a metre long, a metre high, 22 cm thick, with a stone 34 cm wide on top.
 * The face under the stone is left out, for nobody sees it. 18 triangles. */
function wallModel() {
  const batch = new GeometryBatch(), unit = wallFrame([0, 0], [1, 0]), underStone = { triangle: (...corners) => { if (faces++ < 8) batch.triangle(...corners); } };
  let faces = 0;
  relief(underStone, unit, 0, 1, 0, 1, -.11, .11);
  relief(batch, unit, 0, 1, 1, 1 + capShare, -.17, .17);
  return batch.mesh().geometry;
}

/** Garden walls and retaining walls in one material. The colour of each length names its kind, and the kind its roughness. */
function wallMaterial(garden, concrete) {
  const { map, normalMap, roughnessMap } = garden;
  const material = new THREE.MeshStandardMaterial({ name: 'Street walls', map, normalMap, roughnessMap, roughness: 1, shadowSide: THREE.FrontSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { gardenColor: { value: garden.color }, wallRough: { value: new THREE.Vector2(garden.roughness, concrete.roughness) } });
    shader.vertexShader = 'uniform vec3 gardenColor; uniform vec2 wallRough; varying float wallRoughness;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float wallLong = length(instanceMatrix[0].xyz), wallHigh = length(instanceMatrix[1].xyz);
        if (position.y > 1.01) transformed.y = 1. + ${capHeight} / wallHigh;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        wallRoughness = distance(instanceColor, gardenColor) < .01 ? wallRough.x : wallRough.y;`)
      // The concrete picture keeps its scale of five metres a side on every length, however long and high it is.
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec2 wallAt = abs(normal.y) > .5 ? (instanceMatrix * vec4(transformed, 1.)).xz / 10.
          : vec2(uv.x * (abs(normal.x) > .5 ? 1. : wallLong), position.y > 1.01 ? ${capHeight} / 5. : uv.y * wallHigh);
        vMapUv = vNormalMapUv = vRoughnessMapUv = wallAt;`);
    shader.fragmentShader = 'varying float wallRoughness;\n' + shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= wallRoughness;');
  };
  material.customProgramCacheKey = () => 'street-walls';
  return material;
}

// 선 하나의 일은 생성 함수 밖의 보통 함수로 둔다. 마디마다의 바닥·꼭대기와 점은 같은 자리를 다시 쓴다.
let joints = new Float64Array(128);
const probe = [0, 0];
const point = (a, b, part) => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
function openPiece(a, b, piece, count, taken, sunk) {
  if (sunk) {
    const from = piece / count, to = (piece + 1) / count, dx = b[0] - a[0], dz = b[1] - a[1];
    if (sunk(a[0] + dx * from, a[1] + dz * from, a[0] + dx * to, a[1] + dz * to)) return false;
  }
  const part = (piece + .5) / count;
  probe[0] = a[0] + (b[0] - a[0]) * part; probe[1] = a[1] + (b[1] - a[1]) * part;
  return !taken(probe);
}
/** `first` 와 `to` 사이의 마디가 3cm 안에서 곧게 이어지는지. */
function straight(first, to) {
  for (let joint = first + 1; joint < to; joint++) for (let side = 0; side < 2; side++) {
    if (Math.abs(joints[first * 2 + side] + (joints[to * 2 + side] - joints[first * 2 + side]) * (joint - first) / (to - first) - joints[joint * 2 + side]) > .03) return false;
  }
  return true;
}
function slopedRuns(lengths, a, b, length, count, role, heightM, barrier, ground, taken, sunk) {
  // Foot and top at every joint of the line, each from the ground under it, so a length goes on where the last one stopped.
  // Lengths over ground that runs on within 3 cm are one, so no joint stands where nobody could see it.
  const line = wallFrame(a, b);
  if (joints.length < (count + 1) * 2) joints = new Float64Array((count + 1) * 4);
  for (let joint = 0; joint <= count; joint++) {
    const along = length * joint / count;
    const left = ground(line.x(along, -1.6), line.z(along, -1.6)), middle = ground(line.x(along, 0), line.z(along, 0)), right = ground(line.x(along, 1.6), line.z(along, 1.6));
    const least = Math.min(left, middle, right);
    joints[joint * 2] = least - .4;
    joints[joint * 2 + 1] = barrier ? least + .82 : role === 'garden_wall' ? least + 1.75 : Math.max(left, middle, right) + Math.min(1.1, heightM ?? .8);
  }
  for (let first = 0; first < count;) {
    if (!openPiece(a, b, first, count, taken, sunk)) { first++; continue; }
    let last = first + 1;
    while (last < count && (last + 1 - first) * length / count < 30 && openPiece(a, b, last, count, taken, sunk) && straight(first, last + 1)) last++;
    let high = -Infinity;
    for (let joint = first; joint <= last; joint++) high = Math.max(high, joints[joint * 2 + 1] - joints[joint * 2]);
    const from = joints[first * 2 + 1], to = joints[last * 2 + 1];
    lengths.push([point(a, b, first / count), b, length * (last - first) / count, from - high, from, !barrier && role === 'garden_wall', to - from]);
    first = last;
  }
}
function levelPieces(lengths, a, b, count, role, heightM, barrier, ground, taken, sunk) {
  for (let piece = 0; piece < count; piece++) {
    if (!openPiece(a, b, piece, count, taken, sunk)) continue;
    const from = point(a, b, piece / count), wall = wallFrame(from, point(a, b, (piece + 1) / count));
    const middle = wall.length / 2, x = wall.x(middle, 0), z = wall.z(middle, 0);
    // A retaining wall stands against the higher side of the ground it holds.
    const left = ground(wall.x(middle, -1.6), wall.z(middle, -1.6)), right = ground(wall.x(middle, 1.6), wall.z(middle, 1.6));
    const low = Math.min(left, right, ground(x, z)), top = barrier ? low + .82 : role === 'garden_wall' ? low + 1.75 : Math.max(left, right) + Math.min(1.1, heightM ?? .8);
    lengths.push([from, b, wall.length, low - .4, top, !barrier && role === 'garden_wall', 0]);
  }
}

export const assembleWalls = (...args) => drain(wallSteps(...args));

/** Garden and retaining walls, and the stones along the low bank, where the city records their lines. `roadSurfaces` are the tile's streets.
 * With `sloped` the foot and the top of each length run with the ground, as the walls of Seoul's hillside lanes do; without it each length stands level and the wall steps.
 * A garden or retaining wall wholly inside the water of `sunk` (mapped/water-walls.js) is not drawn.
 * With `stonesAt` a bank stone lies only where it says so, by the water (Seoul).
 * Every wall of the call is one mesh, so a tile that calls it once pays one draw call (two with its shadow) however many walls it has. */
export function* wallSteps(group, rows, ground, roadSurfaces, { garden, concrete, sloped = false, sunk, stonesAt }, taken) {
  const carriageway = areaIndex(roadSurfaces.filter(shape => shape.role !== 'sidewalk'));
  yield;
  const lengths = [], rocks = [];
  let made = 0;
  for (const { id, role, path, heightM } of rows) {
    for (let index = 1; index < path.length; index++) {
      const [a, b] = [path[index - 1], path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < .3) continue;
      // 비탈의 벽은 1.5m마다 땅의 높이를 세 번 묻는다. 진입로가 겹친 곳은 한 번 묻는 데 1µs가 넘는다.
      if ((made += sloped ? 1 + Math.ceil(length / step) : 1) > 90) { made = 0; yield; }
      if (role === 'revetment') {
        for (let at = .5; at < length; at += 1.25) {
          const seed = hashId(id + index + ':' + at), side = (seed % 100 / 100 - .5) * 1.7;
          const x = a[0] + (b[0] - a[0]) * at / length + (b[1] - a[1]) / length * side, z = a[1] + (b[1] - a[1]) * at / length - (b[0] - a[0]) / length * side;
          // They lie at the foot of the bank, not on a street above it.
          const y = ground(x, z);
          if ((!stonesAt || stonesAt(x, z)) && y - Math.min(ground(x - 2.5, z), ground(x + 2.5, z), ground(x, z - 2.5), ground(x, z + 2.5)) < 1.6) rocks.push([x, y, z, seed]);
        }
        continue;
      }
      // Any line recorded in the middle of a street, a median or a fence too, is the barrier between its lanes.
      const barrier = carriageway((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), count = Math.ceil(length / step);
      if (!barrier && role !== 'garden_wall' && role !== 'retaining_wall') continue;
      // The barrier of a carriageway stands on its road, on a bridge too; only the walls of the land are tested against the water.
      const drowned = barrier ? undefined : sunk;
      if (sloped) slopedRuns(lengths, a, b, length, count, role, heightM, barrier, ground, taken, drowned);
      else levelPieces(lengths, a, b, count, role, heightM, barrier, ground, taken, drowned);
    }
  }
  if (lengths.length) {
    yield;
    const mesh = new THREE.InstancedMesh(wallModel(), wallMaterial(garden, concrete), lengths.length), place = new THREE.Matrix4();
    const stand = (index, end) => { for (; index < end; index++) {
      const [[x, z], [toX, toZ], length, foot, top, plain, rise] = lengths[index];
      const away = Math.hypot(toX - x, toZ - z), dx = (toX - x) / away, dz = (toZ - z) / away, high = top - foot;
      mesh.setMatrixAt(index, place.set(dx * length, 0, -dz, x, rise, high, 0, foot, dz * length, 0, dx, z, 0, 0, 0, 1));
      mesh.setColorAt(index, plain ? garden.color : concrete.color);
    } };
    for (let from = 0; from < lengths.length; from += 1500) { stand(from, Math.min(lengths.length, from + 1500)); yield; }
    mesh.name = 'Street walls';
    mesh.userData.far = wallFar;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (!rocks.length) return;
  const stone = new THREE.DodecahedronGeometry(.62, 0), mesh = new THREE.InstancedMesh(stone, new THREE.MeshStandardMaterial({ name: 'Bank stones', roughness: .92 }), rocks.length);
  const model = new THREE.Object3D(), tint = new THREE.Color();
  const lay = ([x, y, z, seed], index) => {
    const size = .62 + (seed >>> 8) % 60 / 100;
    model.position.set(x, y + .05, z);
    model.rotation.set(seed % 7, seed % 11, seed % 5);
    model.scale.set(size * 1.25, size * .72, size);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
    mesh.setColorAt(index, tint.set(['#8d8b84', '#a19d92', '#77776f', '#918775'][seed % 4]));
  };
  for (const [index, rock] of rocks.entries()) { lay(rock, index); if (index % 1000 === 999) yield; }
  mesh.name = 'Bank stones';
  mesh.userData.far = rockFar;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
