'use client'

import { useEffect } from 'react'
import { reportFailure } from '@/shared/ui/report-failure'

export default function Failure() {
  useEffect(() => reportFailure('screen_failed'), [])
  return <section className="sheet">
    <h1>화면을 불러오지 못했습니다</h1>
    <p>받은 미션과 제출한 사진은 서버에 남아 있습니다. 인터넷 연결을 확인하고 다시 여세요.</p>
    <button type="button" onClick={() => window.location.reload()}>다시 열기</button>
  </section>
}
