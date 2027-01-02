// 정본: [다리와 철길의 세 단계](../../../design/RENDERING-STRATEGY-CANON.md#다리와-철길의-세-단계)
// 다리, 고가, 철길의 멀어진 화소 셰이더. 임포스터(2)는 그림 한 장을 한 번 읽고, LOD(1)는 두 번 읽는다. 무늬가 1화소보다 가늘어진 것은 평균으로 적는다.
import { writeFar } from './wall-far.js';

/** 콘크리트의 옆면과 기둥. 요철 그림과 거칠기 그림을 읽지 않는다. LOD 는 낀 때를 넓게 한 번 더 읽는다. */
export const farConcrete = (shader, stage) => writeFar(shader, { declared: '', paint: `
  #include <map_fragment>
  ${stage === 1 ? 'diffuseColor.rgb *= .5 + .5 * texture2D(map, vMapUv * .23).rgb / max(texture2D(map, vMapUv * .23, 9.).rgb, vec3(.01));' : ''}` });

/** 색만 있는 연석과 보도, 색과 금속의 윤만 있는 난간. 그림을 읽지 않는다. */
export const farStone = shader => writeFar(shader, { declared: '', paint: '' });
export const farSteel = shader => writeFar(shader, { declared: '', paint: 'metalShare = .44;' });

/** 상판의 아스팔트. 가까운 상판의 식(street-surface.js)에서 넓은 얼룩만 읽고, LOD 는 덧씌운 자국까지 읽는다. */
export const farAsphalt = detail => (shader, stage) => writeFar(shader, { declared: 'uniform sampler2D deckDetail;', uniforms: { deckDetail: { value: detail } }, paint: `
  vec2 deckAt = vMapUv * 10.;
  vec3 wide = texture2D(deckDetail, deckAt / 61.).rgb, worn = vec3(.4862, .2638, .4987);
  ${stage === 1 ? 'worn = texture2D(deckDetail, mat2(.91, -.41, .41, .91) * deckAt / 17. + wide.rg * .2).rgb;' : ''}
  diffuseColor.rgb = vec3(.071, .073, .077) * mix(1.06, .88, smoothstep(.50, .53, wide.b * .6 + worn.r * .4) * .35) * (.86 + .28 * worn.r) * vec3(1., .95, .90);` });

/** 자갈 띠. 84m 밖에서는 돌 하나가 1화소보다 작아 넓은 얼룩만 읽고, 침목과 레일은 가까운 식이 멀어졌을 때의 평균으로 적는다. LOD 는 돌의 얼룩을 더 읽는다. */
export const farBallast = detail => (shader, stage) => writeFar(shader, {
  head: 'attribute vec2 track; varying vec2 trackAt, bedAt;\n', place: 'trackAt = track; bedAt = position.xz;', declared: 'uniform sampler2D bedDetail; varying vec2 trackAt, bedAt;', uniforms: { bedDetail: { value: detail } }, paint: `
  float px = max(length(dFdx(bedAt)), length(dFdy(bedAt))), stone = ${stage === 1 ? 'texture2D(bedDetail, bedAt / 1.9).r' : '.4862'};
  vec3 gravel = mix(vec3(.085, .074, .064), vec3(.205, .19, .17), stone * .55 + .1187) * (.82 + .36 * texture2D(bedDetail, bedAt / 23.).g);
  if (trackAt.x > -.5) {
    gravel *= mix(1., .70, 1. - smoothstep(.5, 1.35, abs(trackAt.x - 2.)));
    gravel = mix(gravel, vec3(.115, .108, .098) * .9945, .34 * step(abs(trackAt.x - 2.), 1.25));
    float off = abs(abs(trackAt.x - 2.) - .75), rail = clamp((.035 + px * .5 - off) / max(px, .004), 0., 1.) * min(1., .07 / max(px, .004) + .18);
    gravel = mix(gravel, vec3(.085, .048, .032), rail);
  }
  diffuseColor.rgb = gravel;` });
