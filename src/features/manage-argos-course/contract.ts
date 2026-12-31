import type { ArgosCourse } from '@/shared/argos-course/own.mjs'

export type { ArgosCourse, OpenCourse, OwnCourse, OwnPlace, PlanId, Tier, Tongue, Words } from '@/shared/argos-course/own.mjs'
export interface ArgosVersion { revision: number; course: ArgosCourse; createdAt: string; actorName: string | null }
/** `course`는 게임이 지금 쓰는 값이다. 저장한 적이 없으면 `versions`가 비고 기본값이다. */
export interface ArgosCoursePage { course: ArgosCourse; revision: number; versions: ArgosVersion[] }
export interface FieldError { field: string; message: string }
