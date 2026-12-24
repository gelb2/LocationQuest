// 정본: [아르고스 문구](../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import type { CopyItem, Status } from '@/shared/argos-copy/contract.mjs'
import type { TalkItem } from '@/shared/argos-copy/talk.mjs'

/** `ticker` 는 위 티커의 뉴스와 무전, `talk` 는 말풍선·왼쪽 로그·브리치·결산 판의 글이다. */
export type CopyKind = 'ticker' | 'talk'
type Item<Kind extends CopyKind> = Kind extends 'talk' ? TalkItem : CopyItem
export type ListedItem<Kind extends CopyKind = 'ticker'> = {
  id: string; isDefault: boolean; version: number; status: Status; item: Item<Kind>
  createdAt: string | null; updatedAt: string | null; actorName: string | null
}
export type Release = { revision: number; itemCount: number; createdAt: string; actorName: string | null }
export type CopyList<Kind extends CopyKind = 'ticker'> = { items: ListedItem<Kind>[]; release: Release | null; changed: boolean }
export type CopyVersion<Kind extends CopyKind = CopyKind> = {
  version: number; status: Status; origin: 'operator' | 'upload' | 'approve' | 'restore'; item: Item<Kind>; createdAt: string; actorName: string | null
}
export type BulkChange = 'approve' | 'pending' | 'off' | 'on' | 'remove'
export type RowError = { row: number; id: string; messages: string[] }
export type ImportResult = { added: number; changed: number; unchanged: number }
