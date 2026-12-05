import type { Spot } from './distance'

export type QuestState = 'issued' | 'in_review' | 'approved' | 'failed' | 'needs_resubmission' | 'expired' | 'cancelled' | 'skipped'

export const questStateLabel: Record<QuestState, string> = {
  issued: '진행 중', in_review: '사진 심사 중', approved: '미션 성공', failed: '미션 실패',
  needs_resubmission: '재촬영 요청', expired: '시간 초과', cancelled: '미션 중지', skipped: '건너뜀',
}

/** Why a place could not be photographed. The keys are stored with the skip. */
export const skipReasons = { construction: '공사 중', closed: '들어갈 수 없음', missing: '찍을 것이 없음', unsafe: '길이 위험함' } as const
export type SkipReason = keyof typeof skipReasons

/** `공사 중 2 · 찍을 것이 없음 1`, most chosen first. */
export const skipReasonsLabel = (reasons: Partial<Record<SkipReason, number>>) => (Object.entries(reasons) as [SkipReason, number][])
  .sort((a, b) => b[1] - a[1]).map(([reason, people]) => skipReasons[reason] + ' ' + people).join(' · ')

/** Every place found, or all but one that was skipped. A second skipped place leaves only the count of found places. */
export const courseFinished = (places: number, found: number, skipped: number) => places > 0 && found + Math.min(skipped, 1) >= places

export type QuestView = {
  issueId: string
  runId: string
  state: QuestState
  stateVersion: number
  action: string
  place: string
  entrance: string
  spot: Spot
  deadlineAt: string
  serverNow: string
  latestReceiptAt: string | null
  /** Ran out of time without a photo and can be taken once more from the course page. */
  canRetry: boolean
  reviewReason: string | null
}

export type QuestOffer = {
  action: string
  place: string
  entrance: string
  durationSeconds: number
  offerToken: string
  /** True when this is the second chance for a missed mission. */
  retry: boolean
}

export type QuestOfferResult =
  | { outcome: 'offer'; offer: QuestOffer; missed?: QuestOffer }
  | { outcome: 'open'; issueId: string }
  | { outcome: 'no_candidate' }
