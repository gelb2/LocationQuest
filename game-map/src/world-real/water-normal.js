import * as THREE from 'three';
import { imageTexture } from '../surfaces.js';
import { seeded } from './mesh-utils.js';

/** A tiling field of wavelets. Red and green hold the slope across and along, blue twice its square.
 * The texture's smaller copies average both, so the water reads from them how much slope a pixel averaged away
 * and turns it into roughness. */
// 물이 있는 조각마다 같은 그림이다. 한 번만 그려 함께 쓰고, 지도를 닫을 때 지도가 놓는다.
// 다음 지도도 다시 올려 쓰므로 GPU 에 올린 뒤에도 캔버스(64KB)를 비우지 않는다.
let made;
const keepPicture = () => {};
export const detailNormal = () => made ??= draw();
function draw() {
  // 파동 몇 개만 겹치면 마루가 줄을 맞춰 천처럼 보인다. 방향과 길이가 제각각인 파동을 모은다: 긴 것부터 짧은 것까지, 길이마다 물매는 `steep` 을 따른다.
  const waves = [], random = seeded(4127), steep = k => .405 * Math.min(1, (16 / k) ** 1.1);
  const count = 54;
  for (let n = 0; n < count; n++) {
    const reach = 3 * 14 ** ((n + random()) / count), turn = (n * .618034 % 1 + .08 * random()) * Math.PI;
    const i = Math.round(Math.cos(turn) * reach), j = Math.round(Math.sin(turn) * reach);
    waves.push([i, j, random() * Math.PI * 2, steep(reach) / Math.sqrt(count / 6) / Math.hypot(i, j)]);
  }
  const texture = imageTexture(128, (ctx, size) => {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size * Math.PI * 2, v = y / size * Math.PI * 2;
        let dx = 0, dy = 0;
        for (const [i, j, phase, amplitude] of waves) {
          const angle = i * u + j * v + phase + Math.sin(u + 2 * v + phase) * .86;
          const slope = Math.cos(angle) * amplitude;
          dx += i * slope;
          dy += j * slope;
        }
        const norm = Math.hypot(dx, dy, 2.3), sx = dx / norm, sy = dy / norm;
        const offset = (y * size + x) * 4;
        image.data[offset] = Math.round((sx * .5 + .5) * 255);
        image.data[offset + 1] = Math.round((sy * .5 + .5) * 255);
        image.data[offset + 2] = Math.round(Math.min(1, (sx * sx + sy * sy) * 2) * 255);
        image.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }, false);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.onUpdate = keepPicture;
  return texture;
}
