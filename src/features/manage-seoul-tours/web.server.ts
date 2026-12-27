// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
import 'server-only'
import { HttpError } from '@/shared/http/response'
import { toursFrom, type TourList } from '@/shared/seoul-tours/contract.mjs'
import { publicTours, savedErrors, savedTours, tourPlaces } from '@/shared/seoul-tours/route.mjs'
import { courseContent, courseHistory, saveCourse } from '@/shared/server/map-course'
import type { SaveResult, ToursPage } from './contract'

const seoulDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' })

export async function toursPage(): Promise<ToursPage> {
  const [current, versions] = await Promise.all([courseContent('tours'), courseHistory('tours')])
  return { list: toursFrom(current?.content), revision: current?.revision ?? 0, today: seoulDay.format(new Date()), versions, places: tourPlaces() }
}

/** 저장한 기록에서 고른 판본의 내용. */
export async function toursVersion(revision: string): Promise<{ revision: number; list: TourList }> {
  if (!/^[1-9]\d{0,8}$/u.test(revision)) throw new HttpError(400, 'INVALID_VERSION')
  const found = await courseContent('tours', Number(revision))
  if (!found) throw new HttpError(404, 'VERSION_NOT_FOUND')
  return { revision: found.revision, list: toursFrom(found.content) }
}

export async function saveTours(actor: string, input: Record<string, unknown>): Promise<SaveResult> {
  const errors = savedErrors(input.list)
  if (errors.length) return { errors }
  const list = savedTours(input.list as TourList)
  return saveCourse(actor, 'tours', input.baseRevision, list, publicTours(list))
}
