// 정본: [벽과 땅을 넘겨주는 원](../../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 원 밖의 먼 땅에 지은 조각의 길을 덧칠한다. 먼 땅의 그림은 한 화소가 18.75~37.5m 라 길의 윤곽이 없다.
// 보는 지점 둘레 5 × 5 칸의 길을 배열 텍스처 하나에 담는다. 도형과 드로우콜, 셰이더의 수는 그대로다.
import * as THREE from 'three';
import { roadTexels } from './plan-roads.js';

const across = 5, layers = across * across, layerSize = roadTexels * roadTexels;
/** 한 장에 옮겨 담는 층. 원이 처음 서는 장에 열 층을 한꺼번에 보내지 않는다. */
const atOnce = 2;
const wrap = value => (value % across + across) % across;

/** 가까운 길이 멀리서 내는 색을 먼 땅의 색으로 옮긴 값. 차도는 street-surface.js 의 넓은 길, 보도는 줄눈을 뺀 보도블록이다.
 * terrain-shader.js 가 곱하는 2.18 과 밝기의 끝 .40, 건물 사이에서 하늘이 가려 어두워지는 몫 .8 을 곱하고, 뒤에서 먼 땅에 곱하는 .62 × 결의 평균(.5715)으로 나눴다. */
export const farRoadColours = { carriage: [.217, .223, .235], walk: [.599, .553, .497], cycle: [2.7, 1.12, .92] };
const glsl = values => `vec3(${values.map(value => value.toFixed(4)).join(', ')})`;

/** 조각의 길을 읽는 글. far-shaders.js 의 `builtAt` 뒤에 붙인다. 빈칸과 5 × 5 밖은 텍스처를 읽지 않는다. */
export const roadsAt = `
  uniform mediump sampler2DArray farRoads;
  uniform int farRoadCells;
  uniform ivec2 farRoadTurn;
  // 차도, 보도, 자전거길이 덮은 몫. 단계가 하나인 그림이라 기울기 없이 읽는다.
  vec3 farWays(vec2 at) {
    vec2 place = (at - farCellCorner) / farCellSize;
    ivec2 cell = ivec2(floor(place));
    if (any(lessThan(cell, ivec2(0))) || any(greaterThan(cell, ivec2(${across - 1})))) return vec3(0.);
    if (((farRoadCells >> (cell.y * ${across} + cell.x)) & 1) == 0) return vec3(0.);
    ivec2 seat = (cell + farRoadTurn) % ${across};
    return smoothstep(vec3(.1), vec3(.7), textureLod(farRoads, vec3(place - vec2(cell), float(seat.y * ${across} + seat.x)), 0.).rgb);
  }`;

/** 맨 땅의 색 `diffuseColor` 에 길을 덧칠하는 글. 물색을 뺀 뒤, 먼 땅의 결을 곱하기 전에 붙인다.
 * 녹지와 물은 그대로 둔다. 화소 하나가 여러 텍셀을 건너뛰는 눕은 자리에서는 옅어져 어른거리지 않는다. */
export const paintRoads = `
      float farStride = max(length(dFdx(farWorld)), length(dFdy(farWorld))) * ${roadTexels.toFixed(1)} / farCellSize;
      float farBare = (1. - farWet) * (1. - smoothstep(.12, .25, (diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) / (diffuseColor.g + 1e-4))) * (1. - smoothstep(2., 6., farStride));
      vec3 farWay = vec3(0.);
      if (farRinged && farRegion > -.5 && farRoadCells != 0 && farBare > 0.) farWay = farWays(farWorld) * farBare;`;
/** 읽은 길을 칠한다. 가까운 땅과 같이 자전거길, 보도, 차도의 차례다. */
export const layRoads = `
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farRoadColours.carriage)} * ${glsl(farRoadColours.cycle)}, farWay.b * (1. - farWay.r));
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farRoadColours.walk)}, farWay.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farRoadColours.carriage)}, farWay.r);`;

/** 칸을 제대로 쥐고 있는 조각의 사본. 떠났거나 칸을 넘겨준 조각이면 없다. */
function roadsOf(tile) {
  const { slot } = tile, copy = slot?.textures?.roads;
  return copy?.mark && slot.tile === tile && tile.state !== 'gone' && !tile.controller?.signal.aborted ? copy : undefined;
}

/** 먼 땅 하나가 갖는 길 그림. 층의 번호는 세계의 칸을 가로세로 5로 나눈 나머지라, 보는 지점이 옮겨 가도 남아 있는 칸은 다시 보내지 않는다. */
export function farGroundRoads() {
  const texture = new THREE.DataArrayTexture(new Uint16Array(layerSize * layers), roadTexels, roadTexels, layers);
  // three 가 층 하나의 크기를 셀 수 있는 두 바이트 형식이다. 밉맵 없이 층마다 128KiB, 모두 3.3MB 다.
  Object.assign(texture, { format: THREE.RGBAFormat, type: THREE.UnsignedShort5551Type, colorSpace: THREE.NoColorSpace, generateMipmaps: false, unpackAlignment: 2,
    magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  const uniforms = { farRoads: { value: texture }, farRoadCells: { value: 0 }, farRoadTurn: { value: new THREE.Vector2() } };
  // 층마다 담긴 사본의 번호(plan-roads.js `mark`). 0 이면 비었다.
  const marks = new Float64Array(layers), origin = { x: 0, z: 0, size: 0 };
  return {
    uniforms,
    /** 선 조각의 길을 층에 맞춘다. `cells` 와 `corner` 는 먼 땅이 받은 5 × 5 비트와 그 북서쪽 모서리다. 바뀐 층만 옮겨 담고, 다 담은 칸만 셰이더에 알린다. */
    follow(tiles, cells, corner, size, ringed) {
      uniforms.farRoadCells.value = 0;
      if (!ringed || !cells || !tiles) return;
      // 조각의 격자는 원점에 맞춰져 있지 않다. 처음 받은 모서리에서 칸을 센다.
      if (origin.size !== size) { origin.x = corner[0]; origin.z = corner[1]; origin.size = size; marks.fill(0); }
      const east = wrap(Math.round((corner[0] - origin.x) / size)), south = wrap(Math.round((corner[1] - origin.z) / size));
      uniforms.farRoadTurn.value.set(east, south);
      let held = 0, moved = 0;
      for (const tile of tiles.values()) {
        const copy = roadsOf(tile);
        if (!copy) continue;
        const column = Math.floor((tile.offset[0] - corner[0]) / size), row = Math.floor((tile.offset[1] - corner[1]) / size);
        if (column < 0 || row < 0 || column >= across || row >= across) continue;
        const bit = 1 << row * across + column;
        if (!(cells & bit)) continue;
        const layer = (row + south) % across * across + (column + east) % across;
        if (marks[layer] !== copy.mark) {
          if (moved === atOnce) continue;
          moved++;
          texture.image.data.set(copy.texels, layer * layerSize);
          texture.addLayerUpdate(layer);
          texture.needsUpdate = true;
          marks[layer] = copy.mark;
        }
        held |= bit;
      }
      uniforms.farRoadCells.value = held;
    },
    dispose() { uniforms.farRoadCells.value = 0; texture.dispose(); },
  };
}
