'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { reportFailure } from '@/shared/ui/report-failure'
import { Say } from '@/shared/ui/Say'

/** A server-side failure carries a digest. Without one the screen itself broke, and opening it again is all there is to do. */
export default function Failure({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => reportFailure('screen_failed'), [])
  const online = useSyncExternalStore(() => () => undefined, () => navigator.onLine, () => true)
  return <section className="sheet">
    <h1><Say text="화면을 불러오지 못했습니다" /></h1>
    <p><Say text="받은 미션과 제출한 사진은 서버에 남아 있습니다." /> <Say text={!online ? '인터넷 연결을 확인하고 다시 여세요.' : error.digest ? '서버에 문제가 생겼습니다. 잠시 뒤 다시 여세요.' : '다시 여세요.'} /></p>
    <button type="button" onClick={() => window.location.reload()}><Say text="다시 열기" /></button>
  </section>
}
