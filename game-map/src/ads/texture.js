// 정본: [광고 소재 받기](../../../SKY-ADS-CANON.md#광고-소재-받기)
import * as THREE from 'three';

/** 광고 소재 그림을 받아 텍스처로 만든다. `mipmaps`: 비스듬히·멀리 보는 지상 광고판은 밉맵을 쓴다. */
export function loadTexture(src, { mipmaps = false, anisotropy = 1 } = {}) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.generateMipmaps = mipmaps;
      texture.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
      resolve(texture);
    };
    image.onerror = () => reject(new Error('광고 소재를 읽지 못했습니다: ' + src));
    image.src = src;
  });
}
