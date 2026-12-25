import type { defaults } from '@/shared/seoul-tours/contract.mjs'

export type TourList = typeof defaults
export type Tour = TourList['tours'][number]
export interface TourVersion { revision: number; list: TourList; createdAt: string; actorName: string | null }
/** `list`는 지도가 지금 쓰는 값이다. 저장한 적이 없으면 `versions`가 비고 기본값이다. */
export interface ToursPage { list: TourList; revision: number; today: string; versions: TourVersion[] }
export interface FieldError { field: string; message: string }
