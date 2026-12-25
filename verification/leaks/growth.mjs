// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 회차마다 센 수에서 끊임없이 느는 것을 고른다.

/**
 * `rounds`는 회차마다의 Map(이름 → 수)이다. 첫 회차는 처음 만드는 것을 세므로 견주지 않는다.
 * 그 뒤로 한 번도 줄거나 머물지 않고 회차마다 는 이름만 돌려준다. 캐시가 찼다 비었다 하는 오르내림은 빠진다.
 */
export function growing(rounds) {
  const steady = rounds.slice(1), last = steady.at(-1);
  if (steady.length < 3) throw new Error('첫 회차 뒤로 세 회차가 있어야 느는 것을 가립니다.');
  return [...last.keys()]
    .map(name => ({ name, counts: steady.map(round => round.get(name) ?? 0) }))
    .filter(({ counts }) => counts.every((count, i) => !i || count > counts[i - 1]))
    .sort((a, b) => b.counts.at(-1) - b.counts[0] - a.counts.at(-1) + a.counts[0]);
}

/** 합계가 회차마다 느는 종류. 같은 종류가 자리를 바꿔 가며 늘면 자리마다 견줘서는 보이지 않으므로, 첫 회차 뒤로 가장 많이 는 자리 다섯을 함께 준다. */
export function growingKinds(totals, rounds) {
  const first = rounds[1], last = rounds.at(-1);
  return growing(totals).map(({ name, counts }) => ({
    name, counts,
    places: [...last].map(([place, count]) => ({ place, more: count - (first.get(place) ?? 0) })).filter(({ place, more }) => more > 0 && place.startsWith(name + ' '))
      .sort((a, b) => b.more - a.more).slice(0, 5),
  }));
}
