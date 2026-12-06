// 정본: [운영 점검](../../../OPERATOR-SECURITY-CANON.md#운영-점검)
import 'server-only'
import { evidenceStore } from '@/shared/server/evidence-store.mjs'
import { db } from '@/shared/server/postgres'

/** One line of the check. `ok` null is information, not a fault. Values of settings are never returned, only names and whether they fit. */
export interface SystemCheck { label: string; ok: boolean | null; detail: string; todo?: string }

const key = /^[A-Za-z0-9_-]{43}$/u
const provider = ['LOCATIONQUEST_PROVIDER_NAME', 'LOCATIONQUEST_PROVIDER_ADDRESS', 'LOCATIONQUEST_PROVIDER_PHONE', 'LOCATIONQUEST_PROVIDER_EMAIL',
  'LOCATIONQUEST_PRIVACY_OFFICER', 'LOCATIONQUEST_TERMS_DATE']
// Participants' SNS sign-in. Operators sign in with a username on the operator site and never through it.
const signIn = ['LOCATIONQUEST_OIDC_ISSUER', 'LOCATIONQUEST_OIDC_CLIENT_ID', 'LOCATIONQUEST_OIDC_CLIENT_SECRET', 'LOCATIONQUEST_OIDC_COOKIE_KEY']

function waited(since: Date) {
  const minutes = Math.max(0, Math.floor((Date.now() - since.getTime()) / 60_000))
  return minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`
}

function userOf(url: string | undefined) {
  try { return url ? decodeURIComponent(new URL(url).username) : '' } catch { return '' }
}

function webOrigin(value: string | undefined): SystemCheck {
  const label = '게임 주소 LOCATIONQUEST_WEB_ORIGIN'
  if (!value) return { label, ok: false, detail: '없습니다. 익명 참가와 닉네임 로그인이 열리지 않습니다.', todo: '게임 주소를 https://로 시작하고 끝에 /가 없게 넣으세요.' }
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && url.origin === value) return { label, ok: true, detail: value }
  } catch { /* reported below */ }
  return { label, ok: false, detail: '형식이 맞지 않습니다.', todo: 'https://로 시작하고 경로와 끝의 /가 없는 주소로 고치세요.' }
}

/** The six provider values and the switch that publishes the privacy policy and the location terms. Closed, the location question is
 * not asked. [사용자가 할 일](../../../PRIVACY-CANON.md#사용자가-할-일) */
function legalPages(missing: string[], published: boolean): SystemCheck {
  const closed = '처리방침과 위치 약관이 닫혀 있고, 참가자에게 동의를 묻지 않고 위치를 확인합니다.'
  return { label: '사업자 정보와 약관 공개 LOCATIONQUEST_LEGAL_PAGES', ok: !missing.length && published,
    detail: missing.length ? `없는 이름: ${missing.join(', ')}. ${closed}` : published ? '6개 모두 있고 처리방침·위치 약관·위치 동의를 열었습니다.'
      : `6개 모두 있고 LOCATIONQUEST_LEGAL_PAGES가 on이 아닙니다. ${closed}`,
    todo: published && !missing.length ? undefined : [missing.length && '없는 이름을 넣고', !published && '법률 검토를 마친 뒤 LOCATIONQUEST_LEGAL_PAGES=on을 넣고']
      .filter(Boolean).join(' ') + ' 다시 배포하세요.' }
}

export async function systemChecks(): Promise<SystemCheck[]> {
  const env = process.env
  const { rows: [state] } = await db().query<{
    role: string; powerful: boolean; owner: boolean; member: boolean; audit: boolean; version: number; queued: number; oldest: Date | null
  }>(`SELECT r.rolname AS role, r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolbypassrls AS powerful,
       EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relowner = r.oid) AS owner,
       EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = r.oid) AS member,
       has_table_privilege('public.operator_role_audit', 'INSERT') OR has_table_privilege('public.operations_settings', 'UPDATE')
         OR has_table_privilege('public.operator_accounts', 'UPDATE') OR has_table_privilege('public.operator_sessions', 'SELECT') AS audit,
       (SELECT max(version) FROM schema_migrations)::integer AS version,
       (SELECT count(*)::integer FROM quest_submissions photo JOIN evidence_files file USING (submission_id)
        WHERE photo.status = 'pending' AND file.inspection_state = 'queued') AS queued,
       (SELECT min(photo.accepted_at) FROM quest_submissions photo JOIN evidence_files file USING (submission_id)
        WHERE photo.status = 'pending' AND file.inspection_state = 'queued') AS oldest
     FROM pg_roles r WHERE r.rolname = current_user`)
  const built = Number(process.env.LQ_SCHEMA_VERSION) // Written into the build by next.config.mjs
  const separated = !state.powerful && !state.owner && !state.member && !state.audit
  const inspector = userOf(env.LOCATIONQUEST_EVIDENCE_DATABASE_URL)
  const store = evidenceStore()
  const missingProvider = provider.filter(name => !env[name])
  const missingSignIn = signIn.filter(name => !env[name])
  // LOCATIONQUEST_MCP=on turns the MCP on in production; only the LOCATIONQUEST_MCP_… names (origin, fixtures, test token) are local.
  const local = Object.keys(env).filter(name => name.startsWith('LOCATIONQUEST_LOCAL_') || name.startsWith('LOCATIONQUEST_MCP_')).sort()
  const late = state.oldest !== null && Date.now() - state.oldest.getTime() > 2 * 3_600_000
  return [
    { label: '웹 DB 연결 DATABASE_URL', ok: separated,
      detail: separated ? '실행 역할로 연결했습니다. 소유한 표, 역할 관리, 다른 역할 멤버십, 감사·스위치 표 직접 쓰기가 없습니다.'
        : [state.powerful && '역할 관리·DB 생성·RLS 우회 권한이 있습니다', state.owner && '표를 소유합니다', state.member && '다른 역할의 멤버입니다',
          state.audit && '감사 기록이나 운영 스위치 표를 직접 바꿀 수 있습니다'].filter(Boolean).join('. ') + '.',
      todo: separated ? undefined : 'SQL로 만든 실행 역할 lq_web의 풀 연결로 바꾸고 npm run db:migrate로 실행 권한을 다시 적용하세요.' },
    { label: 'DB 판본', ok: Number.isFinite(built) ? state.version >= built : null,
      detail: `DB ${state.version}` + (Number.isFinite(built) ? ` · 이 배포가 기대하는 판본 ${built}` : ''),
      todo: Number.isFinite(built) && state.version < built ? '마이그레이션을 적용하세요.' : undefined },
    { label: '사진 저장소', ok: store !== undefined, detail: store ? '연결했습니다.' : '없습니다. 사진을 받을 수 없습니다.',
      todo: store ? undefined : 'Vercel 프로젝트에 비공개 Blob 저장소를 연결하세요.' },
    { label: '사진 검사 DB 연결 LOCATIONQUEST_EVIDENCE_DATABASE_URL',
      ok: Boolean(inspector) && inspector !== state.role,
      detail: !inspector ? '없습니다. 매시 사진 재검사가 실행되지 않습니다.' : inspector === state.role ? '웹 연결과 같은 역할입니다.' : '웹과 다른 역할로 연결합니다.',
      todo: !inspector || inspector === state.role ? '사진 검사 역할 lq_inspector의 풀 연결을 넣으세요.' : undefined },
    { label: '매시 사진 재검사 CRON_SECRET', ok: (env.CRON_SECRET ?? '').length >= 32,
      detail: (env.CRON_SECRET ?? '').length >= 32 ? '32자 이상입니다.' : env.CRON_SECRET ? '32자보다 짧아 예약 작업 요청을 거절합니다.' : '없습니다. 예약 작업 요청을 거절합니다.',
      todo: (env.CRON_SECRET ?? '').length >= 32 ? undefined : '32자 이상의 무작위 값을 넣으세요.' },
    { label: '사진 검사 대기', ok: !late,
      detail: state.queued ? `검사를 기다리는 사진 ${state.queued}장 · 가장 오래 ${waited(state.oldest!)}` : '검사를 기다리는 사진이 없습니다.',
      todo: late ? '사진 검사 DB 연결과 CRON_SECRET을 확인하세요.' : undefined },
    webOrigin(env.LOCATIONQUEST_WEB_ORIGIN),
    // Since 2026-12-06 the sign-in is username and password only; the key seals earlier authenticators, kept for turning the step back on.
    { label: '인증 앱 봉인 키 LOCATIONQUEST_OPERATOR_KEY', ok: key.test(env.LOCATIONQUEST_OPERATOR_KEY ?? '') ? true : null,
      detail: key.test(env.LOCATIONQUEST_OPERATOR_KEY ?? '') ? '32바이트 base64url입니다. 로그인은 아이디·비밀번호만 써서 이 키를 쓰지 않습니다. 새 계정으로 옮길 때는 같은 값을 넣습니다.'
        : '없거나 형식이 다릅니다. 로그인은 아이디·비밀번호만 써서 영향이 없습니다.' },
    { label: '미션 제안 서명 키 LOCATIONQUEST_OFFER_KEY', ok: key.test(env.LOCATIONQUEST_OFFER_KEY ?? ''),
      detail: key.test(env.LOCATIONQUEST_OFFER_KEY ?? '') ? '32바이트 base64url입니다.' : '없거나 형식이 다릅니다. 미션을 수락할 수 없습니다.',
      todo: key.test(env.LOCATIONQUEST_OFFER_KEY ?? '') ? undefined : '무작위 32바이트를 base64url(43자)로 넣으세요.' },
    legalPages(missingProvider, env.LOCATIONQUEST_LEGAL_PAGES === 'on'),
    { label: 'SNS 로그인', ok: missingSignIn.length === 0 ? true : missingSignIn.length === signIn.length ? null : false,
      detail: missingSignIn.length === 0 ? '4개 모두 있습니다.' : missingSignIn.length === signIn.length ? '꺼져 있습니다. 참가자는 닉네임 로그인만 씁니다.'
        : `일부만 있습니다. 없는 이름: ${missingSignIn.join(', ')}`,
      todo: missingSignIn.length && missingSignIn.length < signIn.length ? '네 이름을 모두 넣거나 모두 빼세요.' : undefined },
    { label: '로컬 시험 전용 설정', ok: local.length === 0,
      detail: local.length ? `있습니다: ${local.join(', ')}` : '없습니다.',
      todo: local.length ? '운영 프로젝트에서는 빼세요.' : undefined },
  ]
}
