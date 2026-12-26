// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
import 'server-only'
import { bindings, onCloudflare } from '@/shared/server/host.mjs'
import config from './sources.json'

/** daily.mjs가 화면과 함께 올리는 하루치 기록. */
interface DailyRecord {
  ran: string, received: string, events: number, places: number, problems: string[], districts: Record<string, number>
  translated: { calls: number, texts: number, left: number }
  sources: Record<string, { fresh?: string, failed?: string, listed?: number, open: number }>
}
export interface DistrictRow { id: string, name: string, events: number, closed: string[], sources: { id: string, by: string, listed: number, open: number, fresh?: string, failed?: string }[] }
export type DistrictsStatus = Omit<DailyRecord, 'districts' | 'sources'> & { rows: DistrictRow[] }

/** 저장소에서 마지막 기록을 읽는다. 아직 올린 적이 없거나 워커가 아니면 비운다. */
export async function districtStatus(): Promise<DistrictsStatus | undefined> {
  if (!onCloudflare) return undefined
  const found = await bindings().MAPS.get('districts/status.json')
  if (!found) return undefined
  const { districts, sources, ...record } = await found.json<DailyRecord>()
  const rows = config.districts.map(({ id, ko, sources: listed, closed }) => ({ id, name: ko, events: districts[id] ?? 0,
    closed: Object.entries(closed ?? {}).map(([name, why]) => `${name}: ${why}`),
    sources: listed.map(source => ({ id: source.id, by: source.by, ...sources[source.id], listed: sources[source.id]?.listed ?? 0, open: sources[source.id]?.open ?? 0 })) }))
  return { ...record, rows }
}
