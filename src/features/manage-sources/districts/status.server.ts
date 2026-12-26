// 정본: [자치구 소식 받기](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-받기)
import 'server-only'
import { bindings, onCloudflare } from '@/shared/server/host.mjs'
import config from './sources.json'

/** daily.mjs가 화면과 함께 올리는 하루치 기록. */
interface DailyRecord {
  ran: string, received: string, asked: number, run?: { status: string, discovered: number, changed: number, unchanged: number, errors: number }, events: number, places: number, problems: string[], districts: Record<string, number>, citywide?: number
  translated: { calls: number, texts: number, left: number }
  sources: Record<string, { fresh?: string, failed?: string, listed?: number, open: number }>
}
export interface DistrictRow { id: string, name: string, events: number, closed: string[], sources: { id: string, by: string, listed: number, open: number, fresh?: string, failed?: string }[] }
export type DistrictsStatus = Omit<DailyRecord, 'districts' | 'citywide' | 'sources'> & { rows: DistrictRow[] }

/** 저장소에서 마지막 기록을 읽는다. 아직 올린 적이 없거나 워커가 아니면 비운다. */
export async function districtStatus(): Promise<DistrictsStatus | undefined> {
  if (!onCloudflare) return undefined
  const found = await bindings().MAPS.get('districts/status.json')
  if (!found) return undefined
  const { districts, citywide, sources, ...record } = await found.json<DailyRecord>()
  const read = (id: string, by: string) => ({ id, by, ...sources[id], listed: sources[id]?.listed ?? 0, open: sources[id]?.open ?? 0 })
  const rows: DistrictRow[] = config.districts.map(({ id, ko, sources: listed, closed }) => ({ id, name: ko, events: districts[id] ?? 0,
    closed: Object.entries(closed ?? {}).map(([name, why]) => `${name}: ${why}`),
    sources: listed.map(source => read(source.id, source.by)) }))
  rows.push({ id: '', name: '서울 전체', events: citywide ?? 0, closed: [], sources: config.citywide.map(source => read(source.id, source.by.ko)) })
  return { ...record, rows }
}
