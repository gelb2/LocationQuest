// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
// 운영 화면에 보일 세 길의 거리. 게임의 작전 지도가 고른 출발지에서 재는 값과 같다. 표는 game-map/tools/battle-argos-legs.mjs 가 만든다.
import legs from './legs.json' with { type: 'json' }
import { fixed, planIds } from './contract.mjs'
import { hongdaeFirst } from './order.mjs'

/** @param {string} origin @param {string[]} stops @returns {number} 출발지에서 신림동까지의 미터 */
export function planMetres(origin, stops) {
  let row = legs.findIndex(([id]) => id === origin), metres = 0
  const order = hongdaeFirst([...new Set(stops)].filter(id => id !== origin && id !== fixed.final), undefined, origin === fixed.scan)
  for (const stop of [...order, fixed.final]) {
    const [length, next] = legs[row][1][stop]
    metres += length
    row = next
  }
  return metres
}

/** 게임의 작전 지도와 같은 자릿수. @param {number} metres */
export const kilometres = metres => (metres / 1000).toFixed(1) + 'km'

/**
 * 짧은 길, 중간 길, 긴 길의 거리와, 바로 다음 길보다 긴 길.
 * @param {{ origin: string, plans: Record<string, string[]> }} course
 * @returns {{ id: string, metres: number, over: number }[]} `over`는 다음 길보다 긴 만큼의 미터이고, 길지 않으면 0이다.
 */
export function planLengths({ origin, plans }) {
  const metres = planIds.map(id => planMetres(origin, plans[id]))
  return planIds.map((id, i) => ({ id, metres: metres[i], over: Math.max(0, metres[i] - (metres[i + 1] ?? Infinity)) }))
}
