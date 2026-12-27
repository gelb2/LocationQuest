/** 여러 번 잰 값의 가운데. 짝수면 가운데 둘의 평균이다. */
export function median(values) { const v = [...values].sort((a, b) => a - b), at = v.length >> 1; return v.length % 2 ? v[at] : (v[at - 1] + v[at]) / 2; }
/** 구간마다 바퀴들의 가운데값을 내고 가장 큰 구간의 값을 준다. 못 잰 칸이 하나라도 있으면 undefined 다. */
export function busiest(laps, key) {
  const sections = (laps[0] ?? []).map((_, i) => laps.map(lap => lap[i]?.[key]));
  return sections.length && sections.every(list => list.every(Number.isFinite)) ? Math.max(...sections.map(median)) : undefined;
}
