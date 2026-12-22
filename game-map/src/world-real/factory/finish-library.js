// 마감 배열 불러오기(설계 6.2): bake-finishes.mjs가 구운 WebP를 읽어 색·데이터 배열 텍스처 둘과 때 마스크 하나로 묶는다.
// 지도는 실행 중에 그리지 않고 미리 구운 파일을 읽는다. 알파 없는 세 장(color, data, extra)을 RGBA 두 배열로 합친다.
import { fetchAgain } from '../../../../game-mode/src/fetch-again.js';
import * as THREE from 'three';
import { dropOnUpload } from '../../webgl-resources.js';
import { pictureRatio } from '../picture-size.js';

async function pixels(url) {
  const response = await fetchAgain(url);
  if (!response.ok) throw new Error('마감 텍스처를 열 수 없습니다: ' + url);
  const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width * pictureRatio, bitmap.height * pictureRatio), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

/** { colorArray, dataArray, grime, tileSize, mean, ids, layerOf }. base는 'assets/facades/'가 있는 주소. */
export async function loadFinishLibrary(base = import.meta.env.BASE_URL + 'assets/facades/', { anisotropy = 8 } = {}) {
  const manifest = await (await fetchAgain(base + 'finishes.json')).json(), size = manifest.size * pictureRatio, layer = size * size * 4, count = manifest.finishes.length;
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
  const ids = manifest.finishes.map(f => f.id), colorArray = array(color, true), dataArray = array(data, false);
  // 돌려주는 dispose가 이 함수의 변수를 붙잡는다. 비우지 않으면 GPU에 올린 뒤에도 48MB가 남는다.
  color = data = undefined;
  return {
    colorArray, dataArray, grime, ids, layerOf: Object.fromEntries(ids.map((id, i) => [id, i])),
    mean: manifest.finishes.map(f => new THREE.Vector3(...f.mean)),
    dispose() { this.colorArray.dispose(); this.dataArray.dispose(); this.grime.dispose(); },
  };
}
