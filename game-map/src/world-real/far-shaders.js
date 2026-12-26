// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 먼 땅·먼 건물·능선의 재질. 높이는 셰이더가 높이 그림에서 읽고, 값(uniforms)은 far-ground.js 가 만든 하나를 셋이 함께 쓴다.
import * as THREE from 'three';
import { facadeGrid } from '../mapped/facade-grid.js';
import wallLook from './factory/wall-look.json' with { type: 'json' };
import { hanMask } from './far-han.js';
import { waterAerial, waterSky, waterWaves } from './water-shader.js';

const sink = 1.5;
/** 그림에 칠한 물색. 도구의 WATER 와 같다. */
export const paintedWater = '#0a3245';
/** 선형 색에서 (파랑 − 빨강) ÷ 세 색의 합이 앞 값이면 땅, 뒤 값이면 물이다. 휴대폰 그림은 한 화소가 37.5m 라 물가의 색이 섞인다. */
const wetBlue = [.08, .30];
/** 선형 색의 화소가 물인 정도(0~1). 셰이더의 farWet 과 같은 식이다. */
export const wetness = ({ r, g, b }) => THREE.MathUtils.smoothstep((b - r) / (r + g + b + 1e-4), ...wetBlue);
/** Past `squeezeFrom` metres a ridge vertex is drawn nearer along its own sight line, so it stays where it is on the screen inside the camera's far plane. */
export const squeezeFrom = 6000;
/** 6km보다 먼 정점을 같은 시선 위에서 눈 쪽으로 당긴다. `#include <project_vertex>` 뒤에 붙인다. */
export const drawnNearer = `{
        float farLength = length(mvPosition.xyz);
        if (farLength > ${squeezeFrom.toFixed(1)}) {
          mvPosition.xyz *= (${squeezeFrom.toFixed(1)} + 3000. * (1. - exp(-(farLength - ${squeezeFrom.toFixed(1)}) / 6000.))) / farLength;
          gl_Position = projectionMatrix * mvPosition;
        }
      }`;

// Which of the 5 × 5 tiles around the tile under the aim are built: one bit for each, row by row from the north-west.
export const builtAt = `
  uniform int farCells;
  uniform vec2 farCellCorner;
  uniform float farCellSize;
  bool farBuilt(vec2 at) {
    ivec2 cell = ivec2(floor((at - farCellCorner) / farCellSize));
    if (any(lessThan(cell, ivec2(0))) || any(greaterThan(cell, ivec2(4)))) return false;
    return ((farCells >> (cell.y * 5 + cell.x)) & 1) == 1;
  }`;

const heightAt = `
  uniform highp sampler2D farHeights;
  uniform vec2 farFirst;
  uniform float farPitch, farSize;
  float farHeight(ivec2 node) { return texelFetch(farHeights, clamp(node, ivec2(0), ivec2(int(farSize) - 1)), 0).r; }
  float farGround(vec2 at) {
    vec2 grid = (at - farFirst) / farPitch, part = fract(grid);
    ivec2 node = ivec2(floor(grid));
    return mix(mix(farHeight(node), farHeight(node + ivec2(1, 0)), part.x), mix(farHeight(node + ivec2(0, 1)), farHeight(node + ivec2(1, 1)), part.x), part.y);
  }`;

/** 먼 땅의 재질. 지어진 조각의 자리는 비운다. `water` 는 그림의 물이 가까운 물과 함께 바뀌도록 받는 빛이다. */
export function groundPaint(map, uniforms, han, water) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
  material.customProgramCacheKey = () => han ? 'far-ground-han' : 'far-ground';
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { farWater: water.color, farSun: water.sun, farSunColor: water.sunColor,
      farSkyTop: water.skyTop, farSkyLow: water.skyLow, farDusk: water.waterDusk, farSoftDusk: water.softDusk });
    shader.vertexShader = `
      ${heightAt}
      uniform vec2 farCorner;
      uniform float farSpan;
      uniform bool farFlight;
      varying vec2 farWorld;
      varying float farRegion; // -1 at the exposed edge, 0 on the terrain, 1 outside the height grid
      // At a clipped edge the height is on one triangle of the ground mesh.
      float edgeHeight(vec2 grid) {
        ivec2 node = ivec2(floor(grid));
        vec2 part = fract(grid);
        int stepTo = 1;
        if (part.x + part.y > 1.) {
          node += ivec2(1);
          part = 1. - part;
          stepTo = -1;
        }
        return (1. - part.x - part.y) * farHeight(node)
          + part.x * farHeight(node + ivec2(stepTo, 0)) + part.y * farHeight(node + ivec2(0, stepTo));
      }
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      farWorld = (modelMatrix * vec4(position, 1.)).xz;
      vec2 farGrid = (farWorld - farFirst) / farPitch;
      ivec2 farNode = ivec2(round(farGrid));
      // Only the vertical edges have horizontal normals. Shade them like the ground at the top.
      bool skirt = normal.y == 0.;
      farRegion = any(lessThan(farGrid, vec2(0.))) || any(greaterThan(farGrid, vec2(farSize - 1.))) ? 1. : (skirt ? -1. : 0.);
      float farHere = skirt ? edgeHeight(farGrid) + position.y : farHeight(farNode);
      vec2 edge = min(farGrid, farSize - 1. - farGrid);
      if (farFlight) farHere *= smoothstep(0., 20., min(edge.x, edge.y));
      vec3 objectNormal = normalize(vec3(farHeight(farNode - ivec2(1, 0)) - farHeight(farNode + ivec2(1, 0)), 2. * farPitch,
        farHeight(farNode - ivec2(0, 1)) - farHeight(farNode + ivec2(0, 1))));
      vMapUv = (farWorld - farCorner) / farSpan;
    `).replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x, farHere - ${sink.toFixed(1)}, position.z);`);
    shader.fragmentShader = `
      ${builtAt}
      ${han ? hanMask : ''}
      uniform vec2 farAim;
      uniform float farInner, farOuter;
      uniform bool farFlight;
      uniform float farLift;
      uniform sampler2D farDetail;
      uniform vec3 farWater, farSun, farSunColor, farSkyTop, farSkyLow;
      uniform float farDusk;
      uniform bool farSoftDusk;
      varying vec2 farWorld;
      varying float farRegion;
      ${waterSky}
      ${waterWaves}
      ${waterAerial}
    ` + shader.fragmentShader.replace('void main() {', `void main() {
      // A built tile draws its own ground as far as the tiles are drawn; the far ground fills the rest, and the tiles not built yet.
      float farAway = distance(farWorld, farAim);
      if (farRegion > .5 || farAway > farOuter) discard;
      // A skirt is exactly on the shared line. Its geometry already follows the tile mask.
      if (farRegion < -.5 ? farAway >= farInner : farAway < farInner && farBuilt(farWorld)) discard;
      ${han ? 'if (hanDepth(hanUv(farWorld)) >= .5) discard;' : ''}`).replace('#include <map_fragment>', `#include <map_fragment>
      float farWet = farFlight ? 0. : smoothstep(${wetBlue[0]}, ${wetBlue[1]}, (diffuseColor.b - diffuseColor.r) / (diffuseColor.r + diffuseColor.g + diffuseColor.b + 1e-4));
      // What is left of a mixed pixel is its land, without the dark paint of the water.
      if (farWet > 0.) diffuseColor.rgb = max(diffuseColor.rgb - farWet * vec3(${new THREE.Color(paintedWater).toArray().map(v => v.toFixed(5)).join(', ')}), 0.) / max(1. - farWet, .15);
      // The picture's pixels are 18.75 m; the ground's own grain breaks them up.
      // The picture is drawn as the tiles' ground reads from above; their own shading of plots and joints takes this much off it.
      ${han ? `float green = smoothstep(.015, .11, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
      float gray = dot(diffuseColor.rgb, vec3(.28, .64, .08));
      diffuseColor.rgb = mix(diffuseColor.rgb, gray * vec3(.97, 1., .87), green * .33) * mix(.90, .76, green);` : ''}
      diffuseColor.rgb *= .62 * (.84 + .32 * texture2D(farDetail, farWorld / 47.).g) * (.90 + .20 * texture2D(farDetail, farWorld / 13.).r);
      if (farFlight) diffuseColor.rgb += farLift * vec3(.040, .047, .034);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (farFlight) totalEmissiveRadiance += diffuseColor.rgb * .33 * farLift;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      // Water is not lit as ground. It takes the colour the tiles' water has at this hour.
      if (farWet > 0.) {
        vec3 farView = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : (vec4(vViewPosition, 0.) * viewMatrix).xyz;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialSurface(farWorld, normalize(farView), farWater, farSun, farSunColor, farSkyTop, farSkyLow, farDusk, 0., 1., farSoftDusk, vec2(0.)), farWet);
      }`);
  };
  return material;
}

/** 먼 건물 상자의 재질. `windows` 가 있으면 밤에 창이 켜진다. */
export function boxPaint(uniforms, windows) {
  const boxMaterial = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 });
  boxMaterial.customProgramCacheKey = () => windows ? 'far-boxes-windows' : 'far-boxes';
  boxMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      ${heightAt}
      ${builtAt}
      uniform vec2 farAim;
      uniform float farInner, farOuter;
      attribute vec4 farBox;
      // 폭, 깊이와 색 번호(벽 × 16 + 지붕).
      attribute vec3 farSide;
      uniform vec4 farWalls[16];
      uniform vec3 farRoofs[16];
      uniform vec2 farShade;
      varying vec3 farTint;
      ${windows ? 'varying vec2 farPane; varying float farWallFace, farShare; varying vec3 farBand;' : ''}
    ` + shader.vertexShader.replace('void main() {', `void main() {
      // The box stays in the instance list while a tile takes its place.
      float away = distance(farBox.xy, farAim);
      if (away > farOuter || (away < farInner && farBuilt(farBox.xy))) {
        gl_Position = vec4(0., 0., 2., 1.);
        return;
      }`).replace('#include <beginnormal_vertex>', `
      // The rectangle's width runs at farBox.z from east towards north; the scene's z runs south.
      vec3 farAlong = vec3(cos(farBox.z), 0., -sin(farBox.z)), farAcross = vec3(sin(farBox.z), 0., cos(farBox.z));
      vec3 objectNormal = normal.x * farAlong + normal.y * vec3(0., 1., 0.) + normal.z * farAcross;
      int farTone = int(farSide.z + .5);
      farTint = normal.y > .5 ? farRoofs[farTone & 15] : farWalls[farTone >> 4].rgb * (farShade.x + farShade.y * fract(farBox.x * .137 + farBox.y * .071));
      ${windows ? `farWallFace = 1. - normal.y;
      farPane = vec2((normal.x > .5 || normal.x < -.5 ? position.z * farSide.y : position.x * farSide.x) / 12.
        + mod(farBox.x, 37.), position.y * farBox.w / 9.6 + mod(farBox.y, 37.));
      farShare = farWalls[farTone >> 4].w;
      // 벽색은 창까지 섞은 평균이다. 창 사이의 벽은 평균보다 이만큼 밝다.
      float farDark = min(.5, ${wallLook.window.toFixed(2)} * farShare);
      farBand = (farTint - vec3(${wallLook.pane.join(', ')})) * farDark / (1. - farDark);` : ''}
    `).replace('#include <begin_vertex>', `
      float foot = farGround(farBox.xy) - 2.;
      vec3 transformed = vec3(farBox.x, foot, farBox.y) + position.x * farSide.x * farAlong + position.z * farSide.y * farAcross
        + vec3(0., position.y * (farBox.w + 2.), 0.);
    `);
    shader.fragmentShader = 'varying vec3 farTint;\n' + shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= farTint;');
    if (windows) shader.fragmentShader = `
      varying vec3 farBand;
      varying vec2 farPane;
      varying float farWallFace, farShare;
      uniform float farGlow;
    ` + shader.fragmentShader.replace('diffuseColor.rgb *= farTint;', `
      // 상세 벽의 창 칸: 가로 12m에 다섯, 세로 9.6m에 세 층. 한 칸이 화면 두 화소보다 작아지면 평균만 남긴다.
      vec2 farCell = vec2(farPane.x * ${(facadeGrid.size / 25).toFixed(2)}, -farPane.y * ${(facadeGrid.size / 42).toFixed(4)}), farFine = fwidth(farCell), farAt = fract(farCell);
      float farBlur = smoothstep(.22, .5, max(farFine.x, farFine.y));
      float farOn = smoothstep(.143 - farFine.y, .143 + farFine.y, farAt.y) * (1. - smoothstep(.667 - farFine.y, .667 + farFine.y, farAt.y));
      diffuseColor.rgb *= max(vec3(0.), farTint + farWallFace * farBand * (1. - farOn / .524) * (1. - farBlur));
    `).replace('#include <emissivemap_fragment>', `
      if (farWallFace > .5 && farGlow > 0.) {
        // facade-skin.js 의 밤: 보통 창은 48%, 유리벽은 40%가 켜지고 방마다 밝기가 다르다.
        float farGlass = step(.8, farShare), farRoom = fract(sin(dot(floor(farCell), vec2(41.3, 289.1))) * 24634.63), farWide = min(1., farShare / .524);
        float farLit = farGlass > .5 ? step(.60, farRoom) * (.44 + .21 * fract(farRoom * 41.)) : step(.52, farRoom) * .86 * (.35 + .75 * fract(farRoom * 29.));
        float farNear = farLit * mix(farOn, 1., farGlass) * mix(smoothstep(0., farFine.x + .01, farWide * .5 - abs(farAt.x - .5)), 1., farGlass);
        float farMean = farShare * mix(.30, .22, farGlass);
        totalEmissiveRadiance += farGlow * mix(vec3(1., .633, .219), vec3(.62, .50, .25), farGlass) * mix(farNear, farMean, farBlur);
      }
    `);
  };
  return boxMaterial;
}

/** 땅에서 보이는 그리는 끝 너머 능선의 재질. */
export function ridgePaint(map, uniforms, han) {
  const ridgeMaterial = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 });
  ridgeMaterial.customProgramCacheKey = () => han ? 'far-ridge-han' : 'far-ridge';
  ridgeMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      ${heightAt}
      uniform vec2 farCorner;
      uniform float farSpan;
      uniform bool farFlight;
      varying vec2 farWorld;
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      farWorld = (modelMatrix * vec4(position, 1.)).xz;
      vec2 farGrid = (farWorld - farFirst) / farPitch;
      // Within 1.5 km of the data's edge the ground sinks to the plain, so the ring ends below the horizon in the haze.
      float farEdge = smoothstep(0., 20., min(min(farGrid.x, farGrid.y), min(farSize - 1. - farGrid.x, farSize - 1. - farGrid.y)));
      float farHere = farGround(farWorld) * farEdge;
      vec3 objectNormal = normalize(vec3(farGround(farWorld - vec2(farPitch, 0.)) - farGround(farWorld + vec2(farPitch, 0.)), 2. * farPitch,
        farGround(farWorld - vec2(0., farPitch)) - farGround(farWorld + vec2(0., farPitch))));
      vMapUv = (farWorld - farCorner) / farSpan;
    `).replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x, farHere - ${sink.toFixed(1)} - (farFlight ? 5. : 0.), position.z);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      if (!farFlight) ${drawnNearer}`);
    shader.fragmentShader = `
      uniform vec2 farAim;
      uniform float farRidgeInner;
      uniform bool farFlight;
      ${han ? hanMask : ''}
      varying vec2 farWorld;
    ` + shader.fragmentShader.replace('void main() {', `void main() {
      // The tiles draw their own ground to the end of what is drawn.
      vec2 away = abs(farWorld - farAim);
      if ((farFlight ? max(away.x, away.y) + 80. : length(away)) < farRidgeInner) discard;
      ${han ? 'if (farFlight && hanDepth(hanUv(farWorld)) >= .5) discard;' : ''}`).replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= .62;`);
  };
  return ridgeMaterial;
}
