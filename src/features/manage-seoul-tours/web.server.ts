// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
import 'server-only'
import { storedTours, tourErrors, toursFrom } from '@/shared/seoul-tours/contract.mjs'
import { publicTours } from '@/shared/seoul-tours/route.mjs'
import { courseVersions, saveCourse } from '@/shared/server/map-course'
import type { FieldError, TourList, ToursPage } from './contract'

const seoulDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' })

export async function toursPage(): Promise<ToursPage> {
  const versions = (await courseVersions('tours')).map(({ content, ...row }) => ({ ...row, list: toursFrom(content) }))
  return { list: versions[0]?.list ?? toursFrom(undefined), revision: versions[0]?.revision ?? 0, today: seoulDay.format(new Date()), versions }
}

export async function saveTours(actor: string, input: Record<string, unknown>): Promise<{ revision: number } | { errors: FieldError[] }> {
  const errors = tourErrors(input.list)
  if (errors.length) return { errors }
  const list = storedTours(input.list as TourList)
  return saveCourse(actor, 'tours', input.baseRevision, list, publicTours(list))
}
