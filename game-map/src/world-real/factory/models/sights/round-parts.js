// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#둥근-부재)
// 돔, 첨탑, 둥근 벽처럼 세로축을 도는 부위. 옆모습 [반지름, 높이]을 아래에서 위로 적는다.
const TAU = Math.PI * 2;

/** 벽 마감으로 돌린 몸체. from~to는 도는 각(라디안, 0은 +x, 반 바퀴는 +z를 지난다), squash는 z의 비율. */
export function turned(m, [x, z], profile, sides, finish, { from = 0, to = TAU, turn = 0, eaves, squash = 1, shade } = {}) {
  const at = (r, y, i) => { const a = turn + from + (to - from) * i / sides; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r * squash]; };
  for (let k = 1; k < profile.length; k++) {
    const [r0, y0] = profile[k - 1], [r1, y1] = profile[k], up = (r0 - r1) / (Math.hypot(r1 - r0, y1 - y0) || 1), flat = Math.sqrt(Math.max(0, 1 - up * up)) * (y1 >= y0 ? 1 : -1);
    for (let i = 0; i < sides; i++) {
      const a = turn + from + (to - from) * (i + .5) / sides, points = [at(r0, y0, i), ...(r0 > .001 ? [at(r0, y0, i + 1)] : []), at(r1, y1, i + 1), ...(r1 > .001 ? [at(r1, y1, i)] : [])];
      m.poly(points, finish, [Math.cos(a) * flat, up + 1e-4, Math.sin(a) * flat], { eaves: eaves === null ? undefined : eaves ?? Math.max(y0, y1), shade });
    }
  }
}

/** 금속·유리 부품으로 돌린 몸체. color는 색 하나이거나 (칸 번호, 단 번호) => 색. */
export function spun(m, [x, z], profile, sides, color, finish, { from = 0, to = TAU, turn = 0, squash = 1 } = {}) {
  const at = (r, y, i) => { const a = turn + from + (to - from) * i / sides; return m.place([x + Math.cos(a) * r, y, z + Math.sin(a) * r * squash]); }, sheets = new Map();
  for (let k = 1; k < profile.length; k++) for (let i = 0; i < sides; i++) {
    const [r0, y0] = profile[k - 1], [r1, y1] = profile[k], tone = typeof color === 'function' ? color(i, k) : color, list = sheets.get(tone) ?? sheets.set(tone, []).get(tone), a = at(r0, y0, i), b = at(r0, y0, i + 1), c = at(r1, y1, i + 1), d = at(r1, y1, i);
    if (r0 > .001) list.push(...a, ...c, ...b); if (r1 > .001) list.push(...a, ...d, ...c);
  }
  for (const [tone, list] of sheets) m.parts.flat(list, tone, finish);
}

/** 공의 옆모습: 가운데 높이 y, 반지름 r, 아래 각 a0에서 위 각 a1까지(도, 0은 적도). tall은 세로 비율. */
export const ball = (y, r, a0 = -90, a1 = 90, steps = 8, tall = 1) => Array.from({ length: steps + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / steps) * Math.PI / 180; return [Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r * tall]; });
