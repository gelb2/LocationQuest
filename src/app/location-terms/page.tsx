import Link from '@/shared/ui/Link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { legalDraft, serviceProvider } from '@/shared/server/provider'

// 정본: [개인정보와 위치정보](../../../PRIVACY-CANON.md) · 안내: [위치 약관 초안](../../../PRIVACY-TERMS-DRAFT.md#위치기반서비스-이용약관)
export async function generateMetadata(): Promise<Metadata> {
  await connection()
  return { title: '위치기반서비스 이용약관', description: 'LocationQuest가 사진을 낼 때 받는 위치 정보의 이용 목적과 보관 기간입니다.', ...!serviceProvider() && { robots: { index: false } } }
}

export default async function LocationTerms() {
  await connection()
  const provider = serviceProvider() ?? legalDraft()
  if (!provider) notFound()
  return <article className="sheet">
    <h1>위치기반서비스 이용약관</h1>
    {!serviceProvider() && <p className="draft" role="note">법률 검토 전 초안입니다. 사업자 정보를 넣고 LOCATIONQUEST_LEGAL_PAGES=on으로 켜기 전에는 운영 주소에서 열리지 않습니다.</p>}
    <p>{provider.date}부터 적용합니다.</p>
    <h2>사업자</h2>
    <p>{provider.name}<br />{provider.address}<br />{provider.phone} · {provider.email}<br />위치정보관리책임자 · {provider.officer}</p>
    <h2>서비스 내용</h2>
    <p>사진을 낼 때 브라우저가 휴대폰에서 잰 위치를 한 번 받아 촬영 지점까지 거리를 계산합니다. 15m 안이면 서버가 사진을 승인합니다. 이용료는 없습니다.</p>
    <h2>보관 목적과 기간</h2>
    <p>좌표는 저장하지 않습니다. 거리와 위치 오차는 판정을 다시 확인하고 짧은 시간에 먼 곳을 오간 사진을 찾는 데 쓰고 30일 뒤 지웁니다.</p>
    <p>위치를 확인한 시각과 미션은 「위치정보의 보호 및 이용 등에 관한 법률」 제16조 제2항에 따라 자동으로 기록하고 6개월 뒤 지웁니다.</p>
    <h2>다른 사람에게 제공</h2>
    <p>위치를 다른 사람이나 회사에 제공하지 않습니다. 제공하는 기능을 만들면 먼저 동의를 받고, 제공할 때마다 받는 사람과 시각, 목적을 알립니다.</p>
    <h2>동의한 사람의 권리</h2>
    <p><Link href="/account/data">저장된 내 정보</Link>에서 위치를 확인한 기록을 보고 동의를 거둡니다. 동의를 거두면 거리와 기록을 바로 지웁니다. 휴대폰에서 이 사이트의 위치 권한을 끄면 확인이 멈춥니다. 기록이 틀리면 위 연락처로 고쳐 달라고 요청하세요.</p>
    <h2>만 14세 미만과 보호의무자</h2>
    <p>만 14세 미만은 위치 확인에 동의하지 않고 참여합니다. 만 14세 미만의 위치를 받으려면 법정대리인의 동의를 먼저 받습니다. 법정대리인은 위 권리를 모두 행사할 수 있습니다.</p>
    <p>8세 이하 아동, 피성년후견인, 중증 정신장애인의 보호의무자는 생명이나 신체를 보호하려고 위치 이용에 동의할 수 있습니다. 보호의무자임을 확인하는 서류와 동의서를 위 주소로 보내세요.</p>
    <h2>손해와 분쟁</h2>
    <p>법을 어겨 손해를 입혔으면 배상합니다. 합의하지 못하면 방송미디어통신위원회에 재정을, 개인정보 분쟁조정위원회에 조정을 신청할 수 있습니다.</p>
    <p className="back"><Link href="/privacy">개인정보 처리방침</Link></p>
  </article>
}
