export type QuestState = 'issued' | 'in_review' | 'approved' | 'failed' | 'needs_resubmission' | 'expired' | 'cancelled'

export type QuestView = {
  issueId: string
  runId: string
  state: QuestState
  stateVersion: number
  action: string
  place: string
  entrance: string
  deadlineAt: string
  serverNow: string
  latestReceiptAt: string | null
  reviewReason: string | null
}

export type QuestOffer = {
  action: string
  place: string
  entrance: string
  durationSeconds: number
  offerToken: string
}

export type QuestOfferResult =
  | { outcome: 'offer'; offer: QuestOffer }
  | { outcome: 'open'; issueId: string }
  | { outcome: 'no_candidate' }
