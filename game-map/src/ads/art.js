// 정본: [광고 그림과 텍스처](../../../SKY-ADS-CANON.md#광고-그림과-텍스처)
// 일반 광고 그림은 광고주마다 한 층에 일곱 규격을 담는다. 아르고스는 Gemini 원본 48면의 별도 그림을 쓴다.
// 지상 광고판, 천, 광고 트럭, 시내버스, 비행선, 끄는 현수막이 이 배열을 함께 쓴다. 광고가 바뀔 때는 그림 번호만 바뀐다.
import * as THREE from 'three';
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { packLayers } from '../pictures/pack.js';
import { sizes, tier } from '../world-real/picture-size.js';
import { advertisers, sheetAdvertisers } from './catalog.js';
import { argosAdvertiser } from './ground-art.js';
import { argosAtlasSize, argosKinds, argosLayouts, argosPadding, argosTextureUrl, argosVariants } from './argos-ci.js';
import { cells, formatNames, formats, page } from './sheet.js';

/** 이 기기의 층 하나 크기(픽셀). */
export const sheet = Object.freeze({ width: page[0] * sizes.print, height: page[1] * sizes.print });

export { nearestFormat } from './sheet.js';
/** 광고주와 규격을 그림 번호 하나로 적는다. */
export const pictureOf = (advertiser, format) => advertiser + format * advertisers.length;

const firstArgos = advertisers.length * formatNames.length;
const variants = argosVariants.length;
export const argosPictureOf = (kind, variant) => firstArgos + argosKinds.indexOf(kind) * variants + variant;
const argosSizes = argosKinds.map(kind => {
  const { width, height, across, top } = argosLayouts[kind];
  return `vec4(${width}., ${height}., ${across}., ${top}.)`;
}).join(', ');
const readArgos = `uniform sampler2D argosAtlas;
bool isArgosPicture(float number) { return number >= ${firstArgos}.; }
vec3 argosPicture(vec2 at, int picture) {
  const vec4 layouts[${argosKinds.length}] = vec4[${argosKinds.length}](${argosSizes});
  vec4 cell = layouts[picture / ${variants}];
  float index = float(picture % ${variants});
  vec2 slot = vec2(mod(index, cell.z), floor(index / cell.z));
  vec2 origin = slot * (cell.xy + ${2 * argosPadding}.) + vec2(${argosPadding}., cell.w + ${argosPadding}.);
  vec2 pixel = vec2(at.x, 1. - at.y) * cell.xy;
  vec2 point = origin + clamp(pixel, vec2(.5), cell.xy - .5);
  vec2 uv = point / ${argosAtlasSize}.;
  float scale = float(textureSize(argosAtlas, 0).x) / ${argosAtlasSize}.;
  vec2 footprint = fwidth(pixel) * scale;
  float level = clamp(log2(max(1., max(footprint.x, footprint.y))), 0., 2.);
  return textureLod(argosAtlas, uv, level).rgb;
}`;
/** 판 전체의 가로세로비 `panel`에 그림 `art`를 넣을 때 uv에 곱할 값 [가로, 세로]. 그림은 자르지 않고 가운데에 다 보이게 놓는다. */
export const fitOf = (panel, art) => panel > art ? [panel / art, 1] : [1, art / panel];

/** 그림 밖의 남는 곳을 채울 색을 읽는 밉맵 단계: 층의 가로가 이만큼의 텍셀이 되는 단계다(데스크톱에서 텍셀 하나가 8픽셀). 칸의 크기가 그 텍셀의 배수라 이웃 칸이 섞이지 않는다. 그림 안쪽으로 텍셀 하나만 읽어 가장자리 가까운 글자가 번져 나오지 않는다. */
const blur = 144;
/** 셰이더에서 그림을 읽는 함수. `at`: 그림 안의 자리(0~1, 아래가 0), `number`: pictureOf의 번호. 이웃 칸의 색이 섞이지 않게 칸 안쪽만 읽는다. 그림을 벗어난 자리는 가장 가까운 가장자리의 색을 가장자리를 따라 네 번 읽어 흐리게 이어 채운다. */
export const readPicture = `${readArgos}
uniform sampler2DArray adSheets; uniform vec4 adCells[${formatNames.length}];
vec3 adPicture(vec2 at, float number) {
  int picture = int(number + .5);
  if (isArgosPicture(number)) return argosPicture(at, picture - ${firstArgos});
  vec4 cell = adCells[picture / ${advertisers.length}];
  vec2 size = vec2(textureSize(adSheets, 0).xy), spot = at * cell.zw, edge = min(cell.zw * .5, fwidth(spot) * .5 + .5 / size), over = abs(at - .5) - .5;
  float layer = float(picture % ${advertisers.length}), outside = max(over.x, over.y), soft = size.x / ${blur}.;
  vec3 art = textureGrad(adSheets, vec3(cell.xy + clamp(spot, edge, cell.zw - edge), layer), dFdx(spot), dFdy(spot)).rgb;
  if (outside > 0.) {
    vec2 rim = soft * .5 / size, along = (over.x > over.y ? vec2(0., soft) : vec2(soft, 0.)) / size;
    vec3 fill = vec3(0.);
    for (float k = -1.5; k < 2.; k++) fill += textureLod(adSheets, vec3(cell.xy + clamp(spot + along * k, rim, cell.zw - rim), layer), log2(soft)).rgb * .25;
    art = mix(art, fill, smoothstep(0., .03, outside));
  }
  return art;
}`;
/** 위 함수가 읽는 값. 칸은 텍스처 좌표 [왼쪽, 아래, 가로, 세로]다. */
export const pictureUniforms = sheets => ({
  adSheets: { value: sheets },
  argosAtlas: { value: sheets?.userData?.argos ?? null },
  adCells: { value: formatNames.map(name => { const [x, y, w, h] = cells[name]; return new THREE.Vector4(x / page[0], 1 - (y + h) / page[1], w / page[0], h / page[1]); }) },
});

/** 인쇄한 광고 면이 되비추는 햇빛의 몫. 다 되비추면 해를 받는 면이 하얗게 타서 밝은 바탕의 흰 글자가 묻힌다. */
const printed = .2;
/** 셰이더에서 빛을 모두 더한 바로 뒤에 넣는 줄. `own`: 스스로 빛나는 화면인가(1이면 줄이지 않는다). */
export const inSun = (own = '0.') => ['#include <lights_fragment_end>', `#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= mix(${printed}, 1., ${own});`];

async function picture(src, signal) {
  const response = await fetchAgain(src, { signal });
  if (!response.ok) throw new Error('광고 그림을 받지 못했습니다: ' + src);
  return createImageBitmap(await response.blob());
}

function solidArgos() {
  const rgb = parseInt(advertisers[argosAdvertiser].far.slice(1), 16);
  return new THREE.DataTexture(Uint8Array.of(rgb >> 16, rgb >> 8, rgb, 255), 1, 1);
}

/** 이 기기 등급의 일반 광고 그림 파일. */
export const sheetFiles = base => sheetAdvertisers.map(({ id }) => `${base}ads/${id}-${tier}.webp`);

/** 광고주마다 한 장씩 받아 배열 텍스처로 만들어 올린다. `slice`: 일을 나눠 맡길 차례. */
export async function adSheets(renderer, base, { signal, slice = async work => work() } = {}) {
  const { width, height } = sheet, bytes = width * height * 4, data = new Uint8Array(bytes * sheetAdvertisers.length), canvas = document.createElement('canvas');
  const argosImage = picture(argosTextureUrl(base, tier !== 'desktop'), signal).catch(error => {
    signal?.throwIfAborted();
    console.error(error);
    return null;
  });
  const [original, ...pictures] = await Promise.all([argosImage, ...sheetFiles(base).map(src => picture(src, signal))]);
  canvas.width = width; canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  // 배열 텍스처는 아랫줄부터 읽는다. 뒤집어 그려 그대로 옮긴다.
  pen.setTransform(1, 0, 0, -1, 0, height);
  for (const [i, image] of pictures.entries()) await slice(() => { pen.drawImage(image, 0, 0, width, height); data.set(pen.getImageData(0, 0, width, height).data, bytes * i); image.close(); });
  canvas.width = canvas.height = 0;
  const texture = new THREE.DataArrayTexture(data, width, height, sheetAdvertisers.length);
  texture.name = 'Ad sheets';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  // 터치 기기는 작업 스레드가 압축한 그림을 올린다.
  await packLayers(texture);
  await slice(() => renderer.initTexture(texture));
  // 그림을 읽지 못한 경우에도 다른 광고는 그대로 연다. 아르고스 자리에는 원경의 대표색만 남긴다.
  const atlas = original ? new THREE.Texture(original) : solidArgos();
  atlas.name = 'ARGOS CI ads';
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.flipY = false;
  atlas.needsUpdate = true;
  if (original) atlas.addEventListener('dispose', () => original.close());
  await slice(() => renderer.initTexture(atlas));
  texture.userData.argos = atlas;
  if (!texture.isCompressedArrayTexture) texture.image.data = null;
  return texture;
}
