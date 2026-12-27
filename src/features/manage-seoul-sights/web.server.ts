// 정본: [행사와 명소 고치기](../../../OPERATOR-SECURITY-CANON.md#행사와-명소-고치기)
import 'server-only'
import { HttpError } from '@/shared/http/response'
import { sightErrors, sightsFrom, type SightList } from '@/shared/seoul-sights/contract.mjs'
import { courseContent, courseHistory, saveCourse } from '@/shared/server/map-course'
import type { SaveResult, SightsPage } from './contract'

const seoulDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' })

export async function sightsPage(): Promise<SightsPage> {
  const [current, versions] = await Promise.all([courseContent('sights'), courseHistory('sights')])
  return { list: sightsFrom(current?.content), revision: current?.revision ?? 0, today: seoulDay.format(new Date()), versions }
}

/** 저장한 기록에서 고른 판본의 내용. */
export async function sightsVersion(revision: string): Promise<{ revision: number; list: SightList }> {
  if (!/^[1-9]\d{0,8}$/u.test(revision)) throw new HttpError(400, 'INVALID_VERSION')
  const found = await courseContent('sights', Number(revision))
  if (!found) throw new HttpError(404, 'VERSION_NOT_FOUND')
  return { revision: found.revision, list: sightsFrom(found.content) }
}

export async function saveSights(actor: string, input: Record<string, unknown>): Promise<SaveResult> {
  const errors = sightErrors(input.list)
  return errors.length ? { errors } : saveCourse(actor, 'sights', input.baseRevision, sightsFrom(input.list))
}
