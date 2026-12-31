// 종류마다 뼈대 하나. 기종은 값(units/*.json)만 다르다. 사진을 보고 적은 외곽선(form)이 있으면 그것을 그대로 세운다.
import { formed } from './form.js';
import { seenAt, Yard } from './kit.js';
import { drawRules } from '../../../../game-map/src/shared/draw-rules.js';
import * as carrierKind from './carrier.js';
import * as heliKind from './heli.js';
import * as jetKind from './jet.js';
import * as tankKind from './tank.js';

export const skeletons = { tank: { knobs: tankKind.knobs, poses: tankKind.poses, make: tankKind.tank, tune: tankKind.tune }, carrier: { knobs: carrierKind.knobs, poses: carrierKind.poses, make: carrierKind.carrier, tune: carrierKind.tune }, heli: { knobs: heliKind.knobs, poses: heliKind.poses, make: heliKind.heli }, jet: { knobs: jetKind.knobs, poses: jetKind.poses, make: jetKind.jet } };
const { enemy, wreck } = drawRules({ battle: true });
/** 중간과 먼 모형의 길이가 가장 크게 그려질 때의 화소. 잔해가 산 적보다 가까이에서 이 모형을 쓴다. */
export const largest = tier => Math.max(enemy.edges[tier - 1].px, wreck.edges[tier - 1].px);
/** 값으로 한 단계(0 가까이, 1 중간, 2 멀리)를 짓는다. 중간과 먼 단계는 그 단계로 바뀌는 화소에서 보이는 부품까지 남긴다. */
export const raise = (kind, spec, tier = 0) => seenAt(tier ? largest(tier) / spec.size.length : Infinity, () => spec.form ? formed(new Yard(tier), spec) : skeletons[kind].make(new Yard(tier), spec));

/** 이 기종이 쓰는 값의 범위: 뼈대의 처음 범위에 갈래의 범위와 기종 자료(shape)의 처음 값을 얹는다. 범위가 없는 값은 고정이다. */
export function knobsOf(kind, spec) {
  const base = { ...skeletons[kind].knobs, ...skeletons[kind].tune?.(spec) ?? {} };
  for (const [name, given] of Object.entries(spec.shape ?? {})) { const [v, lo, hi] = [given].flat(), old = base[name] ?? [v]; base[name] = lo !== undefined ? [v, lo, hi] : old.length > 2 ? [v, Math.max(Math.min(old[1], v), v - (old[2] - old[1]) * .22), Math.min(Math.max(old[2], v), v + (old[2] - old[1]) * .22)] : [v]; }
  return Object.fromEntries(Object.entries(base).map(([name, [v, lo, hi]]) => [name, [v, lo ?? v, hi ?? v]]));
}
