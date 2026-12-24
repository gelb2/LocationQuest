// 정본: [광고 소재 받기](../../../SKY-ADS-CANON.md#광고-소재-받기)
// 지상 광고판의 그림을 텍스처 배열 하나로 묶는다. 자리마다 가로세로비가 가장 가까운 그림을 골라, 판 안에 비율을 지켜 넣고 남는 곳은 그림 가장자리 색으로 채운다.
import * as THREE from 'three';
import { sizes } from '../world-real/picture-size.js';

/** 한 장의 크기. 12m 전광판에서 한 픽셀이 데스크톱 1.6cm, 휴대폰 3.1cm라 픽셀 격자(8cm)보다 촘촘하다. */
export const sheet = Object.freeze({ width: 768 * sizes.print, height: 384 * sizes.print, most: 8 });

/** 가로세로비가 가장 가까운 그림의 번호. */
export function nearestArt(aspect, arts) {
  let best = 0;
  for (let i = 1; i < arts.length; i++) if (Math.abs(Math.log(arts[i].aspect / aspect)) < Math.abs(Math.log(arts[best].aspect / aspect))) best = i;
  return best;
}
/** 판 전체의 가로세로비 `panel`에 그림 `art`를 비율대로 넣을 때 uv에 곱할 값 [가로, 세로]. */
export const fitOf = (panel, art) => panel > art ? [panel / art, 1] : [1, art / panel];

const image = src => new Promise((resolve, reject) => {
  const picture = new Image();
  picture.decoding = 'async';
  picture.onload = () => resolve(picture);
  picture.onerror = () => reject(new Error('광고 소재를 읽지 못했습니다: ' + src));
  picture.src = src;
});

export async function artSheets(arts, anisotropy, slice = async work => work()) {
  if (arts.length > sheet.most) throw new RangeError('광고 그림은 여덟 장까지입니다');
  const { width, height } = sheet, page = width * height * 4, data = new Uint8Array(page * arts.length);
  const canvas = document.createElement('canvas'), pictures = await Promise.all(arts.map(art => image(art.src)));
  canvas.width = width; canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  // 배열 텍스처는 아랫줄부터 읽는다. 뒤집어 그려 그대로 옮긴다.
  pen.setTransform(1, 0, 0, -1, 0, height);
  for (const [i, picture] of pictures.entries()) await slice(() => { pen.drawImage(picture, 0, 0, width, height); data.set(pen.getImageData(0, 0, width, height).data, page * i); });
  canvas.width = canvas.height = 0;
  const texture = new THREE.DataArrayTexture(data, width, height, arts.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
