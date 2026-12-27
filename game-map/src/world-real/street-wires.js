// 정본: [전선](../../../design/RENDERING-STRATEGY-CANON.md#전선)
// 전신주의 전선과 전차선. 가까이는 멀수록 옅은 선으로, 그 밖은 가닥과 토막을 줄인 불투명한 선으로 그린다. 둘 다 1화소 폭이다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, hold } from '../shared/draw-rules.js';
import { screenDither } from './lod.js';

const rules = drawRules();
/** 자세한 선이 끝나는 거리, 임포스터가 서는 거리, 그리는 끝(m). 전투와 일반모드, 모든 기기가 같다. */
const near = rules.wire.lod.m[0], far = rules.wire.impostor.m, end = rules.wire.end.m;
const passing = `smoothstep(${(far * (1 - hold)).toFixed(2)}, ${(far * (1 + hold)).toFixed(2)}, wireAway)`, leaving = `smoothstep(${(end * (1 - hold)).toFixed(2)}, ${end.toFixed(2)}, wireAway)`;

/** 이웃한 64m 칸이 배열에서도 가깝게 놓이는 번호(모턴 순서). 보낼 구간이 짧아진다. */
function cellKey([x, z]) {
  const a = Math.floor(x / rules.reach.cell) + 512, b = Math.floor(z / rules.reach.cell) + 512;
  let key = 0;
  for (let bit = 0; bit < 10; bit++) key += ((a >> bit & 1) + (b >> bit & 1) * 2) * 4 ** bit;
  return key;
}

const sight = new THREE.Frustum(), lens = new THREE.Matrix4(), box = new THREE.Box3();
/** 이 카메라에 드는 칸의 첫 꼭짓점부터 마지막까지만 보내게 한다. `level` 은 0이 자세한 선, 1이 임포스터다. */
function choose(geometry, cells, level, camera, { elements: place }) {
  const { elements: e } = camera.matrixWorld, x = place[12], y = place[13], z = place[14], from = level ? far * (1 - hold) : 0, to = level ? end : near * (1 + hold);
  let first = Infinity, last = 0;
  sight.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  // 직교로 내려다보는 지도에는 전선을 그리지 않는다.
  if (camera.isPerspectiveCamera) for (const cell of cells) {
    const low = cell.low, high = cell.high, x0 = low.x + x - e[12], x1 = high.x + x - e[12], y0 = low.y + y - e[13], y1 = high.y + y - e[13], z0 = low.z + z - e[14], z1 = high.z + z - e[14];
    if (Math.hypot(Math.max(0, x0, -x1), Math.max(0, y0, -y1), Math.max(0, z0, -z1)) >= to) continue;
    if (Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1), Math.max(-z0, z1)) <= from) continue;
    box.min.set(low.x + x, low.y + y, low.z + z); box.max.set(high.x + x, high.y + y, high.z + z);
    if (!sight.intersectsBox(box) || coveredByBuildings(camera, box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z)) continue;
    first = Math.min(first, cell.from[level]); last = Math.max(last, cell.to[level]);
  }
  geometry.setDrawRange(last ? first : 0, last ? last - first : 0);
}

function lineMaterial(level, { name, color, opacity, fade }) {
  const material = new THREE.LineBasicMaterial(level ? { name: 'Impostor wire', color } : { name, color, transparent: true, depthWrite: false });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float wireAway;\n' + shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nwireAway = isOrthographic ? 1e3 : length(mvPosition.xyz);');
    // 두 벌은 바뀌는 거리에서 화면의 같은 점을 서로 반대로 고른다. 끝에서는 점묘로 사라진다.
    shader.fragmentShader = `varying float wireAway;\n${screenDither}\n` + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + (level
      ? `if (screenDither() >= ${passing} || screenDither() < ${leaving}) discard;`
      : `if (screenDither() < ${passing}) discard;\ngl_FragColor.a *= ${opacity} * (1. - smoothstep(${fade[0]}., ${fade[1]}., wireAway));`));
  };
  material.customProgramCacheKey = () => level ? 'impostor-wire' : `wires-${opacity}-${fade}`;
  return material;
}

/** `strings` 는 두 지점 사이의 선 한 다발이다: `at` 은 놓인 자리 [x, z], `near` 와 `far` 는 자세한 선과 임포스터의 토막(x, y, z 여섯 값씩), `ends` 는 걸린 전신주 둘.
 * `mark(geometry, 다발의 구간)` 은 전투에서 자를 자리를 적는다. */
export function hangWires(group, strings, { layer = 0, mark, ...look }) {
  if (!strings.length) return;
  const levels = [0, 1].map(() => ({ positions: [], runs: [] })), cells = [], spot = new THREE.Vector3();
  let last;
  for (const { key, near, far, ends } of strings.map((string, index) => ({ ...string, index, key: cellKey(string.at) })).sort((a, b) => a.key - b.key || a.index - b.index)) {
    if (key !== last) cells.push({ low: new THREE.Vector3(Infinity, Infinity, Infinity), high: new THREE.Vector3(-Infinity, -Infinity, -Infinity), from: levels.map(({ positions }) => positions.length / 3), to: [0, 0] });
    last = key;
    const cell = cells.at(-1);
    for (const [level, lines] of [near, far].entries()) {
      const { positions, runs } = levels[level];
      runs.push({ ends, start: positions.length / 3, count: lines.length / 3 });
      for (let i = 0; i < lines.length; i += 3) { cell.low.min(spot.fromArray(lines, i)); cell.high.max(spot); positions.push(lines[i], lines[i + 1], lines[i + 2]); }
      cell.to[level] = positions.length / 3;
    }
  }
  for (const [level, { positions, runs }] of levels.entries()) {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)), mesh = new THREE.LineSegments(geometry, lineMaterial(level, look));
    mark?.(geometry, runs);
    mesh.name = level ? 'Impostor wire' : look.name;
    mesh.layers.set(layer);
    mesh.onBeforeRender = (renderer, scene, camera) => {
      // 로딩에서 한 번 그려 보는 카메라에는 그대로 보낸다.
      if (!camera.userData.flightPreparation) choose(geometry, cells, level, camera, mesh.matrixWorld);
    };
    group.add(mesh);
  }
}
