// 정본: [지상 광고판 모형](../../../SKY-ADS-CANON.md#지상-광고판-모형)
// 광고판과 광고 차 하나마다 그릴지와 단계를 고른다. 끝, 화면, 건물의 가림, 화소로 잰 단계의 차례다. 19화소부터는 먼 상자 묶음(world-real/detail-range/boxes.js)에 바탕색 상자로 그린다.
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, pixelScale } from '../shared/draw-rules.js';
import { cellSight, coverWatch, sightWatch, turned } from '../world-real/cell-sight.js';
import { box, glows } from '../world-real/detail-range/boxes.js';
import { touch } from '../world-real/picture-size.js';
import { shareOf, stepOf } from '../world-real/step-of.js';
import { pixelStep } from '../world-real/thin-parts.js';
import { advertisers } from './catalog.js';
import { canonical, lift, pieceColor, poleSide } from './ground-parts.js';

/** 광고는 전투와 탐색에서 같은 화소로 단계를 고른다. */
export const signRule = drawRules({ battle: true, touch }).sign;
/** 지금 그리는 그림에서 1m가 1m 앞에서 차지하는 화소. */
export const adScale = camera => pixelScale(camera, 2 / (pixelStep.value || 2 / 1080));

const [red, green, blue] = [16, 8, 0], light = value => { const v = (value & 255) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
/** 광고주마다 그림의 평균 색. 먼 상자의 판에 곱한다. */
export const adTints = Float32Array.from(advertisers.flatMap(({ far }) => { const hex = parseInt(far.slice(1), 16); return [red, green, blue].map(shift => light(hex >> shift)); }));

const panel = (size, at) => box(size, at, '#ffffff', { paint: true, rough: .6, glow: glows.sign }), post = (size, at, piece) => box(size, at, pieceColor[piece], { rough: .55, metal: .35 });
/** 몸체 하나의 먼 모습. 크기 `canonical` 의 자리 좌표이고, 가까운 모형을 감싼다. 두 단계가 섞이는 동안 모형이 상자 안에 있다. */
export function farBoard(body) {
  const [w, h] = canonical[body], floor = -h / 2 - (lift[body] ?? 0);
  if (body === 'roof-screen') return [panel([w + .5, h + .5, .7], [0, 0, -.27]), ...[-.42, .42].map(side => post([.25, h / 2 - floor, .25], [side * w, (h / 2 + floor) / 2, -1.1], 'truss'))];
  if (body === 'wall-screen') return [panel([w + .5, h + .5, .5], [0, 0, -.17])];
  if (body === 'pole-screen') return [panel([w + .4, h + .4, 2.1], [0, 0, -.95]), post([.7, -h / 2 - floor, .7], [0, (floor - h / 2) / 2, -.95], 'pole')];
  if (body === 'blade-screen') return [panel([w + .2, h + .2, .5], [0, 0, -.18])];
  if (body === 'column') return [panel([w + .2, h + .3, .56], [0, .05, -.22]), post([w + .4, lift[body], .8], [0, floor + lift[body] / 2, -.25], 'plinth')];
  if (body === 'media-pole') return [panel([w + .12, h + .12, .08], [0, 0, .02]), post([poleSide * .8, h + lift[body] + .6, poleSide * .8], [0, (h / 2 + .6 + floor) / 2, -poleSide * .45], 'cabinet')];
  if (body === 'balloon') return [panel([w + .1, h + .1, .3], [0, 0, 0]), post([4.4, 4.4, 4.4], [0, h / 2 + 3.7, 0], 'envelope')];
  return [panel([w, h, body.endsWith('cloth') ? .4 : .1], [0, 0, 0])];
}

/** 판 하나의 지난 단계. 조각에 선 판과 차마다 하나씩 쓴다. */
export const adStages = count => ({ step: new Int8Array(count).fill(-1), since: new Float64Array(count) });
/** `i` 번의 단계를 고르고 상자로 그리는 몫을 준다: 0 은 모형만, 양수는 상자가 나타난 몫, 음수는 사라지는 몫이다. 끝을 넘었으면 `undefined` 다. */
export function boxShare({ step, since }, i, metres, scale, size, seconds) {
  const before = step[i], next = stepOf(signRule, before < 0 ? undefined : before, metres, scale, size);
  if (next === signRule.gone) { step[i] = -1; return undefined; }
  if (before < 0) since[i] = -Infinity; else if (before > 0 !== next > 0) since[i] = seconds;
  step[i] = next;
  const share = shareOf(since[i], seconds);
  return next > 0 ? Math.max(share, 1e-3) : share < 1 ? share - 1 : 0;
}
/** 상자 묶음에 적는 점묘의 값(world-real/lod.js 의 `lodDither`). */
export const ditherOf = share => share >= 1 ? 0 : share > 0 ? 1 + share : -2 - share;

/** 판은 많아야 백몇 개라 다른 묶음의 셋째 몫만 돌아도 다시 고른다. 그만큼 화면 밖을 좁게 넓혀 둔다. */
const often = turned / 3;
/** 둘레에 담긴 판 가운데 그릴 것을 고른다. `most` 는 담는 판의 수, `count` 는 자리의 수다. `inReach` 는 땅의 네모가 그리는 거리에 드는지 답한다. */
export function boardView({ most, count, inReach = () => true }) {
  const stages = adStages(count), sight = cellSight(often), watch = sightWatch(often), ground = new Float64Array(4);
  const behind = coverWatch((view, { hull }) => coveredByBuildings(view, hull[0], hull[1], hull[2], hull[3], hull[4], hull[5]));
  // 담긴 차례대로 쓰는 자리. `board` 는 판의 번호, `size` 는 긴 변(m), `hull` 은 몸체까지 감싼 상자, `post` 는 다리나 기둥의 긴 변(m), `loose` 는 떨어지는 판인가, `share` 는 상자의 몫, `slim` 은 상자를 판만 그리는가, `model` 은 모형을 그리는가, `cast` 는 그림자를 드리우는가다.
  const spots = Array.from({ length: most }, () => ({ board: -1, size: 0, post: Infinity, hull: new Float64Array(6), loose: false, hidden: false, share: 0, slim: false, model: false, cast: false }));
  let fading = false;
  return {
    spots,
    /** 다시 고를 때인지. */
    stale: (camera, seconds) => fading || watch.stale(camera, camera.position) || behind.stale(camera, seconds),
    /** `board` 번이 둘레에 새로 들었다. 둘레를 떠나기 전의 단계에서 이어 점묘로 바꾸지 않는다. */
    enter(board) { stages.step[board] = -1; },
    /** 앞에서부터 `held` 개를 고른다. */
    choose(camera, held, seconds) {
      const { x, y, z } = camera.position, scale = adScale(camera), flat = !camera.isPerspectiveCamera;
      watch.take(camera, camera.position); behind.start(seconds); sight.aim(camera);
      fading = false;
      for (let k = 0; k < held; k++) {
        const spot = spots[k], { hull, board, size } = spot, cx = (hull[0] + hull[3]) / 2, cy = (hull[1] + hull[4]) / 2, cz = (hull[2] + hull[5]) / 2;
        spot.model = spot.cast = false; spot.share = 0;
        ground[0] = hull[0]; ground[1] = hull[2]; ground[2] = hull[3]; ground[3] = hull[5];
        // 떨어지는 판은 가까이에서 부순 것이라 모형으로만 그린다.
        const metres = flat ? 1 : Math.hypot(cx - x, cy - y, cz - z), share = !inReach(ground) ? undefined : spot.loose ? 0 : boxShare(stages, board, metres, scale, size, seconds);
        if (share === undefined) { stages.step[board] = -1; continue; }
        if (share && share < 1) fading = true;
        spot.cast = true;
        if (!sight.ball(cx, cy, cz, Math.hypot(hull[3] - hull[0], hull[4] - hull[1], hull[5] - hull[2]) / 2) || !spot.loose && behind.hides(camera, spot)) continue;
        // 판보다 작은 다리와 기둥은 저마다 끝의 화소에서 먼저 빠진다.
        spot.share = share; spot.model = share < 1; spot.slim = spot.post * scale / metres < signRule.end.px;
      }
    },
  };
}
