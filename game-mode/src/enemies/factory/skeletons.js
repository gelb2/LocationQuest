// 종류마다 뼈대 하나. 기종은 값(units/*.json)만 다르다.
import { Yard } from './kit.js';
import * as carrierKind from './carrier.js';
import * as heliKind from './heli.js';
import * as jetKind from './jet.js';
import * as tankKind from './tank.js';

export const skeletons = { tank: { knobs: tankKind.knobs, poses: tankKind.poses, make: tankKind.tank }, carrier: { knobs: carrierKind.knobs, poses: carrierKind.poses, make: carrierKind.carrier }, heli: { knobs: heliKind.knobs, poses: heliKind.poses, make: heliKind.heli }, jet: { knobs: jetKind.knobs, poses: jetKind.poses, make: jetKind.jet } };
/** 값으로 한 단계(0 가까이, 1 중간, 2 멀리)를 짓는다. */
export const raise = (kind, spec, tier = 0) => skeletons[kind].make(new Yard(tier), spec);
