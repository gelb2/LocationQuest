import type { Spot } from './distance'

export type QuestState = 'issued' | 'in_review' | 'approved' | 'failed' | 'needs_resubmission' | 'expired' | 'cancelled'

export const questStateLabel: Record<QuestState, string> = {
  issued: '진행 중', in_review: '사진 심사 중', approved: '미션 성공', failed: '미션 실패',
  needs_resubmission: '재촬영 요청', expired: '시간 초과', cancelled: '미션 중지',
}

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
