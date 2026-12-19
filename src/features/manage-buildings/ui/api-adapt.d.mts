import type { ItemView, ListView, SummaryView } from '../contract'
export interface FailingCheck { zone: string; zoneName: string; stage: number; check: string; value: string; evidence?: string }
export function adaptSummary(raw: unknown): SummaryView & { failing: FailingCheck[]; missingStages: Record<string, number[]> }
export function adaptList(raw: unknown): ListView
export function adaptItem(raw: unknown): ItemView
