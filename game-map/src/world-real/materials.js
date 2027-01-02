import * as THREE from 'three';
import { imageTexture, surfaceMaps } from '../surfaces.js';
import { seeded } from '../layout.js';
import { districtPalette } from '../mapped/spatial.js';
import { facadeMaterial } from './facade-material.js';
import { mergedSkinMaterial } from './factory/facade-skin.js';
import laneColors from './lane-colors.json' with { type: 'json' };
import windows from './factory/windows.json' with { type: 'json' };
import { loadFinishLibrary } from './factory/finish-library.js';
import { closePlanWorker, planTextures } from './plan-textures.js';
import { layerBytes } from '../mapped/load-scene.js';
import { detailTexture } from './surface-texture.js';
import { receiveContact } from './contact-receiver.js';
import { pavingColors } from './street-surface.js';
import { composeTerrain } from './terrain-shader.js';
import { snowOn } from './season.js';
import { keepThin } from './thin-parts.js';
import { plainLand } from './plain-land.js';
import { packLayers, packPictures } from '../pictures/pack.js';
import { sizes, touch } from './picture-size.js';
import { staged } from './stage-paint.js';
import { farColour, farRoof, farTile } from './wall-far.js';
import { farAsphalt, farConcrete, farSteel, farStone } from './far-spans.js';
import { fixturePaint } from './detail-range/look.js';

// The photographed concrete is yellow. Dividing by its average colour lets a hex value name the finished surface.
const concreteAverage = new THREE.Color('#8b826e');
export const onConcrete = (hex, strength = 1) => {
  const color = new THREE.Color(hex);
  return color.setRGB(...['r', 'g', 'b'].map(key => color[key] / THREE.MathUtils.lerp(1, concreteAverage[key], strength)));
};
const painted = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 };
// 상판은 화면의 깊이를 한 화소의 기울기만큼 앞으로 당긴다. 상판보다 0.17m 높은 보도와 중앙분리대도 같이 당기지 않으면 멀리서 상판에 덮인다.
const deckPull = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
const material=options=>new THREE.MeshStandardMaterial(options);
/** 길에 칠한 줄. 터치 기기는 표본이 하나라 한 화소보다 가는 줄을 한 화소 굵기로 지킨다. */
const thinPaint = options => { const paint = plainLand(material({ side: THREE.DoubleSide, ...painted, ...options })); return touch ? keepThin(paint, 'strips') : paint; };
/** A painted roof: seams between the coats, worn patches down to the concrete and dark stains where rain stands. */
export function flatRoof(surface, detail) {
  // 한 면만 있는 재질은 그림자를 그릴 때 뒷면만 쓰인다. 위를 보는 지붕은 해 쪽에서 통째로 빠져, 그림자가 건물 깊이만큼 짧아진다.
  surface.shadowSide = THREE.FrontSide;
  surface.userData.extraTextures = [detail];
  surface.defines = { USE_UV: '' };
  surface.onBeforeCompile = shader => {
    shader.uniforms.roofDetail = { value: detail };
    // The roof's own colour comes on its corners and goes in before the worn patches, as a material colour did.
    shader.fragmentShader = 'uniform sampler2D roofDetail;\n' + shader.fragmentShader.replace('#include <color_fragment>', '').replace('#include <map_fragment>', `
      #include <color_fragment>
      vec2 roofAt = vUv * 10.;
      vec4 wide = texture2D(roofDetail, roofAt / 31.), worn = texture2D(roofDetail, mat2(.88,.48,-.48,.88) * roofAt / 8.7);
      float nearRoof = 1. - smoothstep(.04, .30, max(length(dFdx(roofAt)), length(dFdy(roofAt))));
      float bare = smoothstep(.52, .74, wide.r * .55 + worn.g * .45), pool = smoothstep(.56, .78, wide.b * .7 + worn.r * .3);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .33, .30), bare * .30);
      diffuseColor.rgb *= (.80 + .34 * worn.r) * mix(1., .76, pool);
      diffuseColor.rgb *= 1. - .22 * nearRoof * smoothstep(.475, .492, abs(fract(roofAt.x / 1.05) - .5));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .34, pool);');
  };
  return staged(surface, 'roof', farRoof(detail));
}

/** 기와지붕. 색은 꼭짓점에 있다. */
export const tiledRoof = concrete => snowOn(staged(material({ ...concrete, color: '#ffffff', roughness: .78, side: THREE.DoubleSide, vertexColors: true }), 'roof', farTile), .8);

/** Rubble laid in rough courses, five metres of it to each side of the picture. */
function stoneWall() {
  const map = imageTexture(sizes.stone, (ctx, side) => {
    // 등급마다 같은 돌을 같은 자리에 그리고 픽셀 수만 다르다.
    const size = 1024, random = seeded(9127), rows = 15;
    ctx.scale(side / size, side / size);
    ctx.fillStyle = '#6b665c';
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < rows; row++) for (let x = -random() * size * .06; x < size;) {
      const wide = size * (.05 + random() * .09), y = (row + random() * .12) * size / rows, tall = size / rows * (.92 + random() * .08), tone = 122 + random() * 46, cut = tall * .12;
      for (const [inset, light] of [[.5, .80], [2, 1.08], [4, 1]]) {
        const at = inset * size / 1024;
        ctx.fillStyle = `rgb(${[1, .955, .87].map(part => Math.min(255, tone * light * part)).join()})`;
        ctx.beginPath();
        ctx.roundRect(x + at, y + at, wide - at * 2, tall - at * 2, cut);
        ctx.fill();
      }
      for (let spot = 0; spot < 14; spot++) { ctx.fillStyle = random() > .5 ? '#ffffff14' : '#00000018'; ctx.fillRect(x + random() * wide * .9, y + random() * tall * .9, 2 + random() * wide * .25, 1 + random() * 5); }
      x += wide;
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return staged(material({ map, bumpMap: map, bumpScale: 2.4, roughness: .94 }), 'landmark', farColour());
}

const steel = { color: '#53645d', roughness: .52, metalness: .44 };
const poured = concrete => material({ ...concrete, color: onConcrete('#a9aba6'), roughness: .7, side: THREE.DoubleSide, shadowSide: THREE.BackSide });

/** A bridge carries the same asphalt as the street before it. */
export function roadDeck(surface, detail, kind) {
  surface.userData.extraTextures = [detail];
  surface.onBeforeCompile = shader => {
    shader.uniforms.deckDetail = { value: detail };
    shader.fragmentShader = `uniform sampler2D deckDetail;\n${pavingColors}` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 deckAt = vMapUv * 10.;
      diffuseColor.rgb = asphaltColor(deckDetail, deckAt, dFdx(deckAt), dFdy(deckAt), 0., 1. - smoothstep(.03, .22, max(length(dFdx(deckAt)), length(dFdy(deckAt))))) * vec3(1., .95, .90);`);
  };
  surface.customProgramCacheKey = () => 'road-deck';
  return staged(surface, kind, farAsphalt(detail));
}

// Metres of ground beyond the region that share its fine street plan.
const nearGround = 150;

/** 땅에 쓰는 표면 그림과 그 역할. */
export const groundSurfaces = [['land',['map','normalMap']],['concrete',['map','normalMap','roughnessMap']],['grass',['map','normalMap','roughnessMap']]];

async function surfaces(renderer) {
  const results=await Promise.allSettled([
    ...groundSurfaces.map(([name,roles])=>surfaceMaps(renderer,name,roles,[1,1])),
  ]);
  if (results.some(result=>result.status==='rejected')) {
    for(const result of results)if(result.status==='fulfilled')for(const texture of Object.values(result.value))texture.dispose();
    throw new Error('지도 표면 재질을 열 수 없습니다.');
  }
  return results.map(result=>result.value);
}

/** What every part of the map is made of, apart from the ground that reads a plan. `contact` is the plan the street material reads its contact shade from. */
function madeOf(renderer, [land, concrete, turf], contact, walls, finishes) {
  // Every flat roof shares one material and every tiled roof another; each roof's colour is on its corners.
  const roofTile = tiledRoof(concrete);
  const groundOptions = { ...land, normalScale: new THREE.Vector2(.48,.48), roughness: .89, vertexColors: true };
  const detail = detailTexture(renderer);
  // 설정이 있는 서울 건물은 마감 배열 재질 하나를 쓴다. 창 종류는 꼭짓점이 고른다. 광주는 지금 12종뿐이다.
  const tiles = new Map(), facades = [...districtPalette.map((palette, index) => facadeMaterial(palette, index, concrete.normalMap, detail, tiles)), ...!finishes ? [] : Array(windows.length).fill(mergedSkinMaterial(finishes, detail))];
  const roof = snowOn(flatRoof(material({ color: '#ffffff', roughness: .88, vertexColors: true }), detail));
  const footway = kind => staged(material({ color: '#a5a298', roughness: .88, side: THREE.DoubleSide, ...deckPull }), kind, farStone);
  // `map`은 상판의 자리(vMapUv)를 얻는 데만 쓴다. 아스팔트 글이 빠져도 콘크리트 사진은 나오지 않는다.
  const asphalt = kind => roadDeck(material({ map: detail, color: '#4b4c4d', roughness: .9, ...deckPull }), detail, kind);
  const gardenWall = material({ ...concrete, color: onConcrete('#9c948a'), roughness: .9 });
  const brookWall = staged(material({ ...concrete, color: onConcrete('#9c948a'), roughness: .9 }), 'fence', farConcrete);
  const fortress = walls ? stoneWall() : gardenWall;
  // 한옥의 기와와, 그 기와를 얹은 성벽의 윗면. 성벽은 명소라 한옥보다 멀리까지 선다.
  const hallTile = kind => staged(material({ ...concrete, color: onConcrete('#555552'), roughness: .9, envMapIntensity: .35, side: THREE.DoubleSide }), kind, farTile);
  // The sunny face casts the shadow, so no light slips under the foot of a wall.
  for (const wall of [...new Set(facades), gardenWall, brookWall, fortress]) wall.shadowSide = THREE.FrontSide;
  return {
    groundOptions, turf, detail, wet: { value: 0 },
    riverbed: land.map,
    street: receiveContact(material({ ...concrete,color: onConcrete('#6b6a67'), roughness: .93 }), contact),
    // 경계석. 땅에 붙은 돌이라 땅과 같은 거리에서 읽는 수를 줄인다.
    kerb: plainLand(material({ color: '#a5a298', roughness: .88, side: THREE.DoubleSide })),
    footway: footway('bridge'),
    laneWhite: thinPaint({ color: laneColors.laneWhite, roughness: .85 }),
    laneYellow: thinPaint({ color: laneColors.laneYellow, roughness: .78 }),
    // 세 색의 차선을 한 번에 그리는 재질. 색은 꼭짓점에 있다. 터치 기기의 조각만 쓴다.
    lanes: thinPaint({ vertexColors: true, roughness: .82 }),
    // Bus lanes (Seoul's recorded lane paint).
    laneBlue: thinPaint({ color: laneColors.laneBlue, roughness: .78 }),
    bridge: poured(concrete),
    // 건물의 기초와 무너진 층의 바닥판. 색은 `bridge` 와 같고, 벽과 같은 거리에서 LOD 와 임포스터로 바뀐다.
    // 기와처럼 콘크리트 그림을 읽는 다른 재질과 먼 셰이더가 섞이지 않게 제 이름을 준다. three.js 는 이름과 설정이 같으면 먼저 엮은 셰이더를 쓴다.
    foundation: staged(Object.assign(poured(concrete), { customProgramCacheKey: () => 'foundation' }), 'wall', farConcrete),
    // 징검돌. 색은 `bridge` 와 같고, 거리마다 고르는 묶음의 셰이더가 붙어 따로 둔다.
    stone: poured(concrete),
    // 다리와 고가의 콘크리트. 색은 `bridge`(담장과 거리 기록)와 같고, 멀어지면 LOD 와 임포스터로 바뀐다.
    span: staged(poured(concrete), 'bridge', farConcrete),
    // 한강 다리의 아치, 트러스, 주탑, 거더(han-structures.js). 색은 꼭짓점에 있다.
    spanPaint: staged(material({ vertexColors: true, roughness: .62, metalness: .2, side: THREE.DoubleSide }), 'bridge', farColour()),
    deck: asphalt('bridge'),
    // 무너지는 상판의 조각. 모습은 다리와 같고 조건표의 줄만 다르다.
    fallenDeck: asphalt('deck'), fallenSpan: staged(poured(concrete), 'deck', farConcrete), fallenFootway: footway('deck'), fallenMetal: staged(material(steel), 'deck', farSteel),
    gardenWall, fortress,
    // 하천의 옹벽. 모습은 `gardenWall` 과 같고, 멀어지면 LOD 와 임포스터로 바뀐다.
    brookWall,
    hallRoof: hallTile('roof'), fortressCap: hallTile('landmark'),
    // 한옥의 나무 벽. 색은 꼭짓점에 있고, 멀어지면 벽과 같은 자리에서 LOD 와 임포스터로 바뀐다. 하나를 함께 써야 무너진 한옥의 조각도 한 번에 그린다.
    hallTimber: staged(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide }), 'wall', farColour()),
    // 가로등, 신호등, 울타리. 색과 빛은 꼭짓점에 적혀 있다.
    fixtures: fixturePaint('Street lamps'),
    darkMetal: material(steel), spanMetal: staged(material(steel), 'bridge', farSteel),
    roof, roofTile, roofs: [roof], roofTiles: [roofTile], facades,
  };
}

/** The ground and the wet bank of one plan. `near` and `far` are uniforms, so a tile's plan can change without a new material.
 * `tiled` 는 조각의 땅이다. 꼭짓점이 모두 평면도 안이라 평면도 밖을 버리는 명령을 넣지 않는다. 물이 없는 칸(wet-cells.js)에 쓸 `terrainSolid` 와, 카메라에서 `plainFrom` 보다 먼 칸에 쓸 둘(`terrainPlain`, `terrainSolidPlain`)을 더 만든다. 넷은 유니폼을 함께 쓴다.
 * 물가의 땅은 조각 밖으로 2.6m까지 나가서(서울 685조각 가운데 627, 광주 350조각 가운데 322) 평면도 밖을 버리는 명령을 남긴다. */
export function groundOf(shared, near, far, waterY, shift, { tiled = false } = {}) {
  const compose = (made, more) => { composeTerrain(made, near, shared.detail, shared.turf, { wet: shared.wet, far, waterY, shift, ...more }); return made; };
  // 깊이가 같은 면은 재질을 만든 차례로 겹친다. 땅의 재질을 이어서 만들어 물가보다 앞에 둔다.
  const land = more => compose(material(shared.groundOptions), more), terrain = land({ bounds: !tiled });
  const cells = tiled && { terrainSolid: land({ bounds: false, waterCut: false }), terrainPlain: land({ bounds: false, plain: true }), terrainSolidPlain: land({ bounds: false, waterCut: false, plain: true }) };
  const wetBank = compose(material({ ...shared.groundOptions, side: THREE.DoubleSide }), { bank: true });
  return { terrain, ...cells, wetBank };
}

/** The materials of the tiled map. Each tile's ground comes from `groundOf` with its own plan. */
export async function tileMaterials(renderer, { finishes = false } = {}) {
  const [ground, finish] = await Promise.allSettled([
    surfaces(renderer),
    Promise.resolve(finishes).then(has => has ? loadFinishLibrary(undefined, { anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }) : undefined),
  ]);
  if (ground.status === 'rejected') {
    finish.value?.dispose();
    throw ground.reason;
  }
  if (finish.status === 'rejected') {
    for (const set of ground.value) for (const texture of Object.values(set)) texture.dispose();
    throw finish.reason;
  }
  const library = finish.value;
  const shared = madeOf(renderer, ground.value, { texture: null, area: new THREE.Vector4(0, 0, 1e-6, 1e-6) }, true, library);
  const walls = shared.facades.filter(({ userData }) => !userData.skinned), windows = shared.facades.filter(({ userData }) => userData.skinned);
  // 터치 기기의 외벽·성벽·창 그림은 첫 그림을 그리기 전에 압축한다. 기다리는 곳은 먼 땅을 읽는 자리다(tile-world.js).
  const packed = Promise.all([
    packPictures([...walls.flatMap(({ map, roughnessMap, emissiveMap }) => [map, roughnessMap, emissiveMap]), shared.fortress.map]),
    // 창 재질의 배열은 창 그림 하나다. 마감 배열은 빌드가 미리 담았다. 먼 벽의 창 그림은 색이 아니라 몫을 담아 압축하지 않는다.
    ...[...new Set(windows.flatMap(({ userData }) => userData.extraTextures))].filter(texture => texture.isDataArrayTexture && !texture.userData.exact).map(pictures => packLayers(pictures, { alpha: true })),
  ]);
  return { ...shared, finishes: library, packed, ready: Promise.resolve() };
}

export async function mappedMaterials(renderer, data) {
  const textures = await surfaces(renderer);
  // The ground a camera over the region can come close to keeps a fine plan; the rest of the extent shares a coarser one.
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()), { focus, bounds } = data.manifest;
  const near = focus ? [Math.max(bounds[0], focus[0] - nearGround), Math.max(bounds[1], focus[1] - nearGround), Math.min(bounds[2], focus[2] + nearGround), Math.min(bounds[3], focus[3] + nearGround)] : bounds;
  // The plan is drawn in a worker while the scene is built; the first picture waits for it.
  const scene = layerBytes.get(data);
  layerBytes.delete(data);
  const controls = planTextures(data, 1280, 3072, anisotropy, near, scene && { scene });
  const shared = madeOf(renderer, textures, controls, data.street.fences.some(row => row.role === 'city_wall'));
  // The coarse plan comes after the surroundings. Until then the fine one stands in for it.
  const uniforms = plan => ({ texture: { value: plan.texture }, area: { value: plan.area }, paved: { value: plan.paved }, plan: { value: plan.plan }, planTexel: { value: plan.planTexel } });
  const far = uniforms(controls);
  const { terrain, wetBank } = groundOf(shared, uniforms(controls), far);
  terrain.userData.extraTextures.push(controls.texture, controls.paved, controls.plan);
  if (!focus) controls.ready.then(closePlanWorker, closePlanWorker);
  /** The coarse plan, drawn from the region with its surroundings. Resolves once the ground uses it. */
  function widen(complete, ring) {
    if (!focus) return Promise.resolve();
    const bytes = layerBytes.get(ring);
    layerBytes.delete(ring);
    const coarse = planTextures(complete, 1024, 2048, anisotropy, bounds, bytes && scene && { ring: bytes });
    return coarse.ready.then(() => {
      closePlanWorker();
      for (const key of Object.keys(far)) far[key].value = coarse[key];
      terrain.userData.extraTextures.push(coarse.texture, coarse.paved, coarse.plan);
    });
  }
  return { ...shared, terrain, wetBank, controls, ready: controls.ready, widen };
}
