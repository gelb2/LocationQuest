// 정본: [아르고스 문구](../../../OPERATOR-SECURITY-CANON.md#아르고스-문구) · [만든 코스와 새 장소](../../../design/BATTLE-CANON.md#만든-코스와-새-장소)
// 게임 코스 화면에서 더한 장소의 말풍선 자리와 티커 상황. 운영 화면과 서버가 자리 목록에 함께 넣는다. 기본 글은 없고, 게임은 game-map/src/battle/own-places.js 에서 같은 이름으로 읽는다.
import { placeSituation, placeSlot } from '../argos-course/own.mjs'
import { situations } from './contract.mjs'
import { replaceSlots } from './talk.mjs'

const stops = tier => tier === 'CORE'
/** 여러 벌을 넣으면 들를 때마다 하나를 고른다. */
const slotFor = ({ id, name, tier }) => ({ key: placeSlot(id), label: name, group: '장소와 구역', when: stops(tier) ? '이 장소에 멈춰 스캔할 때' : '이 장소를 지날 때',
  where: 'bubble', shape: 'record', mode: 'any', situation: placeSituation(id), tokens: [], required: [] })
/** 순위와 간격은 저장소의 지나가는 장소와 같다. */
const situationFor = ({ id, name, tier }) => ({ key: placeSituation(id), label: `${name} ${stops(tier) ? '스캔할 때' : '지날 때'}`, mode: 'queue', group: '장소와 기억', genre: 'place', once: true, priority: 3, gap: 22, addable: true })

let known = '', kept = { slots: [], situations: [] }
/** 자리 목록의 새 장소를 이 장소들로 바꾼다. 같은 장소로 다시 부르면 아무 일도 하지 않는다. */
export function knowPlaces(places) {
  const now = JSON.stringify(places.map(({ id, name, tier }) => [id, name, tier]))
  if (now === known) return
  known = now
  const next = { slots: places.map(slotFor), situations: places.map(situationFor) }
  replaceSlots(kept.slots, next.slots)
  for (const old of kept.situations) situations.splice(situations.indexOf(old), 1)
  situations.push(...next.situations)
  kept = next
}
