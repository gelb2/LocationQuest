import { hold } from '../shared/draw-rules.js';
import { instanceDither } from './lod.js';
import * as THREE from 'three';
import { streetMetrics } from '../mapped/street-tree.js';
import { treeSpecies } from '../mapped/tree-species.js';
import { slopeLight, slopeLit } from './relief.js';
import { onSeason, seasonUniform } from './season.js';
import { leafPictures, skeletons, treeModels, twigPictures } from './tree-model.js';
import { spanSender } from './part-spans.js';
import { modelSteps, reach } from './tree-near.js';
import { cellSteps, pictureSteps, plantStep, treeEnd, treeMirror } from './tree-patches.js';
import { makeWeather } from './weather.js';
import { RGBA_ASTC_4x4_Format, becomePacked, packBytes, packsColours } from '../pictures/pack.js';
import { sizes, touch } from './picture-size.js';
import { drain } from './steps.js';

// Each tree's own shade over its kind's colour: light and slightly varied, so the kind's colour shows.
const tints = ['#ffffff', '#f2f2ea', '#e6eadf', '#f7f3e7', '#dfe0d6'];
/**
 * Leaf colours of the six kinds (pine, oak, acacia, cherry, ginkgo, maple) in spring, summer, autumn and winter.
 * Each tree takes a place between the two by its position. Winter's broadleaved trees stand bare and draw their shoots instead.
 * Display estimates from the seasons of Namsan's woods: cherry blossom in spring, red maples, yellow ginkgo and brown oak in autumn.
 */
const leafTones = [
  [['#6f9446', '#88a457'], ['#4f7436', '#647f3f'], ['#5a783d', '#6e8843'], ['#4a6537', '#5b7441']],
  [['#a6c466', '#c0d278'], ['#86b04a', '#a3c75a'], ['#b9762f', '#8f5b2a'], ['#000000', '#000000']],
  [['#b3cb74', '#d2d9a6'], ['#9cc45a', '#b8d26c'], ['#c8b049', '#a7983f'], ['#000000', '#000000']],
  [['#f2c0cf', '#f9dde5'], ['#7aa646', '#90b653'], ['#cf4f2d', '#df7a33'], ['#000000', '#000000']],
  [['#b0cd6c', '#c4d880'], ['#8fbb4f', '#a8ca5e'], ['#eabf31', '#f3d149'], ['#000000', '#000000']],
  [['#a0c05c', '#b8ce6e'], ['#7ea94a', '#97bd57'], ['#cb2d21', '#e15429'], ['#000000', '#000000']],
];
const barkTones = ['#8a5c42', '#75664f', '#6e6252', '#5c4a45', '#716857', '#6c6252'];
const bareIn = (kind, season) => season === 3 && kind > 0;
const palette = {
  leafA: { value: Array.from({ length: 6 }, () => new THREE.Color()) },
  leafB: { value: Array.from({ length: 6 }, () => new THREE.Color()) },
  season: seasonUniform,
};
function paint(season) {
  leafTones.forEach((tones, kind) => {
    palette.leafA.value[kind].set(tones[season][0]);
    palette.leafB.value[kind].set(tones[season][1]);
    // Summer understory and canopy in linear colour. Keep spring blossom and autumn leaves separate.
    if (season === 1) {
      palette.leafA.value[kind].multiply(new THREE.Color(.14, .26, .28));
      palette.leafB.value[kind].multiply(new THREE.Color(.38, .47, .44));
    }
  });
}
paint(seasonUniform.value);

const tile = sizes.tree, columns = 8;
// The far picture of a tree is taken from eight sides at three heights.
const rows = [.08, .52, .88], frame = { wide: 1.14, tall: 1.06, flat: .42 };
const kinds = skeletons.length;
const leafCut = .42, band = 3;
// The same screen dither on both sides of the hand-over, so every pixel shows the modelled tree or its picture.
const handOver = 'float handDither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }';
// Where a tree stands decides where between its kind's two colours it lies, and how much snow its crown holds.
const placeHash = 'float placeHash(vec2 p) { return fract(sin(dot(floor(p * 4.), vec2(12.9898, 78.233))) * 43758.5453); }';
const snowColor = 'vec3(.80, .84, .89)';
// Sunlit crown tops turn yellow-green, as leaves do where the light passes through them.
const crownTop = `
  if (season < 2.5) diffuseColor.rgb *= mix(vec3(1.), vec3(1.16, 1.11, .80), smoothstep(.25, .9, inverseTransformDirection(normal, viewMatrix).y));`;
// Fresh snow settles on the tops of crowns and shoots, and on pine needles. A bare shoot's frost is in its picture.
const snowOn = `
  float snowUp = inverseTransformDirection(normal, viewMatrix).y;
  if (season > 2.5) diffuseColor.rgb = mix(diffuseColor.rgb, ${snowColor} * max(.55, snowUp), smoothstep(.18, .72, snowUp + treeGrain * .3) * .86);`;

/** Trunk, limbs and crown of one recorded street tree. Species and size are display estimates. */
export function treeAssembly(tree) {
  const { form, seed, turn, variant, spread } = streetMetrics(tree), [x, z] = tree.point;
  const base = new THREE.Vector3(x, tree.baseY, z), up = part => base.clone().add(new THREE.Vector3(0, form.height * part, 0));
  const c = Math.cos(turn), s = Math.sin(turn);
  const branches = skeletons[variant].limbs.map(({ root, tip: [tx, ty, tz] }) => ({
    root: up(root), tip: up(ty).add(new THREE.Vector3((tx * c + tz * s) * spread, 0, (tz * c - tx * s) * spread)),
  }));
  return { ...form, variant, seed, base, trunk: up(.8), top: up(.96), spread, turn, branches };
}

/** 먼 나무를 구울 때만 쓴다. 잎과 겨울의 맨가지는 같은 프로그램으로 그린다. */
export function crownBakeMaterial(textures, bare) {
  const material = new THREE.MeshBasicMaterial({ ...textures, vertexColors: true, alphaTest: leafCut, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.bakeLeaves = { value: bare ? 0 : 1 };
    shader.vertexShader = 'uniform float bakeLeaves;\n' + shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      // 굽는 모형의 배율 (flat, 1, flat)의 역전치에 flat을 곱했다. 카메라가 돌아도 위쪽은 같다.
      float clumpUp = normalize(normal * vec3(1., ${frame.flat}, 1.)).y;
      float clumpLight = mix(.42, 1.41, smoothstep(-.4, .8, clumpUp));
      vColor.g *= mix(1., clumpLight, bakeLeaves);`);
    // 세 높이에서 잎 색과 윤곽을 같은 밉으로 읽는다. 맨가지는 편향과 추가 문턱이 0이고 밝기는 그대로다.
    shader.fragmentShader = 'uniform float bakeLeaves;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        vec4 sampleLeaf = texture2D(map, vMapUv, -0.85 * bakeLeaves);
        diffuseColor *= sampleLeaf;
      #endif`)
      .replace('#include <alphamap_fragment>', `#ifdef USE_ALPHAMAP
        diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv, -0.85 * bakeLeaves).g;
        if (diffuseColor.a < 0.58 * bakeLeaves) discard;
        diffuseColor.g *= mix(1., mix(.38, 1.50, smoothstep(0.57, .97, diffuseColor.a)), bakeLeaves);
      #endif`)
      .replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = vec3(sqrt(gl_FragColor.g), 0., 0.);');
  };
  return material;
}

/**
 * Draws each kind from eight sides at three heights into one picture: how much leaf (red) and wood (green) a pixel holds.
 * One kind's band at a time goes through a small multisampled target, so drawing it never holds the whole picture four times over.
 * 압축하는 기기는 밴드마다 픽셀을 읽어 `packed` 로 넘기고, 다 담기면 같은 텍스처에 채운다.
 */
function farPictures(renderer, models, pictures, twigs, bare, picture, packed) {
  const band = rows.length * tile, target = new THREE.WebGLRenderTarget(tile * columns, band, { samples: 4 });
  const width = tile * columns, height = band * kinds, pixels = packed && new Uint8Array(width * height * 4);
  picture ??= Object.assign(packed ? new THREE.CompressedTexture([], width, height, RGBA_ASTC_4x4_Format) : new THREE.FramebufferTexture(width, height), { generateMipmaps: !packed, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), middle = new THREE.Vector3(0, .5, 0);
  const bark = new THREE.MeshBasicMaterial({ color: '#a0a0a0' });
  bark.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = vec3(0., sqrt(gl_FragColor.g), 0.);'); };
  const leaf = crownBakeMaterial(pictures, false), shoot = crownBakeMaterial(twigs, true);
  const before = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha(), renderer.toneMapping, renderer.autoClear];
  renderer.setClearColor('#000', 0);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  const region = new THREE.Box2(new THREE.Vector2(0, 0), new THREE.Vector2(tile * columns, band)), into = new THREE.Vector2();
  models.forEach((model, kind) => {
    target.scissorTest = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    const tree = [new THREE.Mesh(model.wood, bark), new THREE.Mesh(model.leaves, bareIn(kind, bare ? 3 : 0) ? shoot : leaf)];
    for (const mesh of tree) mesh.scale.set(frame.flat, 1, frame.flat);
    scene.add(...tree);
    rows.forEach((rise, row) => {
      const flat = Math.sqrt(1 - rise * rise), wide = frame.flat * frame.wide, tall = .5 * (frame.tall * flat + 2 * wide * rise);
      Object.assign(camera, { left: -wide, right: wide, top: tall, bottom: -tall, near: .1, far: 20 });
      for (let side = 0; side < columns; side++) {
        const around = side / columns * Math.PI * 2;
        camera.position.set(Math.sin(around) * flat * 8, .5 + rise * 8, Math.cos(around) * flat * 8);
        camera.lookAt(middle);
        camera.updateProjectionMatrix();
        target.viewport.set(side * tile, row * tile, tile, tile);
        target.scissor.set(side * tile, row * tile, tile, tile);
        target.scissorTest = true;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      }
    });
    scene.remove(...tree);
    // Only the resolved picture is read from now on: it keeps neither the multisampled buffers nor the depth.
    if (packed) renderer.readRenderTargetPixels(target, 0, 0, width, band, pixels.subarray(kind * band * width * 4, (kind + 1) * band * width * 4));
    else renderer.copyTextureToTexture(target.texture, picture, region, into.set(0, kind * band));
  });
  [, , , renderer.toneMapping, renderer.autoClear] = before;
  renderer.setRenderTarget(before[0]);
  renderer.setClearColor(before[1], before[2]);
  for (const material of [bark, leaf, shoot]) material.dispose();
  target.dispose();
  packed?.(picture, pixels, width, height);
  return picture;
}

/** 먼 나무 그림은 한 그루가 꼭짓점 넷이다(tree-patches.js). three.js 의 인스턴스 처리를 그대로 쓰도록 꼭짓점의 값에서 나무의 행렬과 네 귀의 자리, 수종을 만든다.
 * 쓰러뜨린 나무(lodDither -3)는 땅속으로 보내 그림도 그림자도 남지 않는다. */
const quadHead = `#define USE_INSTANCING
      attribute vec4 treeShape; mat4 instanceMatrix; vec3 treeCorner; float treeKind;`;
const quadStart = `
  int treeCode = int(treeShape.w + .5);
  float treeCos = cos(treeShape.z) * treeShape.x, treeSin = sin(treeShape.z) * treeShape.x;
  treeKind = float(treeCode / 4);
  treeCorner = vec3(float(treeCode & 1) - .5, .5 - float((treeCode >> 1) & 1), 0.);
  instanceMatrix = mat4(vec4(treeCos, 0., -treeSin, 0.), vec4(0., treeShape.y, 0., 0.), vec4(treeSin, 0., treeCos, 0.), vec4(position.x, lodDither < -2.5 ? -1e5 : position.y, position.z, 1.));`;
const facing = shadow => `
  // A tile's trees stand in its own metres; the picture faces the eye in the scene's.
  vec3 own = instanceMatrix[3].xyz, foot = (modelMatrix * vec4(own, 1.)).xyz;
  float spread = length(instanceMatrix[0].xyz), tall = length(instanceMatrix[1].xyz);
  vec3 toEye = ${shadow ? 'vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)' : 'isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : normalize(cameraPosition - foot - vec3(0., tall * .5, 0.))'};
  float rise = clamp(toEye.y, 0., .97), level = sqrt(1. - rise * rise);
  float upward = viewMatrix[1].y < 0. ? -1. : 1.;
  vec4 mvPosition = viewMatrix * vec4(foot + vec3(0., tall * .5, 0.), 1.);
  mvPosition.xy += treeCorner.xy * vec2(2. * spread * ${frame.wide}, upward * (${frame.tall} * tall * level + 2. * ${frame.wide} * spread * rise));
  float row = rise < ${rows[1]} ? (rise - ${rows[0]}) / ${(rows[1] - rows[0]).toFixed(2)} : 1. + (rise - ${rows[1]}) / ${(rows[2] - rows[1]).toFixed(2)};
  row = clamp(row, 0., 1.999);
  // The side of the tree the eye sees, in the tree's own turn.
  float turned = atan(-instanceMatrix[0].z, instanceMatrix[0].x);
  float side = fract((atan(toEye.x, toEye.z) - turned) / 6.2831853) * ${columns}.;
  treeUv = vec4(treeCorner.x + .5, treeCorner.y + .5, row, side);
  ${shadow ? '' : `// 잎 사이로 이웃 그림이 비치는 양을 줄인다. 두 칸의 중간과 경계에서는 원래 비율이다.
  if (!treeMirror) {
    vec2 betweenViews = fract(treeUv.zw);
    treeUv.zw += .64 * betweenViews * (1. - betweenViews) * (2. * betweenViews - 1.);
    // 마지막 높이와 방위에서 반올림으로 다음 수종이나 그림 바깥을 읽지 않는다.
    treeUv.zw = min(treeUv.zw, vec2(1.999, ${columns - 1}.99999));
  }`}
  treeKindOut = treeKind;
  ${shadow ? '' : `float spot = placeHash(own.xz);
  treeLeaf = mix(leafA[int(treeKind + .5)], leafB[int(treeKind + .5)], spot);
  treeGrainOut = spot;`}
  gl_Position = projectionMatrix * mvPosition;
  // The modelled trees around the eye take the place of these: over the last ${band} m of their reach the two are dithered on the screen.
  // 거리는 카메라에서 나무 가운데까지 잰다. 그리는 끝에서는 마지막 ${hold * 100}% 동안 점묘로 사라진다.
  ${shadow ? `if (!treeTankLOD && distance(own + vec3(0., tall * .5, 0.), nearTrees.xyz) < nearTrees.w - ${(band / 2).toFixed(2)}) gl_Position = vec4(2., 2., 2., 1.);`
    : `vec3 heart = foot + vec3(0., tall * .5, 0.);
  treeFadeOut = min(nearTrees.w > 0. && !treeTankLOD && !treeMirror ? smoothstep(nearTrees.w - ${band.toFixed(2)}, nearTrees.w, distance(heart, cameraPosition)) : 1., 1. - smoothstep(treeEnd.w * ${(1 - hold).toFixed(3)}, treeEnd.w, distance(heart, treeEnd.xyz)));
  // 전투에서 모형이 다 나타난 나무의 그림은 점묘가 화소를 모두 버린다. 꼭짓점에서 접어 칠하지 않는다. 그림자는 그대로 드리운다.
  // 거울에는 모형이 없으므로 접지 않는다. 쓰러뜨린 나무는 위에서 이미 땅속에 있다.
  if (treeMirror && lodDither > -2.5) lodCover = -1.;
  if (treeFadeOut <= 0. || !treeMirror && lodDither <= -2.) gl_Position = vec4(2., 2., 2., 1.);`}`;
/** 쓰러진 나무의 그림. 선 나무와 같은 그림을 화면에 비친 줄기의 방향으로 눕힌다. 줄기가 곧게 서면 위의 자리와 같다. */
const lying = `
  vec3 own = instanceMatrix[3].xyz;
  float spread = length(instanceMatrix[0].xyz), tall = length(instanceMatrix[1].xyz);
  vec3 stem = instanceMatrix[1].xyz / tall, heart = (modelMatrix * vec4(own + stem * tall * .5, 1.)).xyz;
  vec3 toEye = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : normalize(cameraPosition - heart);
  float rise = min(abs(dot(toEye, stem)), .97), level = sqrt(1. - rise * rise);
  vec2 along = (viewMatrix * vec4(stem, 0.)).xy;
  along = length(along) > .001 ? normalize(along) : vec2(0., 1.);
  treeAlong = along;
  vec4 mvPosition = viewMatrix * vec4(heart, 1.);
  mvPosition.xy += vec2(along.y, -along.x) * position.x * 2. * spread * ${frame.wide} + along * position.y * (${frame.tall} * tall * level + 2. * ${frame.wide} * spread * rise);
  // 수관의 앞쪽 절반이 땅에 묻히지 않게 화면의 자리를 그대로 두고 눈 쪽으로 수관의 반지름만큼 당긴다.
  if (!isOrthographic) mvPosition.xyz *= max(.5, 1. - spread / length(mvPosition.xyz));
  // 그림자는 줄기 위 수관의 겉에서 읽는다.
  transformed = vec3(instanceMatrix[0].y / spread, position.y + .5 + instanceMatrix[1].y * spread / (tall * tall), instanceMatrix[2].y / spread);
  float row = rise < ${rows[1]} ? (rise - ${rows[0]}) / ${(rows[1] - rows[0]).toFixed(2)} : 1. + (rise - ${rows[1]}) / ${(rows[2] - rows[1]).toFixed(2)};
  row = clamp(row, 0., 1.999);
  float side = fract(atan(dot(toEye, instanceMatrix[0].xyz), dot(toEye, instanceMatrix[2].xyz)) / 6.2831853) * ${columns}.;
  treeUv = vec4(position.x + .5, position.y + .5, row, side);
  treeKindOut = treeKind;
  float spot = placeHash(own.xz);
  treeLeaf = mix(leafA[int(treeKind + .5)], leafB[int(treeKind + .5)], spot);
  treeGrainOut = spot;
  gl_Position = projectionMatrix * mvPosition;
  // 전투의 몫은 lodDither 가 정하고, 탐색에서는 모형이 옅어지는 거리에서 나타난다.
  treeFadeOut = min(treeTankLOD ? 1. : smoothstep(nearTrees.w - ${band.toFixed(2)}, nearTrees.w, distance(heart, cameraPosition)), 1. - smoothstep(treeEnd.w * ${(1 - hold).toFixed(3)}, treeEnd.w, distance(heart, treeEnd.xyz)));
  if (treeFadeOut <= 0. || lodDither <= -2.) gl_Position = vec4(2., 2., 2., 1.);`;
const farPixel = `
  // The two nearest sides and the two nearest heights are blended.
  float column = floor(treeUv.w), nextColumn = mod(column + 1., ${columns}.), sideMix = fract(treeUv.w);
  float band = treeKindOut * 3.;
  vec4 crownPicture = vec4(0.);
  for (int high = 0; high < 2; high++) {
    float v = (band + floor(treeUv.z) + float(high) + treeUv.y) / ${rows.length * kinds}.;
    vec4 seen = mix(texture2D(treePictures, vec2((column + treeUv.x) / ${columns}., v)), texture2D(treePictures, vec2((nextColumn + treeUv.x) / ${columns}., v)), sideMix);
    crownPicture += seen * (high == 0 ? 1. - fract(treeUv.z) : fract(treeUv.z));
  }`;

function farMaterial(target, nearTrees, tankLOD, shadow, sharp, felled) {
  const material = shadow ? new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ roughness: .95, alphaTest: .36, alphaToCoverage: sharp && !touch, side: THREE.DoubleSide });
  // 그루마다의 색은 꼭짓점의 색이다.
  if (!shadow && !felled) material.vertexColors = true;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { treePictures: { value: target }, nearTrees: { value: nearTrees }, treeTankLOD: tankLOD, treeEnd, treeMirror, ...palette });
    shader.vertexShader = `${felled ? 'attribute float treeKind;' : quadHead + (shadow ? ' attribute float lodDither;' : '')} varying vec4 treeUv; varying float treeKindOut; uniform vec4 nearTrees; uniform bool treeTankLOD;
      ${shadow ? '' : `uniform vec4 treeEnd; uniform bool treeMirror; uniform vec3 leafA[${kinds}], leafB[${kinds}]; varying vec3 treeLeaf; varying float treeGrainOut, treeFadeOut; ${felled ? 'varying vec2 treeAlong;' : ''} ${placeHash}`}
      ` + (felled ? shader.vertexShader : shader.vertexShader.replace('void main() {', 'void main() {' + quadStart).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = treeCorner;')).replace('#include <project_vertex>', felled ? lying : facing(shadow));
    shader.fragmentShader = `varying vec4 treeUv; varying float treeKindOut; uniform sampler2D treePictures; ${handOver}
      ${shadow ? '' : `varying vec3 treeLeaf; varying float treeGrainOut, treeFadeOut; ${felled ? 'varying vec2 treeAlong;' : ''} uniform float season;`}
      ` + shader.fragmentShader.replace('#include <map_fragment>', shadow
      ? farPixel + 'if (crownPicture.a < .4) discard;'
      : farPixel + `
        if (treeFadeOut < 1. && treeFadeOut <= handDither()) discard;
        vec2 crownParts = crownPicture.rg / max(crownPicture.a, .02);
        crownParts *= crownParts;
        vec3 crownLeaf = season > 2.5 && treeKindOut > .5
          ? mix(vec3(.045, .038, .034), ${snowColor}, smoothstep(.08, .55, crownParts.r))
          : treeLeaf * crownParts.r * mix(.85, 1.95, smoothstep(.15, .9, treeUv.y));
        diffuseColor = vec4(diffuseColor.rgb * (crownLeaf + vec3(.30, .25, .20) * crownParts.g), crownPicture.a);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec2 dome = (vec2(treeUv.x, treeUv.y) - vec2(.5, .56)) * vec2(1.75, 1.7);${felled ? '\n        dome = vec2(treeAlong.y, -treeAlong.x) * dome.x + treeAlong * dome.y;' : ''}
        normal = normalize(vec3(dome, .52) + (viewMatrix * vec4(0., .34, 0., 0.)).xyz);
        float treeGrain = treeGrainOut - .5;
        ${shadow ? '' : crownTop + snowOn}`);
  };
  if (felled) { material.name = 'Impostor felledTree'; material.customProgramCacheKey = () => 'felled-tree-pictures'; }
  return material;
}

/** 쓰러진 나무 그림의 재질. `target` 은 여섯 수종의 그림이다. */
export function felledPicture(target) {
  const material = farMaterial(target, new THREE.Vector4(0, 0, 0, reach), treeMode, false, true, true);
  instanceDither(material);
  return material;
}

const kits = new Set();
onSeason(season => {
  paint(season);
  for (const kit of kits) kit.dress(season);
});

/** The six tree kinds, their leaf and shoot pictures and their far pictures. Every planting of a scene shares one. */
export function treeKit(renderer) {
  const models = treeModels(), pictures = leafPictures(), twigs = twigPictures();
  // Every tile plants from these same models: a closing tile must not free them, nor the page drop their arrays.
  for (const { wood, leaves } of models) wood.userData.pooled = leaves.userData.pooled = true;
  let bare = seasonUniform.value === 3;
  let ready, drawn = 0;
  // 철을 이어서 바꾸면 마지막 그림만 남긴다. 압축이 실패하면 바이트 그대로 올린다.
  const pack = packsColours() ? (picture, pixels, width, height) => {
    const turn = ++drawn;
    ready = packBytes(pixels.slice(), width, height, { alpha: true }).then(levels => {
      if (turn !== drawn) return;
      if (levels) becomePacked(picture, levels, RGBA_ASTC_4x4_Format);
      else {
        picture.dispose();
        picture.image = { data: pixels, width, height };
        Object.assign(picture, { isCompressedTexture: false, isDataTexture: true, format: THREE.RGBAFormat, mipmaps: [], generateMipmaps: true, needsUpdate: true });
      }
    });
  } : undefined;
  const target = farPictures(renderer, models, pictures, twigs, bare, undefined, pack);
  const kit = {
    models, pictures, twigs, target, packed: ready, leaves: [], weather: makeWeather(), weatherAt: -1,
    /** Leaves or bare shoots for the season, near and far, and the shadows they cast. */
    dress(season) {
      if (bare !== (season === 3)) {
        bare = season === 3;
        farPictures(renderer, models, pictures, twigs, bare, target, pack);
      }
      kit.leaves.forEach((material, kind) => Object.assign(material, bareIn(kind, season) ? twigs : pictures));
      renderer.shadowMap.needsUpdate = true;
    },
    dispose() {
      kits.delete(kit);
      kit.weather.points.removeFromParent();
      kit.weather.dispose();
      for (const { wood, leaves } of models) { wood.dispose(); leaves.dispose(); }
      kit.felled.dispose();
      drawn++;
      target.dispose();
    },
  };
  // One leaf and one bark material a kind, shared by every planting of the kit.
  kit.leaves = models.map((_, kind) => leafMaterial(kind, bareIn(kind, seasonUniform.value) ? twigs : pictures));
  kit.barks = models.map((_, kind) => barkMaterial(kind));
  // 전투에서 쓰러진 나무가 멀리 있을 때의 그림(battle/felled-trees-view.js).
  kit.felled = felledPicture(target);
  kits.add(kit);
  return kit;
}

function leafMaterial(kind, textures) {
  const material = new THREE.MeshStandardMaterial({ ...textures, vertexColors: true, alphaTest: leafCut, side: THREE.DoubleSide, roughness: .78, alphaToCoverage: !touch });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { sway, treeKind: { value: kind }, treeTankLOD: treeMode, ...palette });
    shader.vertexShader = `uniform float sway, treeKind; uniform vec3 leafA[${kinds}], leafB[${kinds}]; varying vec3 treeLeaf; varying float treeGrainOut;
      ${placeHash}
      ${fadeVertex}
      ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float breeze = sway * 1.3 + instanceMatrix[3].x * .21 + position.y * 4.;
      transformed.xz += vec2(sin(breeze), cos(breeze * .8)) * .022 * position.y;
      float spot = placeHash(instanceMatrix[3].xz);
      treeLeaf = mix(leafA[int(treeKind + .5)], leafB[int(treeKind + .5)], spot);
      treeGrainOut = spot;
      ${fadeInAt}`);
    shader.fragmentShader = `uniform float season, treeKind; varying vec3 treeLeaf; varying float treeGrainOut; ${fadeIn} ${handOver}\n` + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      ${fadeOut}
      float leafGrey = diffuseColor.g;
      diffuseColor.rgb = season > 2.5 && treeKind > .5
        ? mix(vec3(.045, .038, .034), ${snowColor}, smoothstep(.12, .6, leafGrey))
        : diffuseColor.rgb * treeLeaf * 2.1;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = normalize(vNormal);
      float treeGrain = leafGrey - .5 + (treeGrainOut - .5) * .4;
      ${crownTop}
      ${snowOn}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // Sunlight that passes through the thin leaves.
      totalEmissiveRadiance += diffuseColor.rgb * vec3(.10, .12, .03) * (season > 2.5 && treeKind > .5 ? 0. : 1.);`);
  };
  material.customProgramCacheKey = () => 'tree-leaves';
  return material;
}

function barkMaterial(kind) {
  const material = new THREE.MeshStandardMaterial({ color: barkTones[kind], roughness: .95 });
  material.onBeforeCompile = shader => {
    shader.uniforms.season = seasonUniform;
    shader.uniforms.treeTankLOD = treeMode;
    shader.vertexShader = fadeVertex + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + fadeInAt);
    shader.fragmentShader = `uniform float season; ${fadeIn} ${handOver}\n` + shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + fadeOut).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float treeGrain = 0.;
      ${snowOn}`);
  };
  material.customProgramCacheKey = () => 'tree-bark';
  return material;
}

const sway = { value: 0 };
/** 전투에서 참이다. 모형과 그림의 몫을 거리 대신 lodDither 로 정한다. */
export const treeMode = { value: false };
// A modelled tree fades out by the dither over the last metres of its reach, where its picture fades in.
const fadeIn = 'varying float treeFadeIn;\n';
const fadeVertex = 'uniform bool treeTankLOD;\n' + fadeIn;
const fadeInAt = `treeFadeIn = treeTankLOD ? 0. : smoothstep(${reach - band}., ${reach}., distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz + vec3(0., length(instanceMatrix[1].xyz) * .5, 0.), cameraPosition));`;
const fadeOut = 'if (treeFadeIn > 0. && treeFadeIn > handDither()) discard;';

/** Every tree of the map. Trees near the eye are modelled, the rest are one picture each. `rowsOfTrees` holds x, y, z, spread, height, turn, variant (the kind) and tint. */
export const makeTrees = (...args) => drain(plantSteps(...args));

/** `makeTrees` 를 나무 `plantStep` 그루마다 쉬며 한다. */
export function* plantSteps(group, renderer, rowsOfTrees, kit) {
  // 조각 지도는 묶음을 모두 한 자리에서 보낸다(tile-world.js). 구역을 통째로 짓는 지도에서는 나무만 칸으로 나눠 보내므로 그 지도의 첫 묶음이 보내는 일까지 맡는다.
  const own = !kit;
  kit ??= Object.assign(treeKit(renderer), { spans: spanSender(renderer) });
  yield;
  const planted = yield* cellSteps(rowsOfTrees), { trees, cells } = planted;
  const handOver = new THREE.Vector4(0, 0, 0, -1), eyeAt = new THREE.Vector3(), tint = new THREE.Color(), season = seasonUniform.value;
  const crown = row => {
    tint.set(row.tint);
    if (row.sky !== undefined && seasonUniform.value === 1) {
      tint.r *= .83 + 1.85 * row.sky;
      tint.g *= .93 + 1.68 * row.sky;
      tint.b *= 1.10 + 1.86 * row.sky;
    }
    return tint;
  };
  const material = farMaterial(kit.target, handOver, treeMode, false, true), shade = farMaterial(kit.target, handOver, treeMode, true);
  instanceDither(material);
  slopeLit(material);
  const lit = [];
  trees.forEach((row, index) => { if (row.sky !== undefined) lit.push(index); });
  const far = yield* pictureSteps(group, planted, { material, shade, paint: crown, repaints: lit.length > 0 });
  // 심는 사이에 철이 바뀌었으면 하늘빛을 받는 나무만 다시 칠한다.
  if (seasonUniform.value !== season) far.repaint(lit);
  kit.spans?.attach(far.mesh);
  const near = yield* modelSteps(group, planted, far, { kit, crown, handOver });
  const stopLight = lit.length && onSeason(() => { far.repaint(lit); near.again(); });
  return {
    /** 전투에서 한 점 둘레의 나무를 쓰러뜨릴 때 그 자리를 비우고 나무의 줄을 준다. 그림자는 부른 쪽이 그 자리만 지운다(battle/shadow-patch.js). */
    fell(test, [nx, nz, within] = [0, 0, Infinity], buffer) {
      const felled = buffer ? undefined : [];
      for (const cell of cells) {
        if (cell.x0 > nx + within || cell.x1 < nx - within || cell.z0 > nz + within || cell.z1 < nz - within) continue;
        for (let index = cell.from, end = index + cell.count; index < end; index++) {
          const row = trees[index];
          if (Math.abs(row.x - nx) > within || Math.abs(row.z - nz) > within || row.felled || !test(row.x, row.z, row)) continue;
          row.felled = true;
          far.bury(index);
          near.fell(index);
          if (buffer) buffer.receive(row, buffer.tint.copy(crown(row)).multiplyScalar(slopeLight(row.slope)));
          else felled.push({ ...row, color: crown(row).clone().multiplyScalar(slopeLight(row.slope)) });
        }
      }
      return felled;
    },
    /** How far the eye is from what it looks at. Trees well behind that place stay. */
    keepClear(away = 36, crowns = false) { near.keepClear(away, crowns); },
    kit,
    dispose() {
      if (stopLight) stopLight();
      // 눈과 꽃잎은 나무 묶음이 함께 쓰는 한 벌이다. 떠나는 조각에서 떼어 두면 남은 조각이 다음 프레임에 받는다.
      const air = kit.weather?.points;
      if (air?.parent && air.parent === group.parent) air.removeFromParent();
      if (own) { kit.spans.close(); kit.dispose(); }
      // 원경 인스턴스는 이 묶음만 쓴다. 조각을 순회할 때 다시 해제하지 않는다.
      far.dispose();
    },
    update(camera, seconds, tank, time = seconds) {
      sway.value = seconds;
      treeMode.value = Boolean(tank);
      if (own) kit.spans.stand(camera, { touch });
      // The air of the season moves with the eye, once a frame for every planting of the kit.
      const air = kit.weather.points;
      if (!air.parent && group.parent) group.parent.add(air);
      // 움직임 줄이기에서는 시각이 늘 0이다. 그때도 상자는 눈을 따라간다.
      if (air.parent && (kit.weatherAt !== seconds || !seconds)) {
        kit.weatherAt = seconds;
        air.parent.worldToLocal(group.localToWorld(eyeAt.copy(camera.position)));
        kit.weather.update(eyeAt, seconds, !camera.isPerspectiveCamera || Boolean(camera.userData.mapHigh));
      }
      near.update(camera, treeMode.value, time);
    },
  };
}

/** Recorded street trees and the woods the land cover shows. */
export function treeRows(streetTrees, woods, ground, namsanGround) {
  return [
    ...streetTrees.map(tree => {
      const { form: { height }, spread, turn, variant, seed } = streetMetrics(tree);
      const { point: [x = 0, z = 0], baseY: y = 0 } = tree;
      return { x, y, z, spread, height, turn, variant, tint: tints[seed % tints.length] };
    }),
    ...woods.map(({ x, z, seed, species, canopy, low = 1 }) => {
      const variant = species ?? treeSpecies(undefined, seed, false);
      // Pines stand taller and narrower than the broadleaved trees around them.
      const height = (8.5 + (seed >>> 5) % 50 / 10) * (variant === 0 ? 1.12 : 1) * low;
      const spread = height * (.50 + seed % 10 / 70) * (variant === 0 ? .86 : 1);
      // Namsan oaks and acacias meet at the planting pitch. Keep smaller trees distinct.
      const width = canopy ? Math.max(spread, Math.min(canopy, spread * 1.2)) : spread;
      const row = { x, y: ground(x, z) - .3, z, height, spread: width, turn: seed % 628 / 100, variant, tint: tints[seed % tints.length] };
      // Broadleaved crowns on the southeast slopes of Namsan catch warm sky light.
      if (namsanGround && canopy) {
        const slope = (namsanGround(x - 18, z - 10) - namsanGround(x + 18, z + 10)) / 41.18;
        const high = THREE.MathUtils.smoothstep(row.y, 122, 165);
        row.sky = THREE.MathUtils.smoothstep(slope, 0, .30) * high - .22 * (1 - high);
      }
      return row;
    }),
  ];
}

/** Top of the crown over a point. */
export const crownIndex = rows => drain(crownSteps(rows));

export function* crownSteps(rows) {
  const cell = 3, tops = new Map(), key = (x, z) => Math.round(x / cell) * 8192 + Math.round(z / cell);
  const cover = (index, end) => { for (; index < end; index++) {
    const { x, y, z, height } = rows[index];
    for (const dx of [-cell, 0, cell]) for (const dz of [-cell, 0, cell]) {
      if (dx && dz) continue;
      const at = key(x + dx, z + dz);
      tops.set(at, Math.max(tops.get(at) ?? -Infinity, y + height));
    }
  } };
  for (let from = 0; from < rows.length; from += plantStep * 2) { cover(from, Math.min(rows.length, from + plantStep * 2)); yield; }
  return (x, z) => tops.get(key(x, z)) ?? -Infinity;
}
