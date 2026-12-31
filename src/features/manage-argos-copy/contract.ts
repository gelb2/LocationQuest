// 정본: [아르고스 문구](../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import type { CopyItem, Status } from '@/shared/argos-copy/contract.mjs'
import type { CopyPlace } from '@/shared/argos-copy/own-places.mjs'
import type { TalkItem } from '@/shared/argos-copy/talk.mjs'

/** `ticker` 는 위 티커의 뉴스와 무전, `talk` 는 말풍선·왼쪽 로그·브리치·결산 판의 글이다. */
export type CopyKind = 'ticker' | 'talk'
type Item<Kind extends CopyKind> = Kind extends 'talk' ? TalkItem : CopyItem
export type ListedItem<Kind extends CopyKind = 'ticker'> = {
  id: string; isDefault: boolean; version: number; status: Status; item: Item<Kind>
  createdAt: string | null; updatedAt: string | null; actorName: string | null
  /** 대기인 문구에만 있다. 내보내면 게임에 나가는 글: 마지막으로 승인한 판본, 없으면 저장소 문구(0번). 새 문구를 승인한 적이 없으면 null. */
  live?: { version: number; item: Item<Kind> } | null
}
export type Release = { revision: number; itemCount: number; createdAt: string; actorName: string | null }
export type CopyList<Kind extends CopyKind = 'ticker'> = {
  items: ListedItem<Kind>[]; release: Release | null; changed: boolean
  /** 최근에 내보낸 것부터 20개. */
  releases: Release[]
  /** 게임 코스 화면에서 더한 장소. 자리와 상황의 목록에 함께 넣는다. */
  places: CopyPlace[]
}
export type CopyVersion<Kind extends CopyKind = CopyKind> = {
  version: number; status: Status; origin: 'operator' | 'upload' | 'approve' | 'restore'; item: Item<Kind>; createdAt: string; actorName: string | null
}
export type BulkChange = 'approve' | 'off' | 'on' | 'remove'
export type RowError = { row: number; id: string; messages: string[] }
export type ImportResult = { added: number; changed: number; unchanged: number }
