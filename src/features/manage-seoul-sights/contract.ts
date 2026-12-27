import type { SightError, SightList } from '@/shared/seoul-sights/contract.mjs'

export interface SightVersion { revision: number; createdAt: string; actorName: string | null }
/** `list`는 모은 자료 위에 덧씌우는 지금의 고침이다. 저장한 적이 없으면 비어 있다. 판본은 번호와 때만 주고 내용은 고를 때 받는다. */
export interface SightsPage { list: SightList; revision: number; today: string; versions: SightVersion[] }
export type SaveResult = { revision: number } | { errors: SightError[] }
