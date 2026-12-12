import { fullGame } from '@/shared/service'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { photoSpots } from '@/entities/quest/server/photo-spots'
import { PhoneCheck } from '@/features/phone-check'

export const metadata = { title: '휴대폰 점검', robots: { index: false } }

export default async function Check() {
  // Paused with the game (src/shared/service.ts). Read per request, so the build does not keep the answer it had.
  await connection()
  if (!fullGame()) notFound()
  return <section className="sheet">
    <h1>휴대폰 점검</h1>
    <p>아이폰과 안드로이드에서 한 번씩 합니다. 위에서부터 차례로 하고 마지막에 결과를 복사해 보냅니다.</p>
    <PhoneCheck spots={await photoSpots()} version={process.env.LQ_BUILD!} />
  </section>
}
