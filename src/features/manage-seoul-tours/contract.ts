import type { TourError, TourList } from '@/shared/seoul-tours/contract.mjs'
import type { TourPlaces } from '@/shared/seoul-tours/route.mjs'

export interface TourVersion { revision: number; createdAt: string; actorName: string | null }
/** `list`는 지도가 지금 쓰는 값이다. 저장한 적이 없으면 `versions`가 비고 기본값이다. `places`는 저장소 코스의 장소와 자리다. */
export interface ToursPage { list: TourList; revision: number; today: string; versions: TourVersion[]; places: TourPlaces[] }
export type SaveResult = { revision: number } | { errors: TourError[] }
