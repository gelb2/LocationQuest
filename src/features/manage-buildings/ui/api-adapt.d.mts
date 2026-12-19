import type { FactLine, ItemView, ListView, SummaryView } from '../contract'
export interface SourceRow { id: string; name: string; layer: string; rows: number; inZone: number; adopted: number; fallbacks: number }
export interface FailingCheck { zone: string; zoneName: string; stage: number; check: string; value: string; evidence?: string }
export function adaptSummary(raw: unknown): SummaryView & { sources: SourceRow[]; failing: FailingCheck[]; missingStages: Record<string, number[]> }
export function adaptList(raw: unknown): ListView
export function adaptItem(raw: unknown): ItemView
export function adaptFacts(entry: unknown, sources?: Record<string, string>): FactLine[] | null
