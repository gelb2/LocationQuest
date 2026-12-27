// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
export const hongdae = 'hongdae_daeheung', daeheung = 'daeheung_dong'

const idOf = stop => stop?.id ?? stop

/** 함께 넣고 빼고 옮기는 다른 한 곳. */
export const partner = id => id === hongdae ? daeheung : id === daeheung ? hongdae : undefined

/** 홍대입구를 마치고 대흥동으로 가는 길인지. 홍대입구가 남은 길에서는 대흥동이 맨 앞에 오지 않는다. */
export const bound = stops => idOf(stops[0]) === daeheung

/**
 * 갈 곳의 차례. 홍대입구 바로 다음은 언제나 대흥동이다. 둘 가운데 하나만 있으면 나머지를 함께 넣는다.
 * 게임의 모든 길과 운영 화면의 코스가 이 함수만 쓴다.
 * @template T
 * @param {T[]} stops 장소의 번호나 `id`가 있는 장소
 * @param {(id: string) => T | undefined} [find] 번호로 장소를 찾는다.
 * @param {boolean} [passed] 홍대입구를 이미 마쳤다. 대흥동이 맨 앞에 온다.
 * @returns {T[]}
 */
export function hongdaeFirst(stops, find = id => /** @type {any} */ (id), passed = false) {
  const ids = stops.map(idOf), first = ids.indexOf(hongdae), at = first < 0 ? ids.indexOf(daeheung) : first, next = find(daeheung)
  const others = (from, to) => stops.slice(from, to).filter(stop => !partner(idOf(stop)))
  if (!next || at < 0 && !passed) return stops
  if (first < 0 && passed) return [next, ...others(0)]
  return [...others(0, at), first < 0 ? find(hongdae) : stops[first], next, ...others(at)]
}
