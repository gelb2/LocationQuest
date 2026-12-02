import * as THREE from 'three';
import { imageTexture } from '../surfaces.js';

export function detailNormal() {
  const waves = [
    [3, 2, 1.07, .088], [-4, 7, 4.3, .053], [8, 4, 6.1, .045], [11, 11, 1.8, .024],
    [17, -7, 3.27, .012], [23, 9, 5.26, .006], [-18, 15, 1.2, .008],
    [29, -19, 4.55, .004], [28, 31, 2.7, .004],
  ];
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
        const norm = Math.hypot(dx, dy, 2.3);
        const offset = (y * size + x) * 4;
        image.data[offset] = Math.round((dx / norm * .5 + .5) * 255);
        image.data[offset + 1] = Math.round((dy / norm * .5 + .5) * 255);
        image.data[offset + 2] = Math.round((2.3 / norm * .5 + .5) * 255);
        image.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }, false);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
