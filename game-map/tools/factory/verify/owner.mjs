// 값을 바꿔 봐도 달라지지 않는 실패는 시도 수를 채우지 않고 "담당 모듈이 고칠 일"로 나눠 이유와 담당을 적는다(검수 지적).
// 값을 바꿀 수 있는 실패는 서로 다른 방법으로 세 번까지 시도하고, 세 번 해도 안 되면 그 시도 수와 함께 담당을 적는다.
const OWNER = {
  V0: ['run', '대조표에 있는 건물이 지도 조각에 없다'],
  V1: ['materials', '설정의 높이가 채택 높이와 같은데 그려진 벽 끝 높이가 다르다'],
  V2: ['materials', '설정의 층수가 채택 층수와 같은데 그려진 층이 다르다'],
  V3: ['materials', '설정의 윤곽이 원본 도형이어도 그려진 벽이 그 윤곽을 따르지 않는다'],
  V4: ['materials', '설정의 지붕이 채택 지붕과 같은데 다른 지붕이 그려진다'],
  V5: ['materials', '설정의 입구 벽과 문 종류대로 문이 그려지지 않는다'],
  V6: ['materials', '메시에 넘어서는 좌표나 넓이 0인 삼각형이 있다'],
  V7: ['shape', '설정이 공통 약속의 검사를 통과하지 못한다'],
  V8: ['agents', '명소라 전용 모형이나 판정을 통과한 설정이 있어야 한다'],
  M1: ['materials', '설정의 마감과 다른 마감으로 벽이 그려진다'],
  T1: ['materials', '꼭 있어야 하는 부위가 그려지지 않는다'], T2: ['materials', '마감이 세 가지 미만이다'], T3: ['materials', '무늬의 밀도가 어긋난다'],
  T4: ['materials', '무늬가 늘어난다'], T5: ['materials', '이음매가 어긋난다'], T7: ['materials', '창도 설비도 없는 벽이 있다'],
  F213: ['facts', '브이월드 값이 있는데 채택 출처가 브이월드가 아니다'], V9: ['agents', '모형의 모양이 상자이거나 다른 건물과 같다'],
};

/** 끝까지 안 고쳐진 확인마다 { check, owner, why, attempts, skipped }. attempts는 실제로 값을 바꿔 다시 잰 횟수, skipped는 바꿀 값이 없던 방법. */
export function blocked(checks, effective, skipped, limit, context) {
  const out = [];
  for (const [id, c] of Object.entries(checks)) {
    if (c?.ok !== false) continue;
    const tries = effective.get(id) ?? 0, [owner, why] = OWNER[id] ?? ['verify', '원인을 가르지 못했다'];
    const entry = { check: id, owner, why: c.why ? `${why}(${c.why})` : why, attempts: tries };
    if (tries < limit) entry.handoff = `값을 바꾸는 방법 ${tries}가지를 시도했고 더 바꿀 값이 없어 ${owner}가 고칠 일이다`;
    if (skipped.get(id)?.length) entry.skipped = skipped.get(id);
    if (id === 'V5' && context.expected.entrance?.data === false && c.basis === 'wall') entry.why += '. 출입구 자료가 없어 가장 긴 벽으로 정한 자리다';
    out.push(entry);
  }
  return out;
}
