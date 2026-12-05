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
