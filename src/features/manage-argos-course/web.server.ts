// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
import 'server-only'
import { courseErrors, courseFrom, limits, storedCourse } from '@/shared/argos-course/own.mjs'
import { storedBytes } from '@/shared/seoul-tours/contract.mjs'
import { courseVersions, saveCourse } from '@/shared/server/map-course'
import type { ArgosCourse, ArgosCoursePage, FieldError } from './contract'

export async function argosCoursePage(): Promise<ArgosCoursePage> {
  const versions = (await courseVersions('argos')).map(({ content, ...row }) => ({ ...row, course: courseFrom(content) }))
  return { course: versions[0]?.course ?? courseFrom(undefined), revision: versions[0]?.revision ?? 0, versions }
}

export async function saveArgosCourse(actor: string, input: Record<string, unknown>): Promise<{ revision: number } | { errors: FieldError[] }> {
  const errors = courseErrors(input.course)
  if (errors.length) return { errors }
  const stored = storedCourse(input.course as ArgosCourse)
  if (storedBytes(stored) > limits.bytes) return { errors: [{ field: 'courses', message: '한 번에 저장할 크기를 넘었다. 코스나 장소를 줄인다' }] }
  return saveCourse(actor, 'argos', input.baseRevision, stored)
}
