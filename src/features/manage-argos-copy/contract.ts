// 정본: [아르고스 문구](../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import type { CopyItem, Status } from '@/shared/argos-copy/contract.mjs'

export type ListedItem = {
  id: string; isDefault: boolean; version: number; status: Status; item: CopyItem
  createdAt: string | null; updatedAt: string | null; actorName: string | null
}
export type Release = { revision: number; itemCount: number; createdAt: string; actorName: string | null }
export type CopyList = { items: ListedItem[]; release: Release | null; changed: boolean }
export type CopyVersion = { version: number; status: Status; origin: 'operator' | 'upload' | 'approve' | 'restore'; item: CopyItem; createdAt: string; actorName: string | null }
export type BulkChange = 'approve' | 'pending' | 'off' | 'on'
export type RowError = { row: number; id: string; messages: string[] }
export type ImportResult = { added: number; changed: number; unchanged: number }
