// 마감 배열 불러오기(설계 6.2): bake-finishes.mjs가 구운 WebP를 읽어 색·데이터 배열 텍스처 둘과 때 마스크 하나로 묶는다.
// 지도는 실행 중에 그리지 않고 미리 구운 파일을 읽는다. 알파 없는 세 장(color, data, extra)을 RGBA 두 배열로 합친다.
import { fetchAgain } from '../../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { dropOnUpload } from '../../webgl-resources.js';
import { tier, touch } from '../picture-size.js';
import { RGBA_ASTC_4x4_Format, packsColours } from '../../pictures/pack.js';
import { packedBytes } from '../../surfaces.js';

async function pixels(url) {
  const response = await fetchAgain(url);
  if (!response.ok) throw new Error('마감 텍스처를 열 수 없습니다: ' + url);
  const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

const tiled = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter };

/** 빌드가 이 기기 등급으로 만들어 둔 파일(tools/pack-pictures.mjs): 색 배열, 값 배열, 때 그림이 밉 단계 순서로 이어진다. */
async function packedPictures(url, { size, bytes: expected }, count, astc, anisotropy) {
  const buffer = await packedBytes(url);
  if (buffer.byteLength !== expected) throw new Error('마감 텍스처의 크기가 다릅니다.');
  let at = 0;
  const take = length => {
    at += length;
    return new Uint8Array(buffer, at - length, length);
  };
  function picture(layers, srgb) {
    let texture;
    if (astc) {
      const mipmaps = [];
      for (let side = size; side; side >>= 1) mipmaps.push({ data: take(Math.ceil(side / 4) ** 2 * 16 * layers), width: side, height: side });
      texture = layers > 1 ? new THREE.CompressedArrayTexture(mipmaps, size, size, layers, RGBA_ASTC_4x4_Format) : new THREE.CompressedTexture(mipmaps, size, size, RGBA_ASTC_4x4_Format);
    } else {
      // 올린 뒤 바이트를 돌려 쓰므로 그림마다 제 버퍼를 갖는다.
      const data = take(size * size * 4 * layers).slice();
      texture = Object.assign(layers > 1 ? new THREE.DataArrayTexture(data, size, size, layers) : new THREE.DataTexture(data, size, size), { generateMipmaps: true });
    }
    Object.assign(texture, tiled, { anisotropy, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, needsUpdate: true });
    return dropOnUpload(texture);
  }
  return { colorArray: picture(count, true), dataArray: picture(count, false), grime: picture(1, false) };
}

/** { colorArray, dataArray, grime, tileSize, mean, ids, layerOf }. base는 'assets/facades/'가 있는 주소. */
/** 터치 기기가 받는 마감 묶음. 묶음이 없는 빌드에서는 undefined. */
const ownPack = manifest => touch ? manifest.packed?.[packsColours() ? tier : 'plain'] : undefined;
export async function finishFiles(base = import.meta.env.BASE_URL + 'assets/facades/') {
  const own = ownPack(await (await fetchAgain(base + 'finishes.json')).json());
  // packedPictures 가 먼저 부르는 압축본의 이름이다. 빌드에는 이것만 남는다.
  return own ? [base + own.file + '.gz'] : [];
}

export async function loadFinishLibrary(base = import.meta.env.BASE_URL + 'assets/facades/', { anisotropy = 8 } = {}) {
  const manifest = await (await fetchAgain(base + 'finishes.json')).json(), size = manifest.size, layer = size * size * 4, count = manifest.finishes.length;
  const ids = manifest.finishes.map(f => f.id);
  const library = pictures => ({
    ...pictures, ids, layerOf: Object.fromEntries(ids.map((id, i) => [id, i])),
    mean: manifest.finishes.map(f => new THREE.Vector3(...f.mean)),
    dispose() { this.colorArray.dispose(); this.dataArray.dispose(); this.grime.dispose(); },
  });
  const own = ownPack(manifest);
  if (own) return library(await packedPictures(base + own.file, own, count, packsColours(), anisotropy));
  let color = new Uint8Array(layer * count), data = new Uint8Array(layer * count);
  await Promise.all(manifest.finishes.map(async ({ layer: index, color: c, data: d, extra: e }) => {
    const [pc, pd, pe] = await Promise.all([pixels(base + c.file), pixels(base + d.file), pixels(base + e.file)]);
    const at = index * layer;
    for (let i = 0; i < size * size; i++) {
      color[at + i * 4] = pc[i * 4]; color[at + i * 4 + 1] = pc[i * 4 + 1]; color[at + i * 4 + 2] = pc[i * 4 + 2]; color[at + i * 4 + 3] = pe[i * 4 + 1];
      data[at + i * 4] = pd[i * 4]; data[at + i * 4 + 1] = pd[i * 4 + 1]; data[at + i * 4 + 2] = pd[i * 4 + 2]; data[at + i * 4 + 3] = pe[i * 4];
    }
  }));
  const array = (bytes, srgb) => {
    const texture = new THREE.DataArrayTexture(bytes, size, size, count);
    Object.assign(texture, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace });
    texture.needsUpdate = true;
    return dropOnUpload(texture);
  };
  const [g, ga] = await Promise.all([pixels(base + manifest.grime.rgb.file), pixels(base + manifest.grime.a.file)]);
  const grimeBytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) grimeBytes.set([g[i * 4], g[i * 4 + 1], g[i * 4 + 2], ga[i * 4]], i * 4);
  const grime = new THREE.DataTexture(grimeBytes, size, size, THREE.RGBAFormat);
  Object.assign(grime, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy });
  dropOnUpload(grime).needsUpdate = true;
  const colorArray = array(color, true), dataArray = array(data, false);
  // 돌려주는 dispose가 이 함수의 변수를 붙잡는다. 비우지 않으면 GPU에 올린 뒤에도 48MB가 남는다.
  color = data = undefined;
  return library({ colorArray, dataArray, grime });
}
