import { Color, MathUtils } from 'three';
import { drawRules } from '../shared/draw-rules.js';

export const groundTextureSpan = 21;
/** 이 거리(m)부터 잔 무늬와 잔디 그림, 요철, 보도블록을 읽지 않고 그 그림의 평균으로 칠한다(terrain-shader.js). 전투와 일반모드, 기기마다 같다. */
export const plainFrom = drawRules().ground.edges[0].m;

const soil = new Color('#aeaba2');
const grass = new Color('#97a08d');

export function groundTint(target, x, y, z) {
  const heightMix = MathUtils.clamp((y - 4) / 65, 0, 1);
  const variation = .94 + (Math.sin(x * .033 + z * .02) * Math.cos(z * .041 - x * .01) + 1) * .047;
  return target.copy(soil).lerp(grass, heightMix).multiplyScalar(variation);
}
