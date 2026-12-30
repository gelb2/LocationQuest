// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
import 'server-only'
import { bindings, onCloudflare } from '@/shared/server/host.mjs'
import config from './sources.json'

interface AiUsage { day: string, calls: number, inputTokens: number, outputTokens: number, totalTokens: number, costUsd: number, model: string | null }
interface SourceRecord { name?: string, fresh?: string, checked?: string, failed?: string, problems?: string[], listed?: number, open: number }
interface SourceFailure { id: string, name: string, fresh?: string, checked?: string, messages: string[] }

/** daily.mjs가 화면과 함께 올리는 하루치 기록. */
interface DailyRecord {
  ran: string, received: string, asked: number, run?: { status: string, discovered: number, changed: number, unchanged: number, errors: number }, events: number, places: number, problems: string[], districts: Record<string, number>, citywide?: number
  translated: { calls: number, texts: number, left: number }
  ai?: AiUsage
  sources: Record<string, SourceRecord>
}
export interface DistrictRow { id: string, name: string, events: number, closed: string[], sources: { id: string, by: string, listed: number, open: number, fresh?: string }[] }
export type DistrictsStatus = Omit<DailyRecord, 'districts' | 'citywide' | 'sources' | 'ai'> & { rows: DistrictRow[], ai: AiUsage | null, sourceFailures: SourceFailure[] }

/** 저장소에서 마지막 기록을 읽는다. 아직 올린 적이 없거나 워커가 아니면 비운다. */
export async function districtStatus(): Promise<DistrictsStatus | undefined> {
  if (!onCloudflare) return undefined
  const found = await bindings().MAPS.get('districts/status.json')
  if (!found) return undefined
  const { districts, citywide, sources, ai, problems, ...record } = await found.json<DailyRecord>()
  const read = (id: string, by: string) => {
    const source = sources[id]
    return { id, by, listed: source?.listed ?? 0, open: source?.open ?? 0, fresh: source?.fresh }
  }
  const rows: DistrictRow[] = config.districts.map(({ id, ko, sources: listed, closed }) => ({ id, name: ko, events: districts[id] ?? 0,
    closed: Object.entries(closed ?? {}).map(([name, why]) => `${name}: ${why}`),
    sources: listed.map(source => read(source.id, source.by)) }))
  rows.push({ id: '', name: '서울 전체', events: citywide ?? 0, closed: [], sources: config.citywide.map(source => read(source.id, source.by.ko)) })
  const names = new Map(rows.flatMap(row => row.sources.map(source => [source.id, source.by] as const)))
  const sourceFailures: SourceFailure[] = []
  const sourceProblems = new Set<string>()
  for (const [id, { name, fresh, checked, failed, problems: details = [] }] of Object.entries(sources)) {
    if (!failed && !details.length) continue
    sourceFailures.push({ id, name: name ?? names.get(id) ?? id, fresh, checked, messages: failed ? [failed, ...details] : details })
    if (failed) sourceProblems.add(`${id}: ${failed}`)
    if (id === 'hangang') for (const detail of details) sourceProblems.add(`한강 행사 ${detail}`)
  }
  return { ...record, rows, ai: ai ?? null, sourceFailures, problems: problems.filter(problem => !sourceProblems.has(problem)) }
}
