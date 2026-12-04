import { connection } from 'next/server'
import { photoSpots } from '@/entities/quest/server/photo-spots'
import { PhoneCheck } from '@/features/phone-check'

export const metadata = { title: '휴대폰 점검', robots: { index: false } }

export default async function Check() {
  await connection()
  return <section className="sheet">
    <h1>휴대폰 점검</h1>
    <p>카메라, 사진 저장, 위치, 3D 지도를 차례로 확인합니다. 권한을 물으면 허용하세요. 찍은 사진은 검사한 뒤 바로 지우고, 미션과 점수에는 남지 않습니다.</p>
    <PhoneCheck spots={await photoSpots()} version={process.env.LQ_BUILD!} />
  </section>
}
