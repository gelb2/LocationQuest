// 정본: [노출 기준](../../../SKY-ADS-CANON.md#노출-기준)
// 광고 판마다 노출 기준을 연속으로 채운 시간을 세고, 채우면 노출 한 건을 기록한다. 서버로 보내지 않는다.

/** IAB·MRC 인게임 지침 2.0과 메타모아 SDK 값. 움직이는 매체는 2초 연속. */
export const limits = Object.freeze({ screen: .015, inside: .5, angle: 55, movingMs: 2000, pollMs: 200 });

/** 한 판의 판정 결과가 기준을 채우는가. `measurement`: { screenShare, creativeShare, angleDegrees }. */
export const meets = ({ screenShare, creativeShare, angleDegrees }) =>
  screenShare >= limits.screen && creativeShare >= limits.inside && angleDegrees <= limits.angle;

/**
 * 소재 하나(토큰 하나)의 연속 판정. 탭이 숨거나 기준을 놓치면 처음부터 센다. 토큰 하나에 노출은 한 건뿐이다.
 * `record`는 노출을 기록할 함수(서버 전송 없음).
 */
export function exposureGate(creative, record, requiredMs = limits.movingMs) {
  let since = null, done = false, best = 0;
  return {
    get done() { return done; },
    get best() { return best; },
    update(now, measurement, visible) {
      if (!visible || !meets(measurement)) { since = null; return false; }
      since ??= now;
      best = Math.max(best, now - since);
      if (!done && now - since >= requiredMs) {
        done = true;
        record({ token: creative.token, provider: creative.provider, slot: creative.slot, at: Math.round(now), continuousMs: Math.round(now - since),
          screen: +measurement.screenShare.toFixed(4), inside: +measurement.creativeShare.toFixed(3), angle: Math.round(measurement.angleDegrees) });
      }
      return true;
    },
  };
}

/** 노출 기록. 지금은 이 탭 안에만 남는다(업체 SDK report·추적 주소 호출 자리). 최근 200건만 둔다. */
export function exposureLog() {
  const entries = [];
  return { entries, record(entry) { entries.push(entry); if (entries.length > 200) entries.shift(); } };
}
