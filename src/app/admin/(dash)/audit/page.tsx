import Link from '@/shared/ui/Link'
import { copyKindOf } from '@/features/manage-argos-copy/web.server'
import { notFound } from 'next/navigation'
import { auditKinds, readAudit, readAuditFilter, type AuditFilter, type AuditRow } from '@/features/operator-audit/web.server'
import { featureStatusLabel, type PlaceFeature } from '@/features/manage-places'
import { HttpError } from '@/shared/http/response'
import { operatorRoleLabel, type OperatorRole } from '@/shared/operator-roles'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

export const metadata = { title: '변경·접속 기록' }

const when = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Seoul' })
const decisions: Record<string, string> = {
  approved: '승인', failed: '실패', needs_resubmission: '재촬영 요청', published: '공개', rejected: '반려', revision_requested: '보완 요청',
  password: '비밀번호 틀림', code: '인증 앱 코드 틀림', enrollment: '등록 코드 틀림', limited: '시도 상한 넘김',
}

const fieldOutcomes: Record<string, string> = { confirmed: '맞음', mismatch: '다름', absent: '현장에 없음' }
const accountActions: Record<string, string> = { created: '계정 만듦', password: '비밀번호 정함', moved: '참가자 계정의 권한을 옮겨 옴' }

const subjects: Record<AuditRow['kind'], string> = {
  account: '운영자 계정', role: '권한', enrollment: '인증 앱(12월 6일 전)', place: '장소', course: '코스', publish: '코스', archive: '코스 초안', photo: '사진',
  report: '장소 제보·수정', candidate: '장소 후보', feature: '장소 특징', member: '회원', access: '화면 열기', failure: '로그인 실패', sitegate: '접근 암호',
  copy: '아르고스 문구', building: '건물',
}
/** 저장한 방법. 목록에서 바꿈은 승인·끄기·켜기다. */
const saved: Record<string, string> = { operator: '직접 저장', upload: '파일 올리기', approve: '목록에서 바꿈', restore: '되돌리기', rollback: '이전 발행으로 되돌리기', pipeline: '자동 설정 발행' }

function action(row: AuditRow) {
  switch (row.kind) {
    case 'role': return `${operatorRoleLabel[row.detail as OperatorRole] ?? row.detail} ${row.flag ? '부여' : '철회'}`
    case 'account': return accountActions[row.detail ?? ''] ?? row.detail ?? ''
    case 'enrollment': return row.flag ? '등록 해제' : '등록 코드 발급'
    case 'member': return row.flag ? '이용 정지' : '정지 해제'
    case 'place': return row.flag ? '새 발급 일시 중지' : '새 발급 재개'
    case 'course': return row.flag ? '새 발급 중지' : '새 발급 재개'
    case 'publish': return '게시'
    case 'archive': return '폐기'
    case 'access': return ''
    case 'sitegate': return row.detail === 'changed' ? '변경' : row.detail === 'locked' ? '입력 잠금' : '암호 틀림'
    case 'copy': {
      const [origin, status] = (row.detail ?? '').split(' ')
      return origin === 'publish' ? '게임에 내보내기' : `${row.flag ? '지우기' : saved[origin] ?? origin} · ${status === 'pending' ? '대기' : '승인'}`
    }
    case 'building': {
      const [what, origin] = (row.detail ?? '').split(' ')
      return what === 'publish' ? origin === 'operator' ? '지도에 올리기' : saved[origin] ?? origin : saved[what] ?? what
    }
    case 'candidate': return row.detail === 'rejected' ? '제외' : decisions[row.detail ?? ''] ?? ''
    case 'feature': {
      const [outcome, hash] = (row.detail ?? '').split(' ')
      if (outcome === 'recheck') return `현장 확인 전으로 돌림 · 이전 상태 ${featureStatusLabel[hash as PlaceFeature['status']] ?? hash}`
      return `현장 확인 ${fieldOutcomes[outcome] ?? outcome} · 사진 SHA-256 ${hash?.slice(0, 12) ?? ''}`
    }
    default: return decisions[row.detail ?? ''] ?? row.detail ?? ''
  }
}

/** The screen where the changed thing is, when the viewer's roles open it. */
function screen(row: AuditRow, roles: OperatorRole[]) {
  const may = (...needed: OperatorRole[]) => needed.some(role => roles.includes(role))
  if (row.kind === 'archive') return null
  if (row.kind === 'course' && !row.targetId && may('quest_editor', 'quest_publisher')) return '/admin/quests'
  if (!row.targetId) return null
  if (['account', 'role', 'enrollment', 'failure'].includes(row.kind)) return '/admin/accounts?account=' + row.targetId
  if (['place', 'feature'].includes(row.kind) && may('place_admin')) return '/admin/places/' + row.targetId
  if (['course', 'publish'].includes(row.kind) && may('quest_editor', 'quest_publisher')) return '/admin/quests/' + row.targetId
  if (row.kind === 'photo' && may('quest_reviewer')) return '/admin/submissions/' + row.targetId
  if (row.kind === 'copy') {
    const talk = copyKindOf(row.targetId) === 'talk'
    return '/admin/argos-copy' + (talk ? '/talk' : '') + '?find=' + encodeURIComponent(row.targetId)
  }
  if (row.kind === 'building' && may('place_admin')) return '/admin/buildings/item?key=' + encodeURIComponent(row.targetId)
  if (row.kind === 'member') return '/admin/members/' + row.targetId
  if (row.kind === 'report' && may('place_admin')) return '/admin/place-submissions/' + row.targetId
  if (row.kind === 'candidate' && may('place_admin', 'quest_editor')) return '/admin/sources/candidates/' + row.targetId
  return null
}

function more(filter: AuditFilter, before: string) {
  const query = new URLSearchParams(Object.entries({ ...filter, before }).filter(([, value]) => value && value !== 'all'))
  return '/admin/audit?' + query.toString()
}

export default async function OperatorAudit({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await readOperator()
  const roles = actor?.operatorVerified ? await readOperatorRoles(actor.accountId) : []
  if (!actor || !roles.includes('super_admin')) notFound()
  const params = await searchParams
  let filter
  try {
    filter = readAuditFilter(name => { const value = params[name]; return Array.isArray(value) ? value[0] : value })
  } catch (error) {
    if (!(error instanceof HttpError)) throw error
  }
  const result = filter ? await readAudit(actor.accountId, filter) : undefined
  return <section className="sheet operator-sheet narrow">
    <h1>변경·접속 기록</h1>
    <form className="review-form operator-form" action="/admin/audit" method="get">
      <label>종류<select name="kind" defaultValue={filter?.kind ?? 'all'}>{Object.entries(auditKinds).map(([kind, label]) =>
        <option key={kind} value={kind}>{label}</option>)}</select></label>
      <label>담당자 또는 대상 계정(운영자 아이디·닉네임·계정 ID)<input name="who" maxLength={36} defaultValue={filter?.who} /></label>
      <label>대상 이름에 든 글자(장소·코스·화면 주소·아이디·문구 번호·건물 번호)<input name="target" maxLength={80} defaultValue={filter?.target} /></label>
      <label>시작일<input name="from" type="date" defaultValue={filter?.from} /></label>
      <label>종료일<input name="until" type="date" defaultValue={filter?.until} /></label>
      <button className="secondary" type="submit">기록 보기</button>
    </form>
    <p className="facts">최근 기록부터 50건씩 보여 줍니다. 서버가 자동 승인한 사진은 넣지 않습니다. 운영 화면 열기와 로그인 실패는 1년 뒤 지웁니다.</p>
    {!filter || !result ? <p role="status">종류, 날짜, 계정 입력을 확인하세요.</p>
      : result.unknownWho ? <p role="status">아이디, 닉네임이나 계정 ID를 확인하세요.</p>
      : result.rows.length ? <>
        <ol className="operator-history">{result.rows.map(row => {
          const link = screen(row, roles)
          return <li key={row.cursor}>
            <span>{[subjects[row.kind], action(row)].filter(Boolean).join(' · ')}</span>
            <p>{link?.startsWith('/admin/places') ? <a href={link}>{row.subject}</a> : link ? <Link href={link}>{row.subject}</Link> : row.subject}</p>
            {row.reason && <p>{`사유 ${row.reason}`}</p>}
            <time dateTime={row.occurredAt}>{when.format(new Date(row.occurredAt))}</time>
            <div>{[row.kind === 'sitegate' && !row.actorId ? '' : row.kind === 'failure' ? '계정 ' + (row.actorName ?? row.actorId) : row.actorId ? '담당 ' + (row.actorName ?? row.actorId) : 'DB 소유자',
              row.network && (row.kind === 'failure' || row.kind === 'sitegate' ? '접속 주소 해시 ' : '접속 주소 ') + row.network].filter(Boolean).join(' · ')}</div>
          </li>
        })}</ol>
        {result.next && <p><Link href={more(filter, result.next)}>다음 50건</Link></p>}
      </> : <p>조건에 맞는 기록이 없습니다.</p>}
  </section>
}
