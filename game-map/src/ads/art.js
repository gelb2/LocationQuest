// 정본: [광고 그림과 텍스처](../../../SKY-ADS-CANON.md#광고-그림과-텍스처)
// 광고 그림 전부를 텍스처 배열 하나에 담는다. 광고주마다 한 층이고, 층 하나에 규격 일곱 장이 칸을 나눠 앉는다.
// 지상 광고판, 천, 광고 트럭, 시내버스, 비행선, 끄는 현수막이 이 배열을 함께 쓴다. 광고가 바뀔 때는 그림 번호만 바뀐다.
import * as THREE from 'three';
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { packLayers } from '../pictures/pack.js';
import { sizes, tier } from '../world-real/picture-size.js';
import { advertisers } from './catalog.js';
import { cells, formatNames, formats, page } from './sheet.js';

/** 이 기기의 층 하나 크기(픽셀). */
export const sheet = Object.freeze({ width: page[0] * sizes.print, height: page[1] * sizes.print });

/** 가로세로비가 가장 가까운 규격의 번호. */
export function nearestFormat(aspect) {
  let best = 0;
  for (let i = 1; i < formatNames.length; i++) if (Math.abs(Math.log(formats[formatNames[i]] / aspect)) < Math.abs(Math.log(formats[formatNames[best]] / aspect))) best = i;
  return best;
}
/** 광고주와 규격을 그림 번호 하나로 적는다. */
export const pictureOf = (advertiser, format) => advertiser + format * advertisers.length;

/** 그림을 판에 채울 때 한 방향에서 잘라도 되는 몫. 그림은 가장자리 6% 안에 글자를 두지 않는다. */
export const trim = .12;
/** 판 전체의 가로세로비 `panel`에 그림 `art`를 넣을 때 uv에 곱할 값 [가로, 세로]. 글자가 없는 가장자리를 잘라 판을 채우고, 그래도 남는 곳은 그림 가장자리 색이 채운다. */
export function fitOf(panel, art) {
  const wider = Math.max(panel / art, art / panel), cut = Math.min(wider, 1 / (1 - trim));
  return panel > art ? [wider / cut, 1 / cut] : [1 / cut, wider / cut];
}

/** 셰이더에서 그림을 읽는 함수. `at`: 그림 안의 자리(0~1, 아래가 0), `number`: pictureOf의 번호. 이웃 칸의 색이 섞이지 않게 칸 안쪽만 읽고, 칸을 벗어난 자리는 가장자리 색이 된다. */
export const readPicture = `uniform sampler2DArray adSheets; uniform vec4 adCells[${formatNames.length}];
vec3 adPicture(vec2 at, float number) {
  int picture = int(number + .5);
  vec4 cell = adCells[picture / ${advertisers.length}];
  vec2 spot = at * cell.zw, edge = min(cell.zw * .5, fwidth(spot) * .5 + .5 / vec2(textureSize(adSheets, 0).xy));
  return textureGrad(adSheets, vec3(cell.xy + clamp(spot, edge, cell.zw - edge), float(picture % ${advertisers.length})), dFdx(spot), dFdy(spot)).rgb;
}`;
/** 위 함수가 읽는 값. 칸은 텍스처 좌표 [왼쪽, 아래, 가로, 세로]다. */
export const pictureUniforms = sheets => ({
  adSheets: { value: sheets },
  adCells: { value: formatNames.map(name => { const [x, y, w, h] = cells[name]; return new THREE.Vector4(x / page[0], 1 - (y + h) / page[1], w / page[0], h / page[1]); }) },
});

async function picture(src, signal) {
  const response = await fetchAgain(src, { signal });
  if (!response.ok) throw new Error('광고 그림을 받지 못했습니다: ' + src);
  return createImageBitmap(await response.blob());
}

/** 이 기기 등급의 그림 파일. */
export const sheetFiles = base => advertisers.map(({ id }) => `${base}ads/${id}-${tier}.webp`);

/** 광고주마다 한 장씩 받아 배열 텍스처로 만들어 올린다. `slice`: 일을 나눠 맡길 차례. */
export async function adSheets(renderer, base, { signal, slice = async work => work() } = {}) {
  const { width, height } = sheet, bytes = width * height * 4, data = new Uint8Array(bytes * advertisers.length), canvas = document.createElement('canvas');
  const pictures = await Promise.all(sheetFiles(base).map(src => picture(src, signal)));
  canvas.width = width; canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  // 배열 텍스처는 아랫줄부터 읽는다. 뒤집어 그려 그대로 옮긴다.
  pen.setTransform(1, 0, 0, -1, 0, height);
  for (const [i, image] of pictures.entries()) await slice(() => { pen.drawImage(image, 0, 0, width, height); data.set(pen.getImageData(0, 0, width, height).data, bytes * i); image.close(); });
  canvas.width = canvas.height = 0;
  const texture = new THREE.DataArrayTexture(data, width, height, advertisers.length);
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
  if (!texture.isCompressedArrayTexture) texture.image.data = null;
  return texture;
}
