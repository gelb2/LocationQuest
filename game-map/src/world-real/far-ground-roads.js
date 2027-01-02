// 정본: [벽과 땅을 넘겨주는 원](../../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
// 원 밖의 먼 땅에 지은 조각의 길, 주차장, 물을 덧칠한다. 먼 땅의 그림은 한 화소가 18.75~37.5m 라 윤곽이 없다.
// 선 조각마다 길 그림 한 층을 배열 텍스처에 담는다. 도형과 드로우콜, 셰이더의 텍스처 읽기 수는 그대로다.
import * as THREE from 'three';
import laneColors from './lane-colors.json' with { type: 'json' };
import { roadTexels } from './plan-roads.js';

const across = 5, cellCount = across * across;

/** 가까운 길이 멀리서 내는 색을 먼 땅의 색으로 옮긴 값. 차도는 street-surface.js 의 넓은 길, 보도는 줄눈을 뺀 보도블록이다.
 * 주차장(lot)은 terrain-shader.js 의 아스팔트 바닥(아스팔트 × 2.6 × 1.1), 녹지 위의 보행로(trail)는 숲길의 다진 흙이다.
 * terrain-shader.js 가 곱하는 2.18 과 밝기의 끝 .40, 건물 사이에서 하늘이 가려 어두워지는 몫 .8 을 곱하고, 뒤에서 먼 땅에 곱하는 .62 × 결의 평균(.5715)으로 나눴다. */
export const farRoadColours = { carriage: [.217, .223, .235], walk: [.599, .553, .497], cycle: [2.7, 1.12, .92], lot: [.546, .561, .592], trail: [.640, .551, .409] };
/** 칠의 색은 흰 차선의 색이고, 노랑과 파랑 선도 멀리서는 같은 색이다. 보도처럼 하늘이 가리는 몫 .8 을 곱하고 .5715 로 나눴다(세션 판단, 화면에서 맞춘다). */
export const farPaintColour = new THREE.Color(laneColors.laneWhite).toArray().map(value => value * .8 / .5715);
/** 경계석은 보도보다 한 단계 밝고 반만 덮는다. */
export const farKerb = { tone: 1.2, share: .5 };
// 물가의 풀색. build_far_ground.py 의 --dry-only 가 땅에 잘못 칠한 물에 주는 색(토지 피복 30)이다.
export const farBankColour = new THREE.Color('#7f9150').toArray();
const glsl = values => `vec3(${values.map(value => value.toFixed(4)).join(', ')})`;

/** 조각의 길을 읽는 글. far-shaders.js 의 `builtAt` 뒤에 붙인다. 빈칸과 5 × 5 밖은 텍스처를 읽지 않는다. */
export const roadsAt = `
  uniform mediump sampler2DArray farRoads;
  uniform int farRoadCells;
  uniform int farRoadLayer[${cellCount}];
  // plan-roads.js 의 packRoads 가 담은 값. 사본이 없는 칸은 -1 이다. 기울기는 가지 밖에서 구해 넘긴다.
  vec4 farWays(vec2 at, vec2 stepAcross, vec2 stepDown) {
    vec2 place = (at - farCellCorner) / farCellSize;
    ivec2 cell = ivec2(floor(place));
    if (any(lessThan(cell, ivec2(0))) || any(greaterThan(cell, ivec2(${across - 1})))) return vec4(-1.);
    int index = cell.y * ${across} + cell.x;
    if (((farRoadCells >> index) & 1) == 0) return vec4(-1.);
    return textureGrad(farRoads, vec3(place - vec2(cell), float(farRoadLayer[index])), stepAcross, stepDown);
  }`;

/** 읽은 그림(`road`)을 차도·보도·자전거길의 몫, 주차장의 몫, 경계석의 몫, 칠의 몫으로 나누는 글. `farStride` 는 화소 하나가 건너뛰는 텍셀의 수다.
 * 눕은 화소일수록 경계를 넓혀 옅어지지 않게 하고, 경계석은 한 텍셀이 8화소보다 좁아지면 지운다. */
export const splitRoads = `
      float farRun = clamp(farStride * .125, 0., 1.);
      vec3 farWay = smoothstep(vec3(mix(.28, .1, farRun)), vec3(mix(.72, .7, farRun)), vec3(road.rg, max(road.b - road.r, 0.))) * farBare;
      float farLot = smoothstep(.5, .8, min(road.r, road.b)) * farBare;
      float farKerbing = smoothstep(.28, .42, road.r) * (1. - smoothstep(.5, .64, road.r)) * smoothstep(.15, .35, road.g) * (1. - farRun) * farBare;
      float farPainting = farWay.r * (1. - farLot) * road.a * smoothstep(.5, .9, road.r) * .8;`;

/** 맨 땅의 색 `diffuseColor` 에 덧칠할 것을 읽는 글. 물색을 뺀 뒤, 먼 땅의 결을 곱하기 전에 붙인다.
 * 사본이 있는 칸은 흐린 그림의 물 대신 측량 외곽선의 물(`farWet`)을 쓰고, 그림만 물색인 땅은 물가의 풀색으로 덮는다.
 * 길과 주차장은 녹지 위에도 칠한다. 화소 하나가 먼 땅 그림의 한 화소(18.75~37.5m)만큼 커지면 옅어진다. */
export const paintRoads = `
      vec2 farAcross = dFdx(farWorld), farDown = dFdy(farWorld);
      float farMetres = max(length(farAcross), length(farDown));
      float farStride = farMetres * float(textureSize(farRoads, 0).x) / farCellSize;
      float farSeen = 1. - smoothstep(18.75, 37.5, farMetres);
      vec4 road = vec4(-1.);
      if (farRinged && farRegion > -.5 && farRoadCells != 0 && farSeen > 0.) road = farWays(farWorld, farAcross / farCellSize, farDown / farCellSize);
      if (road.a >= 0.) {
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farBankColour)}, smoothstep(.35, .85, farWet) * farSeen);
        farWet = mix(farWet, smoothstep(.35, .65, road.a - road.r), farSeen);
      } else road = vec4(0.);
      float farGreen = smoothstep(.12, .25, (diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) / (diffuseColor.g + 1e-4));
      float farBare = (1. - farWet) * farSeen;
      ${splitRoads}`;
/** 읽은 것을 칠한다. 가까운 땅과 같이 자전거길, 보도, 차도의 차례이고 그 위에 주차장, 경계석, 칠이 선다. */
export const layRoads = `
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farRoadColours.carriage)} * ${glsl(farRoadColours.cycle)}, farWay.b * (1. - farWay.r));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(${glsl(farRoadColours.walk)}, ${glsl(farRoadColours.trail)}, farGreen), farWay.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farRoadColours.carriage)}, farWay.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farRoadColours.lot)}, farLot);
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farRoadColours.walk.map(value => value * farKerb.tone))}, farKerbing * ${farKerb.share.toFixed(2)});
      diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(farPaintColour)}, farPainting);`;

/** 칸을 제대로 쥐고 있는 조각의 사본. 떠났거나 칸을 넘겨준 조각이면 없다. */
function roadsOf(tile) {
  const { slot } = tile, copy = slot?.textures?.roads;
  return copy?.mark && slot.tile === tile && tile.state !== 'gone' && !tile.controller?.signal.aborted ? copy : undefined;
}

/** 먼 땅 하나가 갖는 길 그림. 층은 조각 칸의 수(`layers`)만큼이고, 한 번 담은 조각은 그 층에 남아 보는 지점이 옮겨 가도 다시 보내지 않는다.
 * 배열은 GPU 에만 둔다. 층마다의 모든 단계를 `renderer.copyTextureToTexture` 로 올린다(three 의 `layerUpdates` 는 가장 큰 단계만 올린다). */
export function farGroundRoads({ renderer, layers = 16, size = roadTexels, anisotropy = 1 } = {}) {
  const levels = Math.log2(size) + 1;
  const texture = new THREE.DataArrayTexture(null, size, size, layers);
  // 두 바이트 형식의 알파 네 비트가 칠의 몫이다. RGB5_A1 은 알파가 한 비트라 담지 못하고 RGBA8 은 두 배다.
  Object.assign(texture, { format: THREE.RGBAFormat, type: THREE.UnsignedShort4444Type, colorSpace: THREE.NoColorSpace, generateMipmaps: false, unpackAlignment: 2,
    magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: Math.min(4, anisotropy),
    // three 는 단계의 수만큼 자리를 잡는다. 올릴 픽셀은 여기에 두지 않는다.
    mipmaps: Array.from({ length: levels }, () => ({})) });
  texture.source.dataReady = false;
  texture.needsUpdate = true;
  renderer?.initTexture(texture);
  // 올릴 때마다 단계의 배열만 바꿔 끼우는 원본 하나.
  const source = new THREE.DataTexture(null, 1, 1), spot = new THREE.Vector3();
  const uniforms = { farRoads: { value: texture }, farRoadCells: { value: 0 }, farRoadLayer: { value: new Array(cellCount).fill(0) } };
  // 층마다 담긴 사본의 번호(plan-roads.js `mark`, 0 이면 비었다)와 마지막으로 읽은 장.
  const marks = new Float64Array(layers), used = new Float64Array(layers), wanted = new Array(cellCount);
  let frame = 0;

  function send(layer, copy) {
    spot.set(0, 0, layer);
    for (let level = 0, width = size; level < levels; level++, width /= 2) {
      const image = source.image;
      image.data = copy.levels[level];
      image.width = image.height = width;
      renderer.copyTextureToTexture(source, texture, null, spot, 0, level);
    }
    source.image.data = null;
  }

  return {
    uniforms,
    /** 선 조각의 길을 층에 맞춘다. `cells` 와 `corner` 는 먼 땅이 받은 5 × 5 비트와 그 북서쪽 모서리다. 한 장에 한 층만 올리고, 모든 단계를 담은 칸만 셰이더에 알린다. */
    follow(tiles, cells, corner, tileSize, ringed) {
      uniforms.farRoadCells.value = 0;
      if (!ringed || !cells || !tiles || !renderer) return;
      frame++;
      wanted.fill(undefined);
      let held = 0;
      for (const tile of tiles.values()) {
        const copy = roadsOf(tile);
        if (!copy || copy.size !== size) continue;
        const column = Math.floor((tile.offset[0] - corner[0]) / tileSize), row = Math.floor((tile.offset[1] - corner[1]) / tileSize);
        if (column < 0 || row < 0 || column >= across || row >= across) continue;
        const index = row * across + column;
        if (!(cells & 1 << index)) continue;
        const layer = marks.indexOf(copy.mark);
        if (layer < 0) { wanted[index] = copy; continue; }
        used[layer] = frame;
        uniforms.farRoadLayer.value[index] = layer;
        held |= 1 << index;
      }
      const index = wanted.findIndex(Boolean);
      if (index >= 0) {
        // 이번 장에 읽지 않는 층 가운데 가장 오래 읽지 않은 것.
        let free = -1;
        for (let layer = 0; layer < layers; layer++) if (used[layer] !== frame && (free < 0 || used[layer] < used[free])) free = layer;
        if (free >= 0) {
          send(free, wanted[index]);
          marks[free] = wanted[index].mark;
          used[free] = frame;
          uniforms.farRoadLayer.value[index] = free;
          held |= 1 << index;
        }
      }
      uniforms.farRoadCells.value = held;
    },
    dispose() { uniforms.farRoadCells.value = 0; texture.dispose(); },
  };
}
