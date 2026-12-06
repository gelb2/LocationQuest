import type { ReactNode } from 'react'
import { reviewState } from '@/features/review-evidence/web.server'
import { requireUuid } from '@/shared/http/response'
import { readOperator } from '@/shared/server/auth'

const holds = {
  blank: '사진 전체가 한 가지 색입니다. 렌즈가 가려졌는지 확인하세요.',
  reused: '전에 제출된 사진 파일과 같습니다.',
  too_fast: '앞 촬영 지점에서 온 이동 시간이 너무 짧습니다.',
  exact_point: '보낸 위치가 촬영 지점 좌표와 두 번 이상 똑같습니다.',
}

/** Tells the operator why the photo was not approved automatically. */
export default async function HoldNotice({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const actor = await readOperator()
  const id = await params.then(row => row.id).then(requireUuid).catch(() => undefined)
  const item = actor?.operatorVerified && id ? await reviewState(actor.accountId, id) : undefined
  return <>
    {item?.hold && <p className="offline" role="status">{holds[item.hold]}</p>}
    {children}
  </>
}
