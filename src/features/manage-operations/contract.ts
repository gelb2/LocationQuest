export interface OperationsSettings {
  issuancePaused: boolean
  reportsPaused: boolean
  autoApprove: boolean
  revision: number
  updatedAt: string | null
  updatedBy: string | null
}

export interface OperationsChange extends Omit<OperationsSettings, 'updatedAt' | 'updatedBy'> {
  reason: string
  changedAt: string
  actorName: string
}

export type OperationsSwitch = 'issuancePaused' | 'reportsPaused' | 'autoApprove'

/** Each switch with what turning it on does. */
export const operationsSwitches: { key: OperationsSwitch; label: string; effect: string }[] = [
  { key: 'issuancePaused', label: '새 미션 발급 중지', effect: '참가자가 새 미션을 수락할 수 없습니다. 이미 받은 미션은 마감까지 사진을 낼 수 있습니다.' },
  { key: 'reportsPaused', label: '장소 제보 접수 중지', effect: '참가자의 장소 제보를 받지 않습니다. 장소 관리자의 직접 공개와 후보 승인은 그대로입니다.' },
  { key: 'autoApprove', label: '사진 자동 승인', effect: '촬영 지점 15m 안에서 찍고 파일 검사를 통과한 사진을 서버가 승인합니다. 끄면 이 사진도 사진 심사 목록으로 갑니다.' },
]

export function switchState(settings: Pick<OperationsSettings, OperationsSwitch>) {
  return operationsSwitches.filter(({ key }) => key === 'autoApprove' ? !settings[key] : settings[key])
    .map(({ key, label }) => key === 'autoApprove' ? '사진 자동 승인 끔' : label)
}

export interface JobRun {
  id: string
  status: 'running' | 'succeeded' | 'partial' | 'failed'
  startedAt: string
  finishedAt: string | null
  processed: number | null
  failed: number | null
  counts: Partial<Record<'ready' | 'bad_file' | 'retry' | 'stale' | 'uploads' | 'sessions' | 'unremoved', number>> | null
  errorCode: string | null
  deployment: string | null
}

export interface FailedInspection {
  id: string
  acceptedAt: string
  place: string
  mission: string
}

export function jobStatusLabel(run: Pick<JobRun, 'status' | 'errorCode'>) {
  if (run.status === 'failed') return run.errorCode === 'lease_expired' ? '끝을 기록하지 못함' : `실패 (${run.errorCode ?? '코드 없음'})`
  return { running: '실행 중', succeeded: '완료', partial: '일부 다음에 다시' }[run.status]
}

export function runCounts(counts: JobRun['counts']) {
  if (!counts) return { inspected: '없음', removed: '없음' }
  const { ready = 0, bad_file = 0, retry = 0, uploads = 0, sessions = 0, unremoved = 0 } = counts
  return {
    inspected: [`검사 ${ready}`, bad_file && `읽을 수 없음 ${bad_file}`, retry && `다시 검사 ${retry}`].filter(Boolean).join(' · '),
    removed: [`미제출 사진 ${uploads}`, `끝난 로그인 ${sessions}`, unremoved && `못 지움 ${unremoved}`].filter(Boolean).join(' · '),
  }
}

export interface ReportPeriod {
  programId: string
  /** Korean dates, both days included. */
  from: string
  to: string
}

export interface ReportRow {
  name: string
  issued: number
  photos: number
  approved: number
  failed: number
  resubmit: number
  reviewing: number
  expired: number
  skipped: number
  open: number
}

export interface ProgramReport {
  program: { id: string; name: string }
  from: string
  to: string
  registered: number
  active: number
  totals: Omit<ReportRow, 'name'>
  courses: (ReportRow & { places: number; started: number; completed: number })[]
  places: ReportRow[]
  photos: { submitted: number; automatic: number; approved: number; resubmit: number; failed: number; waitSeconds: number | null; waiting: number }
  failures: { kind: string; times: number }[]
}

/** The columns of the mission tables, in order, for the page and the CSV. */
export const reportColumns: [keyof Omit<ReportRow, 'name'>, string][] = [
  ['issued', '받은 미션'], ['photos', '사진 접수'], ['approved', '승인'], ['failed', '실패'], ['resubmit', '재촬영 대기'],
  ['reviewing', '심사 중'], ['expired', '시간 초과'], ['skipped', '건너뜀'], ['open', '진행 중'],
]
