import { instanceDither, stepLod } from './lod.js';
import * as THREE from 'three';
import { hashId, treeForm } from '../mapped/spatial.js';
import { treeSpecies } from '../mapped/tree-species.js';
import { slopeAttribute, slopeLight, slopeLit } from './relief.js';
import { onSeason, seasonUniform } from './season.js';
import { leafPictures, skeletons, treeModels, twigPictures } from './tree-model.js';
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
// 휴대폰과 태블릿은 60m에서 나무 그림으로 바꾼다. 그 거리의 10m 나무는 휴대폰에서 80화소이고 그림 한 칸도 80화소다.
const leafCut = .42, reach = touch ? 60 : 82, band = 3;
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

const crownWidths = [.92, 1.05, 1.0, 1.2, .78, .96];
// 조각을 여는 동안에는 수종과 크기만 필요하다. 가지의 좌표는 정밀 모형을 요청할 때 계산한다.
function streetMetrics(tree) {
  const form = treeForm(tree), seed = hashId(tree.id), variant = streetKind(tree);
  return { form, seed, variant, turn: seed % 628 / 100, spread: form.radius * crownWidths[variant] };
}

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

/** The kind of a recorded street tree from its species name (Seoul's street tree list). Others take a street tree's usual kinds. */
function streetKind(tree) {
  const name = tree.speciesCode ?? '';
  if (/은행/.test(name)) return 4;
  if (/벚|살구|매화|꽃사과|자두|복숭아/.test(name)) return 3;
  if (/소나무|반송|금강송|향나무|주목|메타세쿼이아|잣나무|전나무|히말라야/.test(name)) return 0;
  if (/단풍|복자기|신나무|공작/.test(name)) return 5;
  if (/참나무|상수리|갈참|신갈|졸참|굴참/.test(name)) return 1;
  if (name && !/^TRE/.test(name)) return 1;
  return [1, 1, 5, 3, 4][(hashId(tree.id) >>> 8) % 5];
}

/**
 * Draws each kind from eight sides and three heights into one picture: how much leaf (red) and wood (green) a pixel holds.
 * One kind's band at a time goes through a small multisampled target, so drawing it never holds the whole picture four times over.
 * 압축하는 기기는 밴드마다 픽셀을 읽어 `packed` 로 넘기고, 다 담기면 같은 텍스처에 채운다.
 */
function farPictures(renderer, models, pictures, twigs, bare, picture, packed) {
  const band = rows.length * tile, target = new THREE.WebGLRenderTarget(tile * columns, band, { samples: 4 });
  const width = tile * columns, height = band * kinds, pixels = packed && new Uint8Array(width * height * 4);
  picture ??= Object.assign(packed ? new THREE.CompressedTexture([], width, height, RGBA_ASTC_4x4_Format) : new THREE.FramebufferTexture(width, height), { generateMipmaps: !packed, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), middle = new THREE.Vector3(0, .5, 0);
  const channel = (material, out) => { material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <colorspace_fragment>', `gl_FragColor.rgb = ${out};`); }; return material; };
  const bark = channel(new THREE.MeshBasicMaterial({ color: '#a0a0a0' }), 'vec3(0., sqrt(gl_FragColor.g), 0.)');
  const lit = list => channel(new THREE.MeshBasicMaterial({ ...list, vertexColors: true, alphaTest: leafCut, side: THREE.DoubleSide }), 'vec3(sqrt(gl_FragColor.g), 0., 0.)');
  const leaf = lit(pictures), shoot = lit(twigs);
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

const facing = shadow => `
  // A tile's trees stand in its own metres; the picture faces the eye in the scene's.
  vec3 own = instanceMatrix[3].xyz, foot = (modelMatrix * vec4(own, 1.)).xyz;
  float spread = length(instanceMatrix[0].xyz), tall = length(instanceMatrix[1].xyz);
  vec3 toEye = ${shadow ? 'vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)' : 'isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : normalize(cameraPosition - foot - vec3(0., tall * .5, 0.))'};
  float rise = clamp(toEye.y, 0., .97), level = sqrt(1. - rise * rise);
  float upward = viewMatrix[1].y < 0. ? -1. : 1.;
  vec4 mvPosition = viewMatrix * vec4(foot + vec3(0., tall * .5, 0.), 1.);
  mvPosition.xy += position.xy * vec2(2. * spread * ${frame.wide}, upward * (${frame.tall} * tall * level + 2. * ${frame.wide} * spread * rise));
  float row = rise < ${rows[1]} ? (rise - ${rows[0]}) / ${(rows[1] - rows[0]).toFixed(2)} : 1. + (rise - ${rows[1]}) / ${(rows[2] - rows[1]).toFixed(2)};
  row = clamp(row, 0., 1.999);
  // The side of the tree the eye sees, in the tree's own turn.
  float turned = atan(-instanceMatrix[0].z, instanceMatrix[0].x);
  float side = fract((atan(toEye.x, toEye.z) - turned) / 6.2831853) * ${columns}.;
  treeUv = vec4(position.x + .5, position.y + .5, row, side);
  treeKindOut = treeKind;
  ${shadow ? '' : `float spot = placeHash(own.xz);
  treeLeaf = mix(leafA[int(treeKind + .5)], leafB[int(treeKind + .5)], spot);
  treeGrainOut = spot;`}
  gl_Position = projectionMatrix * mvPosition;
  // The modelled trees around the eye take the place of these: over the last ${band} m of their reach the two are dithered on the screen.
  ${shadow ? `if (!treeTankLOD && distance(own.xz, nearTrees.xy) < nearTrees.z - ${(band / 2).toFixed(2)}) gl_Position = vec4(2., 2., 2., 1.);`
    : `treeFadeOut = nearTrees.z > 0. && !treeTankLOD ? smoothstep(nearTrees.z - ${band.toFixed(2)}, nearTrees.z, distance(foot.xz, cameraPosition.xz)) : 1.;
  // 전투에서 모형이 다 나타난 나무의 그림은 점묘가 화소를 모두 버린다. 꼭짓점에서 접어 칠하지 않는다. 그림자는 그대로 드리운다.
  if (treeFadeOut <= 0. || lodDither <= -2.) gl_Position = vec4(2., 2., 2., 1.);`}`;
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

function farMaterial(target, nearTrees, tankLOD, shadow, sharp) {
  const material = shadow ? new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ roughness: .95, alphaTest: .36, alphaToCoverage: sharp && !touch, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { treePictures: { value: target }, nearTrees: { value: nearTrees }, treeTankLOD: tankLOD, ...palette });
    shader.vertexShader = `attribute float treeKind; varying vec4 treeUv; varying float treeKindOut; uniform vec3 nearTrees; uniform bool treeTankLOD;
      ${shadow ? '' : `uniform vec3 leafA[${kinds}], leafB[${kinds}]; varying vec3 treeLeaf; varying float treeGrainOut, treeFadeOut; ${placeHash}`}
      ` + shader.vertexShader.replace('#include <project_vertex>', facing(shadow));
    shader.fragmentShader = `varying vec4 treeUv; varying float treeKindOut; uniform sampler2D treePictures; ${handOver}
      ${shadow ? '' : 'varying vec3 treeLeaf; varying float treeGrainOut, treeFadeOut; uniform float season;'}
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
        vec2 dome = (vec2(treeUv.x, treeUv.y) - vec2(.5, .56)) * vec2(1.75, 1.7);
        normal = normalize(vec3(dome, .52) + (viewMatrix * vec4(0., .34, 0., 0.)).xyz);
        float treeGrain = treeGrainOut - .5;
        ${shadow ? '' : crownTop + snowOn}`);
  };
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
      drawn++;
      target.dispose();
    },
  };
  // One leaf and one bark material a kind, shared by every planting of the kit.
  kit.leaves = models.map((_, kind) => leafMaterial(kind, bareIn(kind, seasonUniform.value) ? twigs : pictures));
  kit.barks = models.map((_, kind) => barkMaterial(kind));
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

const sway = { value: 0 }, treeMode = { value: false };
// A modelled tree fades out by the dither over the last metres of its reach, where its picture fades in.
const fadeIn = 'varying float treeFadeIn;\n';
const fadeVertex = 'uniform bool treeTankLOD;\n' + fadeIn;
const fadeInAt = `treeFadeIn = treeTankLOD ? 0. : smoothstep(${reach - band}., ${reach}., distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xz, cameraPosition.xz));`;
const fadeOut = 'if (treeFadeIn > 0. && treeFadeIn > handDither()) discard;';

/** 앞에서부터 `n`개만 올린다. 부르는 쪽은 그 `n`개를 모두 다시 적은 뒤라, 아직 올리지 않은 앞선 구간은 지워도 된다. */
function sendFront(attribute, n) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, n * attribute.itemSize);
  attribute.needsUpdate = true;
}

/** Every tree of the map. Trees near the eye are modelled, the rest are one picture each. `rowsOfTrees` holds x, y, z, spread, height, turn, variant (the kind) and tint. */
export const makeTrees = (...args) => drain(plantSteps(...args));

const plantStep = 700;
/** `makeTrees` 를 나무 `plantStep` 그루마다 쉬며 한다. 남산 조각에는 나무가 오천 그루다. */
export function* plantSteps(group, renderer, rowsOfTrees, kit) {
  const own = !kit;
  kit ??= treeKit(renderer);
  const { models, target } = kit;
  const nearTrees = new THREE.Vector3(0, 0, -1), ahead = new THREE.Vector3(), around = new THREE.Vector2(), eyeAt = new THREE.Vector3();
  const far = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), farMaterial(target, nearTrees, treeMode, false, true), rowsOfTrees.length);
  far.customDepthMaterial = farMaterial(target, nearTrees, treeMode, true);
  const distantDither = new THREE.InstancedBufferAttribute(new Float32Array(rowsOfTrees.length), 1);
  far.geometry.setAttribute('lodDither', distantDither);
  instanceDither(far.material);
  const slopes = slopeAttribute(rowsOfTrees.length);
  rowsOfTrees.forEach(({ slope }, index) => { if (slope) slopes.setXY(index, Math.max(-1, Math.min(1, slope[0])), Math.max(-1, Math.min(1, slope[1]))); });
  far.geometry.setAttribute('treeSlope', slopes);
  slopeLit(far.material);
  far.geometry.setAttribute('treeKind', new THREE.InstancedBufferAttribute(Float32Array.from(rowsOfTrees, row => row.variant), 1));
  // 나무가 없는 조각도 색 배열을 갖는다. 없으면 셰이더가 달라져 그런 조각이 처음 설 때 새로 엮는다.
  if (!rowsOfTrees.length) far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(), 3);
  const model = new THREE.Object3D(), tint = new THREE.Color(), bounds = new THREE.Box2(), foot = new THREE.Vector2(), season = seasonUniform.value;
  const lit = [];
  const crown = row => {
    tint.set(row.tint);
    if (row.sky !== undefined && seasonUniform.value === 1) {
      tint.r *= .83 + 1.85 * row.sky;
      tint.g *= .93 + 1.68 * row.sky;
      tint.b *= 1.10 + 1.86 * row.sky;
    }
    return tint;
  };
  const plant = (index, end) => { for (; index < end; index++) {
    const row = rowsOfTrees[index];
    model.position.set(row.x, row.y, row.z);
    model.rotation.y = row.turn;
    model.scale.set(row.spread, row.height, row.spread);
    model.updateMatrix();
    far.setMatrixAt(index, model.matrix);
    if (row.sky !== undefined) lit.push(index);
    far.setColorAt(index, crown(row));
    bounds.expandByPoint(foot.set(row.x, row.z));
  } };
  for (let from = 0; from < rowsOfTrees.length; from += plantStep) { yield; plant(from, Math.min(rowsOfTrees.length, from + plantStep)); }
  yield;
  // 심는 사이에 철이 바뀌었으면 하늘빛을 받는 나무만 다시 칠한다.
  if (seasonUniform.value !== season) for (const index of lit) far.setColorAt(index, crown(rowsOfTrees[index]));
  const stopLight = lit.length && onSeason(() => {
    for (const index of lit) far.setColorAt(index, crown(rowsOfTrees[index]));
    far.instanceColor.needsUpdate = true;
    nearTrees.z = 0;
  });
  // The modelled trees copy their placing from the far pictures', which the page keeps.
  const placing = far.instanceMatrix.array;
  // 쓰러진 나무는 행렬을 땅속으로 보내므로 심은 자리에서 잰 구를 계속 쓴다. 휴대폰과 태블릿만 시야 밖 조각의 나무를 건너뛴다.
  if (touch) {
    const box = new THREE.Box3(), spot = new THREE.Vector3();
    let size = 0;
    for (const { x, y, z, spread, height } of rowsOfTrees) { box.expandByPoint(spot.set(x, y, z)); size = Math.max(size, spread, height); }
    far.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    far.boundingSphere.radius += size * 1.5;
  } else far.frustumCulled = false;
  far.castShadow = far.receiveShadow = true;
  far.name = 'Distant trees';
  group.add(far);

  // The modelled trees get room for every tree here the first time a close camera comes within their reach of one.
  // Until then each holds one, so the materials join the picture with the rest.
  let roomy = false;
  const pools = models.map(({ wood, leaves }, kind) => {
    return [[wood, kit.barks[kind]], [leaves, kit.leaves[kind]]].map(([geometry, material]) => {
      const body = new THREE.BufferGeometry();
      const attributes = Object.entries(geometry.attributes);
      body.setIndex(geometry.index);
      for (const [name, attribute] of attributes) body.setAttribute(name, attribute);
      // 다른 조각과 철마다 다시 그리는 나무 그림이 같은 정점과 인덱스를 쓴다.
      body.userData.whole = true;
      geometry.boundingBox ?? geometry.computeBoundingBox();
      geometry.boundingSphere ?? geometry.computeBoundingSphere();
      body.boundingBox = geometry.boundingBox;
      body.boundingSphere = geometry.boundingSphere;
      body.addEventListener('dispose', () => {
        body.setIndex(null);
        for (const [name] of attributes) body.deleteAttribute(name);
      });
      body.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
      if (geometry === leaves) { body.setAttribute('treeSlope', slopeAttribute(1)); slopeLit(material); }
      const mesh = new THREE.InstancedMesh(body, material, 1);
      mesh.name = geometry === wood ? 'Near tree trunks' : 'Near trees';
      instanceDither(material);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.setColorAt(0, tint);
      mesh.visible = false;
      group.add(mesh);
      return mesh;
    });
  });

  let depth = 36, clearCrowns = false, fighting = false, fading = false, idle = false, states;
  const counts = new Int32Array(kinds), slots = new Int32Array(kinds), stale = new Uint8Array(kinds), center = new THREE.Vector2();
  return {
    /** 전투에서 한 점 둘레의 나무를 쓰러뜨릴 때 그 자리를 비우고 나무의 줄을 준다. */
    fell(test, [nx, nz, near] = [0, 0, Infinity], buffer) {
      const felled = buffer ? undefined : [];
      let changed = false;
      rowsOfTrees.forEach((row, index) => {
        if (Math.abs(row.x - nx) > near || Math.abs(row.z - nz) > near || row.felled || !test(row.x, row.z)) return;
        row.felled = true;
        // The far picture and the modelled tree both copy this matrix. The rows stay in order.
        placing.fill(0, index * 16, index * 16 + 16);
        placing[index * 16 + 13] = -1e5;
        far.instanceMatrix.addUpdateRange(index * 16, 16);
        changed = true;
        if (buffer) buffer.receive(row, buffer.tint.copy(crown(row)).multiplyScalar(slopeLight(row.slope)));
        else felled.push({ ...row, color: crown(row).clone().multiplyScalar(slopeLight(row.slope)) });
      });
      if (changed) { far.instanceMatrix.needsUpdate = true; nearTrees.z = 0; renderer.shadowMap.needsUpdate = true; }
      return felled;
    },
    /** How far the eye is from what it looks at. Trees well behind that place stay. */
    keepClear(away = 36, crowns = false) {
      clearCrowns = crowns && away < 36;
      depth = Math.min(36, away + 1.5);
      nearTrees.z = 0;
    },
    kit,
    dispose() {
      if (stopLight) stopLight();
      // 눈과 꽃잎은 나무 묶음이 함께 쓰는 한 벌이다. 떠나는 조각에서 떼어 두면 남은 조각이 다음 프레임에 받는다.
      const air = kit.weather?.points;
      if (air?.parent && air.parent === group.parent) air.removeFromParent();
      if (own) kit.dispose();
      // 원경 인스턴스는 이 묶음만 쓴다. 조각을 순회할 때 다시 해제하지 않는다.
      far.removeFromParent();
      far.dispose();
      far.geometry.dispose();
      far.material.dispose();
      far.customDepthMaterial.dispose();
    },
    update(camera, seconds, tank, time = seconds) {
      sway.value = seconds;
      const battle = Boolean(tank);
      treeMode.value = battle;
      const { x, z } = tank ?? camera.position, close = camera.isPerspectiveCamera;
      // The air of the season moves with the eye, once a frame for every planting of the kit.
      const air = kit.weather.points;
      if (!air.parent && group.parent) group.parent.add(air);
      if (air.parent && kit.weatherAt !== seconds) {
        kit.weatherAt = seconds;
        air.parent.worldToLocal(group.localToWorld(eyeAt.copy(camera.position)));
        kit.weather.update(eyeAt, seconds);
      }
      const still = battle === fighting && !fading && close === nearTrees.z > 0 && (!close || Math.hypot(x - around.x, z - around.y) < (battle ? 2 : 7));
      // 전투에서는 먼 나무 그림이 가까운 나무 자리에도 그림자를 드리운다. 터치 기기는 모형의 그림자를 겹쳐 그리지 않는다.
      if (touch && battle !== fighting) for (const pool of pools) for (const mesh of pool) mesh.castShadow = !battle;
      // 탐색은 고를 때마다, 전투는 켜지거나 나무가 달라졌을 때만 모든 수종을 다시 채운다. 그 밖의 전투에서는 옅기가 달라진 나무가 든 수종만 채운다.
      const every = !battle || battle !== fighting || close !== nearTrees.z > 0;
      if (battle !== fighting) {
        distantDither.array.fill(0); distantDither.needsUpdate = true;
        slots.fill(0);
        if (states) for (const state of states) state.time = undefined;
        idle = false;
      }
      fighting = battle;
      // The hand-over follows the eye every frame; the modelled trees are chosen again after it moves 7 m.
      nearTrees.set(x, z, close ? reach : -1);
      if (still) return;
      around.set(x, z);
      // 모든 나무가 먼 그림이고 조각이 닿지 않는 곳에 있으면 바뀔 것이 없다.
      if (idle && !every && bounds.distanceToPoint(center.set(x, z)) >= reach * 1.075) return;
      const filled = !roomy;
      if (!roomy) {
        if (!close || bounds.distanceToPoint(center.set(x, z)) >= reach * (battle ? 1.075 : 1)) return;
        roomy = true;
        pools.forEach((pool, kind) => {
          const capacity = Math.max(1, rowsOfTrees.filter(row => row.variant === kind).length);
          for (const mesh of pool) {
            mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
            mesh.geometry.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
            if (mesh.geometry.attributes.treeSlope) mesh.geometry.setAttribute('treeSlope', slopeAttribute(capacity));
          }
        });
      }
      stale.fill(Number(every || filled));
      fading = false;
      let handed = false;
      if (battle) states ??= rowsOfTrees.map(() => ({ near: false, fade: 0 }));
      camera.getWorldDirection(ahead);
      // A tree right before the eye would hide the place it looks at.
      const inSight = row => {
        const dx = row.x - x, dz = row.z - z, away = dx * ahead.x + dz * ahead.z;
        return away > -5 && away < depth + (clearCrowns ? row.spread : 0) && Math.abs(dx * ahead.z - dz * ahead.x) < 4 + row.spread && row.y + row.height > camera.position.y + ahead.y * away - 3;
      };
      if (battle && close) {
        idle = true;
        rowsOfTrees.forEach((row, index) => {
          if (row.felled) return;
          const state = states[index], before = state.fade, blend = stepLod(state, Math.hypot(row.x - x, row.z - z), reach, time), share = Math.fround(-1 - blend);
          if (distantDither.array[index] !== share) { distantDither.array[index] = share; handed = true; }
          if (blend !== before) stale[row.variant] = 1;
          fading ||= blend !== Number(state.near);
          if (state.near || blend) idle = false;
        });
      }
      for (let kind = 0; kind < kinds; kind++) if (stale[kind]) counts[kind] = 0;
      if (close) rowsOfTrees.forEach((row, index) => {
        if (row.felled || !stale[row.variant]) return;
        const blend = battle ? states[index].fade : 0;
        if (battle ? blend <= 0 : Math.hypot(row.x - x, row.z - z) >= reach + 8 || inSight(row)) return;
        const pool = pools[row.variant];
        for (const mesh of pool) {
          const { array } = mesh.instanceMatrix;
          for (let k = 0, from = index * 16, to = counts[row.variant] * 16; k < 16; k++) array[to + k] = placing[from + k];
          mesh.geometry.attributes.lodDither.array[counts[row.variant]] = battle ? 1 + blend : 0;
        }
        pool[0].setColorAt(counts[row.variant], tint.set(0xffffff));
        pool[1].setColorAt(counts[row.variant], crown(row));
        const { array: slope } = pool[1].geometry.attributes.treeSlope, slot = counts[row.variant] * 2;
        slope[slot] = slopes.array[index * 2];
        slope[slot + 1] = slopes.array[index * 2 + 1];
        counts[row.variant]++;
      });
      if (handed) distantDither.needsUpdate = true;
      pools.forEach((pool, kind) => stale[kind] && pool.forEach(mesh => {
        const count = counts[kind], capacity = mesh.instanceMatrix.count;
        slots[kind] = battle && !touch ? Math.max(slots[kind], Math.min(capacity, Math.ceil(count / 8) * 8)) : count;
        mesh.count = slots[kind];
        for (let i = count; i < mesh.count; i++) mesh.instanceMatrix.array[i * 16 + 12] = 1e7;
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) return;
        const { lodDither, treeSlope } = mesh.geometry.attributes;
        sendFront(mesh.instanceMatrix, mesh.count);
        sendFront(mesh.instanceColor, mesh.count);
        sendFront(lodDither, mesh.count);
        if (treeSlope) sendFront(treeSlope, mesh.count);
      }));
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
