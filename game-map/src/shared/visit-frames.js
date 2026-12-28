// 정본: [방문 통계](../../../OPERATOR-SECURITY-CANON.md#방문-통계)
// The map already schedules frames. No new callback, clock read or allocation per draw.
export let sample;
export function observeFrames(totals) { sample = totals; }
