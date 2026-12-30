// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 기체 하나의 거리 단계. 문턱과 머묾은 조건표의 것이고, 단계를 바꾸는 0.25초 동안 앞 단계와 새 단계가 화면의 점을 나눠 갖는다.
import { lodSeconds, unitStage } from '../world-real/lod.js';

/** 단계를 바꾼 뒤 이만큼(초) 지나야 다시 바꾼다. 적과 같다(unit-copy.js). */
const rest = 1.25;

/** `rule` 은 조건표의 줄, `long` 은 기체의 길이(m), `calm` 은 바꾼 뒤 머무는 시간(초)이다. 1초에 300m를 나는 미사일은 머물지 않는다. `level` 은 지금 단계, `prior` 는 앞 단계, `blend` 는 바꾸는 정도(바꾸지 않을 때는 -1)다. */
export function openStage(rule, long, calm = rest) {
  let since, settled = -Infinity, last;
  const self = {
    level: 0, prior: 0, blend: -1,
    /** `scale` 은 1m 앞의 1m 가 그림에서 차지하는 화소, `away` 는 카메라에서의 거리(m), `time` 은 전투의 시계, `carded` 는 그림판이 준비되었는지다. 바꾸기 시작한 장에 'begin', 다 바꾼 장에 'end' 를 준다.
     * 처음 그리는 장과 시계가 멈춘 화면(무장고, 멈춤)에서는 점을 나누지 않고 바로 바꾼다. */
    see(scale, away, time, carded) {
      const still = last === undefined || time === last;
      let done;
      last = time;
      if (since !== undefined) {
        self.blend = still ? 1 : Math.min(1, (time - since) / lodSeconds);
        if (self.blend < 1) return;
        since = undefined; self.blend = -1; settled = time; done = 'end';
      }
      const next = unitStage(rule, self.level, scale * long / Math.max(1, away), away, carded);
      if (next === self.level || !still && time - settled < calm) return done;
      self.prior = self.level; self.level = next;
      if (still) return 'end';
      since = time; self.blend = 0;
      return 'begin';
    },
    /** 새로 나온 기체는 섞을 앞 모형이 없다. 다음 장에 제 단계로 바로 선다. */
    renew() { since = last = undefined; settled = -Infinity; self.blend = -1; },
  };
  return self;
}
/** 이번 장에 이 단계의 그림판이 나타난 정도. 0 이면 그리지 않는다. 사라지는 동안은 음수다(cards/index.js 의 `cover`). `picture` 는 그림판의 단계다. */
export function coverOf({ level, prior, blend }, picture) {
  if (level === picture) return blend < 0 ? 1 : blend;
  return prior === picture && blend >= 0 ? blend ? -blend : 1 : 0;
}
