import { Color, MathUtils } from 'three';

export const groundTextureSpan = 21;

const soil = new Color('#aeaba2');
const grass = new Color('#97a08d');

export function groundTint(target, x, y, z) {
  const heightMix = MathUtils.clamp((y - 4) / 65, 0, 1);
  const variation = .94 + (Math.sin(x * .033 + z * .02) * Math.cos(z * .041 - x * .01) + 1) * .047;
  return target.copy(soil).lerp(grass, heightMix).multiplyScalar(variation);
}
