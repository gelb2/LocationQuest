// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절) · [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지) · [웨이브](../../../design/BATTLE-CANON.md#웨이브)
// 게임모드의 길과 웨이브에서 운영자가 고치는 칸. 저장할 때는 틀린 칸을 모두 알리고(`courseErrors`), 게임은 틀리거나 없는 칸만 기본값으로 쓴다(`courseFrom`).
import defaults from './defaults.mjs'
import { daeheung, hongdae, hongdaeFirst } from './order.mjs'

export { defaults }
export const planIds = ['short', 'middle', 'long']
/** 필수 스캔을 하는 두 곳, 홍대입구 바로 다음인 대흥동, 끝. 길마다 을지로3가에서 시작해 신림동에서 끝난다. */
export const fixed = { start: 'euljiro_3ga', scan: hongdae, next: daeheung, final: 'sillim_dong' }
export const placeIds = defaults.plans.long
export const kinds = ['heavy', 'light', 'air', 'jet']
/** 한 웨이브에 나올 수 있는 수. 게임이 로딩에서 이만큼의 모형 사본을 준비한다. */
export const limits = { seconds: [5, 60], stops: [4, placeIds.length], kinds: [8, 7, 5, 4], slots: [1, 3], health: [0.5, 3], waves: defaults.waves.length }

const whole = (value, [low, high]) => Number.isInteger(value) && value >= low && value <= high
const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i])

function planError(stops) {
  if (!Array.isArray(stops) || !whole(stops.length, limits.stops)) return `장소를 ${limits.stops.join('~')}곳 넣는다`
  if (stops.some(id => !placeIds.includes(id)) || new Set(stops).size !== stops.length) return '모르는 장소나 두 번 넣은 장소가 있다'
  if (stops[0] !== fixed.start || stops.at(-1) !== fixed.final || !stops.includes(fixed.scan)) return '을지로3가에서 시작해 홍대입구를 지나 신림동에서 끝난다'
  if (!same(stops, hongdaeFirst(stops))) return '홍대입구 바로 다음은 대흥동이다'
}

function waveError(wave) {
  const groups = [wave?.first, wave?.second]
  if (groups.some(row => !Array.isArray(row) || row.length !== kinds.length || !row.every((n, i) => whole(n, [0, limits.kinds[i]])))) return '기수는 0 이상의 정수다'
  if (groups.some(row => !row.some(Boolean))) return '두 무리에 한 기 이상 넣는다'
  if (kinds.some((_, i) => groups[0][i] + groups[1][i] > limits.kinds[i])) return `두 무리를 합쳐 전차 ${limits.kinds[0]}, 장갑차 ${limits.kinds[1]}, 헬기 ${limits.kinds[2]}, 전투기 ${limits.kinds[3]}기까지다`
  if (!whole(wave.slots, limits.slots)) return `동시 주공격은 ${limits.slots.join('~')}이다`
  if (!Number.isFinite(wave.health) || wave.health < limits.health[0] || wave.health > limits.health[1]) return `체력 배율은 ${limits.health.join('~')}이다`
}

/** 출발지로 고르는 곳. 홍대입구를 지나야 가는 대흥동과 끝인 신림동은 뺀다. */
export const originIds = placeIds.filter(id => id !== fixed.final && id !== fixed.next)

/** 칸마다 틀린 까닭. 맞으면 없다. */
const checks = {
  origin: value => originIds.includes(value) ? undefined : '출발지는 신림동과 대흥동을 뺀 열한 곳 가운데 하나다',
  autoPlan: value => planIds.includes(value) ? undefined : '자동 투입의 길을 고른다',
  autoSeconds: value => whole(value, limits.seconds) ? undefined : `기다리는 시간은 ${limits.seconds.join('~')}초다`,
}

/** @returns {{ field: string, message: string }[]} */
export function courseErrors(course) {
  const errors = [], add = (field, message) => { if (message) errors.push({ field, message }) }
  for (const [field, check] of Object.entries(checks)) add(field, check(course?.[field]))
  for (const id of planIds) add('plans.' + id, planError(course?.plans?.[id]))
  if (!errors.length) for (const [i, id] of planIds.entries()) {
    if (planIds.slice(0, i).some(other => same(course.plans[other], course.plans[id]))) add('plans.' + id, '다른 길과 순서가 같다')
  }
  if (!Array.isArray(course?.waves) || course.waves.length !== limits.waves) add('waves', `난이도는 ${limits.waves}개다`)
  else course.waves.forEach((wave, i) => add('waves.' + i, waveError(wave)))
  return errors
}

/** 저장하는 모양. 모르는 칸은 버린다. */
export const storedCourse = ({ origin, autoPlan, autoSeconds, plans, waves }) => ({
  origin, autoPlan, autoSeconds, plans: Object.fromEntries(planIds.map(id => [id, plans[id]])),
  waves: waves.map(({ first, second, slots, health }) => ({ first, second, slots, health })),
})

/** 게임이 쓰는 값. 판본이 달라 칸이 늘거나 줄어도 맞는 칸은 쓴다. 대흥동이 없던 때 저장한 길에는 홍대입구 다음에 넣는다. */
export function courseFrom(content) {
  const course = structuredClone(defaults), given = content && typeof content === 'object' ? content : {}
  for (const [field, check] of Object.entries(checks)) if (!check(given[field])) course[field] = given[field]
  for (const id of planIds) {
    const stops = given.plans?.[id], order = Array.isArray(stops) && new Set(stops).size === stops.length ? hongdaeFirst(stops) : stops
    if (!planError(order)) course.plans[id] = order
  }
  course.waves = course.waves.map((wave, i) => waveError(given.waves?.[i]) ? wave : given.waves[i])
  return courseErrors(course).length ? { ...course, plans: structuredClone(defaults.plans) } : course
}

/** 더한 코스와 장소의 검사(own.mjs)가 함께 쓴다. */
export { planError, same }
