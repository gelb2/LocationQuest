// 정본: [담장과 옹벽](../../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽)
import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch } from './geometry.js';
import { drain } from './steps.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';

const step = 4, capHeight = .09;
// The stone on top is this part of the wall's height in the shared model. It makes 9 cm on a garden wall as it stands, and the shader sets 9 cm on every other.
const capShare = capHeight / 2.15;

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

export const assembleWalls = (...args) => drain(wallSteps(...args));

/** Garden and retaining walls, and the stones along the low bank, where the city records their lines. `roadSurfaces` are the tile's streets.
 * With `sloped` the foot and the top of each length run with the ground, as the walls of Seoul's hillside lanes do; without it each length stands level and the wall steps.
 * Every wall of the call is one mesh, so a tile that calls it once pays one draw call (two with its shadow) however many walls it has. */
export function* wallSteps(group, rows, ground, roadSurfaces, { garden, concrete, sloped = false }, taken) {
  const carriageway = areaIndex(roadSurfaces.filter(shape => shape.role !== 'sidewalk'));
  const lengths = [], rocks = [];
  let made = 0;
  for (const { id, role, path, heightM } of rows) {
    for (let index = 1; index < path.length; index++) {
      const [a, b] = [path[index - 1], path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < .3) continue;
      if (++made % 250 === 0) yield;
      if (role === 'revetment') {
        for (let at = .5; at < length; at += 1.25) {
          const seed = hashId(id + index + ':' + at), side = (seed % 100 / 100 - .5) * 1.7;
          const x = a[0] + (b[0] - a[0]) * at / length + (b[1] - a[1]) / length * side, z = a[1] + (b[1] - a[1]) * at / length - (b[0] - a[0]) / length * side;
          // They lie at the foot of the bank, not on a street above it.
          const y = ground(x, z);
          if (y - Math.min(ground(x - 2.5, z), ground(x + 2.5, z), ground(x, z - 2.5), ground(x, z + 2.5)) < 1.6) rocks.push([x, y, z, seed]);
        }
        continue;
      }
      // Any line recorded in the middle of a street, a median or a fence too, is the barrier between its lanes.
      const barrier = carriageway((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), count = Math.ceil(length / step);
      if (!barrier && role !== 'garden_wall' && role !== 'retaining_wall') continue;
      const at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
      for (let piece = 0; piece < count; piece++) {
        const from = at(piece / count), wall = wallFrame(from, at((piece + 1) / count)), [x, , z] = wall.at(wall.length / 2, 0);
        if (taken([x, z])) continue;
        // A retaining wall stands against the higher side of the ground it holds.
        const across = [-1.6, 1.6].map(reach => wall.at(wall.length / 2, 0, reach)).map(([px, , pz]) => ground(px, pz));
        const low = Math.min(...across, ground(x, z)), top = barrier ? low + .82 : role === 'garden_wall' ? low + 1.75 : Math.max(...across) + Math.min(1.1, heightM ?? .8);
        if (sloped) {
          // The two ends of the length, each with its own ground, so the next one goes on where this one stops.
          const ends = [0, wall.length].map(along => {
            const under = [-1.6, 0, 1.6].map(reach => { const [px, , pz] = wall.at(along, 0, reach); return ground(px, pz); }), least = Math.min(...under);
            return [least - .4, barrier ? least + .82 : role === 'garden_wall' ? least + 1.75 : Math.max(...under) + Math.min(1.1, heightM ?? .8)];
          });
          const high = Math.max(...ends.map(([foot, head]) => head - foot)), head = ends.map(end => end[1]);
          lengths.push([from, b, wall.length, head[0] - high, head[0], !barrier && role === 'garden_wall', head[1] - head[0]]);
          continue;
        }
        lengths.push([from, b, wall.length, low - .4, top, !barrier && role === 'garden_wall', 0]);
      }
    }
  }
  if (lengths.length) {
    yield;
    const mesh = new THREE.InstancedMesh(wallModel(), wallMaterial(garden, concrete), lengths.length), place = new THREE.Matrix4();
    lengths.forEach(([[x, z], [toX, toZ], length, foot, top, plain, rise], index) => {
      const away = Math.hypot(toX - x, toZ - z), dx = (toX - x) / away, dz = (toZ - z) / away, high = top - foot;
      mesh.setMatrixAt(index, place.set(dx * length, 0, -dz, x, rise, high, 0, foot, dz * length, 0, dx, z, 0, 0, 0, 1));
      mesh.setColorAt(index, plain ? garden.color : concrete.color);
    });
    mesh.name = 'Street walls';
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (!rocks.length) return;
  const stone = new THREE.DodecahedronGeometry(.62, 0), mesh = new THREE.InstancedMesh(stone, new THREE.MeshStandardMaterial({ name: 'Bank stones', roughness: .92 }), rocks.length);
  const model = new THREE.Object3D(), tint = new THREE.Color();
  rocks.forEach(([x, y, z, seed], index) => {
    const size = .62 + (seed >>> 8) % 60 / 100;
    model.position.set(x, y + .05, z);
    model.rotation.set(seed % 7, seed % 11, seed % 5);
    model.scale.set(size * 1.25, size * .72, size);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
    mesh.setColorAt(index, tint.set(['#8d8b84', '#a19d92', '#77776f', '#918775'][seed % 4]));
  });
  mesh.name = 'Bank stones';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
