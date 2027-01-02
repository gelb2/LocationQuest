// 정본: [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 먼 산줄기의 재질 둘. 화소는 먼 땅의 그림을 한 번 읽어 꼭짓점에서 구한 빛을 곱한다.
import * as THREE from 'three';
import { touch } from './picture-size.js';
import { drawnNearer, heightAt, sink } from './far-shaders.js';

/** 마루를 찾는 걸음. 줄과 줄 사이를 이만큼 나눠 본다. */
export const looks = 13;
/** 산의 땅빛은 먼 땅의 그림보다 이만큼 어둡다. */
const shade = .62;

const lit = `
  #define FRAME_SURFACE
  #include <common>
  #include <lights_pars_begin>
  #ifdef USE_ENVMAP
    uniform samplerCube envMap;
    uniform mat3 envMapRotation;
    uniform float envMapIntensity;
  #endif
  uniform vec2 farCorner;
  uniform float farSpan;
  varying vec2 ridgeAt;
  varying vec3 ridgeLight, ridgeShine;
  ${heightAt}
  // 자료의 끝 1.5km 안에서는 땅을 평지로 낮춰, 산줄기의 끝이 지평선 아래 안개에 묻힌다.
  float farRidgeGround(vec2 at) {
    vec2 grid = (at - farFirst) / farPitch;
    return farGround(at) * smoothstep(0., 20., min(min(grid.x, grid.y), min(farSize - 1. - grid.x, farSize - 1. - grid.y))) - ${sink.toFixed(1)};
  }
  // 거칠기 1인 땅이 받는 햇빛과 하늘빛. 하늘의 그림은 가장 흐린 단계를 읽는다.
  void lightRidge(vec3 normal, vec3 toEye) {
    vec3 seen = normalize((viewMatrix * vec4(normal, 0.)).xyz), sky = vec3(0.), sun = vec3(0.), shine = vec3(0.);
    float facing = saturate(dot(normal, toEye)), polish = .014 + .06 * pow(1. - facing, 3.6);
    #ifdef USE_ENVMAP
      sky = textureLod(envMap, envMapRotation * normal, 16.).rgb * envMapIntensity;
    #endif
    #if NUM_HEMI_LIGHTS > 0
      #pragma unroll_loop_start
      for (int i = 0; i < NUM_HEMI_LIGHTS; i++) {
        sky += getHemisphereLightIrradiance(hemisphereLights[i], seen) * RECIPROCAL_PI;
      }
      #pragma unroll_loop_end
    #endif
    #if NUM_DIR_LIGHTS > 0
      IncidentLight ray;
      float fall;
      #pragma unroll_loop_start
      for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
        getDirectionalLightInfo(directionalLights[i], ray);
        fall = saturate(dot(seen, ray.direction));
        sun += ray.color * (fall * RECIPROCAL_PI);
        ${touch ? '' : 'shine += ray.color * (fall * RECIPROCAL_PI * .02 / max(.001, fall + facing));'}
      }
      #pragma unroll_loop_end
    #endif
    ridgeLight = (sun * .96 + (sky + ambientLightColor * RECIPROCAL_PI) * (1. - polish)) * ${shade};
    ridgeShine = shine + sky * polish;
  }`;

const fragment = `
  #define FRAME_SURFACE
  #include <common>
  uniform sampler2D map;
  varying vec2 ridgeAt;
  varying vec3 ridgeLight, ridgeShine;
  void main() {
    gl_FragColor = vec4(texture2D(map, ridgeAt).rgb * ridgeLight + ridgeShine, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** 표준 재질의 틀(빛과 하늘의 값을 받는 길)만 쓰고 셰이더의 글은 통째로 갈아 끼운다. */
function paint(key, map, uniforms, vertex) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = lit + vertex;
    shader.fragmentShader = fragment;
  };
  return material;
}

/** 가까운 고리. `position` 은 방위(x, z)와 줄의 번호(y, 0~1)다. 줄은 `ridgeNear.x` 에서 `ridgeNear.y` 까지 같은 비율로 멀어진다.
 * 가운데 줄은 이웃한 줄과의 사이에서 가장 높이 보이는 곳을 찾아 옮겨 간다. 줄을 제자리에 두면 줄 사이의 마루가 깎여 윤곽이 최대 15화소 낮아졌다. */
export const ringPaint = (map, uniforms, rows) => paint('far-ridge', map, uniforms, `
  uniform vec3 ridgeNear;
  uniform vec2 farAim;
  void main() {
    // 첫 줄은 조각이 끝나는 자리라 보는 지점을 가운데로 두고, 나머지는 높이 자료의 점에 맞춘 메시의 자리를 가운데로 둔다.
    vec2 middle = position.y > 0. ? modelMatrix[3].xz : farAim, way = position.xz;
    float reach = ridgeNear.x * pow(ridgeNear.y / ridgeNear.x, position.y), apart = pow(ridgeNear.y / ridgeNear.x, ${(1 / rows).toFixed(5)});
    if (position.y > 0. && position.y < 1.) {
      float best = -1e9, kept = reach;
      for (int n = 0; n < ${looks}; n++) {
        float r = reach * pow(apart, (float(n) + .5) / ${looks.toFixed(1)} - .5), slope = (farRidgeGround(middle + way * r) - ridgeNear.z) / r;
        if (slope > best) { best = slope; kept = r; }
      }
      reach = kept;
    }
    vec2 at = middle + way * reach, aside = vec2(farPitch, 0.);
    vec3 world = vec3(at.x, farRidgeGround(at), at.y);
    lightRidge(normalize(vec3(farGround(at - aside.xy) - farGround(at + aside.xy), 2. * farPitch, farGround(at - aside.yx) - farGround(at + aside.yx))), normalize(cameraPosition - world));
    ridgeAt = (at - farCorner) / farSpan;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`);

/** 임포스터. `position` 은 방위의 번호, 거리의 겹, 아래(0)와 위(1)다. 윤곽 자료(far-ridge-profile.js) 두 벌을 `ridgeFade` 로 섞는다.
 * 자료를 구한 자리에서 눈이 옮겨 온 만큼 방위와 높이를 다시 셈하므로, 다음 자료가 올 때까지 봉우리가 제자리에 선다. 윤곽을 꼭짓점이 그리므로 화소를 버리지 않고, 깊이는 봉우리의 거리라 안개가 앞의 고리와 같은 식으로 든다. */
export const picturePaint = (map, uniforms, { width, bounds }) => paint('far-ridge-picture', map, uniforms, `
  uniform highp sampler2D ridgeNow, ridgeLast;
  uniform vec3 ridgeEyeNow, ridgeEyeLast;
  uniform float ridgeFade;
  vec4 ridgeRow(highp sampler2D rows, vec2 way, int layer) {
    float at = fract(atan(way.y, way.x) / PI2) * ${width.toFixed(1)};
    int column = int(at) % ${width};
    return mix(texelFetch(rows, ivec2(column, layer), 0), texelFetch(rows, ivec2((column + 1) % ${width}, layer), 0), fract(at));
  }
  // 눈에서 way 쪽으로 본 능선: 올려다보는 기울기, 거리, 땅의 방향.
  vec4 ridgeSeen(highp sampler2D rows, vec3 from, vec2 way, int layer) {
    vec4 row = ridgeRow(rows, way, layer);
    vec2 off = cameraPosition.xz - from.xz, spot;
    float away = row.y;
    for (int n = 0; n < 3; n++) {
      row = ridgeRow(rows, off + way * away, layer);
      spot = normalize(off + way * away) * row.y - off;
      away = dot(spot, way);
    }
    return vec4((from.y + row.x * row.y - cameraPosition.y) / length(spot), away, row.zw);
  }
  void main() {
    float angle = position.x * ${(1 / width).toFixed(12)} * PI2, start = position.y > .5 ? ${bounds[1].toFixed(1)} : ${bounds[0].toFixed(1)};
    vec2 way = vec2(cos(angle), sin(angle));
    int layer = int(position.y + .5);
    vec4 row = ridgeSeen(ridgeNow, ridgeEyeNow, way, layer);
    if (ridgeFade < 1.) row = mix(ridgeSeen(ridgeLast, ridgeEyeLast, way, layer), row, ridgeFade);
    // 아랫줄은 겹이 시작하는 거리의 땅 밑이다. 앞의 고리나 앞의 겹이 늘 그 앞을 덮는다.
    vec3 world = position.z > .5 ? cameraPosition + vec3(way.x, row.x, way.y) * row.y : vec3(cameraPosition.x + way.x * start, -20., cameraPosition.z + way.y * start);
    lightRidge(normalize(vec3(row.z, sqrt(max(0., 1. - dot(row.zw, row.zw))), row.w)), normalize(cameraPosition - world));
    ridgeAt = (world.xz - farCorner) / farSpan;
    vec4 mvPosition = viewMatrix * vec4(world, 1.);
    gl_Position = projectionMatrix * mvPosition;
    ${drawnNearer}
  }`);
