// 정본: [아르고스 문구](../../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import { limits } from '../../../shared/argos-copy/contract.mjs'
import type { CopyKind, CopyVersion } from '../contract'

const address = '/api/admin/argos-copy'

const errors: Record<string, string> = {
  INVALID_ITEM: '빨간 줄에 적은 칸을 고치세요.',
  COPY_CHANGED: '다른 곳에서 먼저 저장했습니다. 목록을 새로 읽었습니다. 바뀐 값을 확인하고 다시 누르세요.',
  COPY_FIXED: '다른 문구 안에 들어가는 이름은 끄거나 지울 수 없습니다.',
  COPY_LIMIT: `문구는 ${limits.total}개까지 둡니다.`,
  BODY_TOO_LARGE: '파일이나 입력이 너무 큽니다. 파일은 2MB까지 올립니다.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  STORE_UNAVAILABLE: '저장소에 연결하지 못했습니다.',
}
export const failed = '저장 결과를 확인하지 못했습니다. 목록을 다시 읽고 확인하세요.'
export const codeMessage = (body: Record<string, unknown>) => errors[String(body.code)] ?? failed

export async function call(url: string, init?: RequestInit) {
  const response = await fetch(url, init)
  return { ok: response.ok, body: await response.json() as Record<string, unknown> }
}
export const post = (url: string, value: unknown) =>
  call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })

export async function readHistory(id: string) {
  const { ok, body } = await call(`${address}/history?id=${encodeURIComponent(id)}`)
  return ok ? { versions: body.versions as CopyVersion[] } : { message: codeMessage(body) }
}

export type Sent = { id: string } | { message: string; errors: string[]; newer?: CopyVersion }

/**
 * 한 문구를 저장한다. `base` 는 적기 시작한 판본이다. 그사이 다른 곳에서 저장했으면 `newer` 에 그 판본을 돌려준다.
 * 부르는 쪽은 그 번호를 새 `base` 로 삼아야 다음 저장이 된다.
 */
export async function sendCopy(row: { id: string } | null, kind: CopyKind, base: number, value: Record<string, unknown>): Promise<Sent> {
  try {
    const { ok, body } = await post(address, { id: row?.id, kind, baseVersion: base, ...value })
    if (ok) return { id: String(body.id) }
    if (body.code === 'COPY_CHANGED' && row) {
      const newer = (await readHistory(row.id)).versions?.[0]
      return newer ? { errors: [], newer, message: '다른 곳에서 먼저 저장했습니다. 적은 글은 그대로 있습니다. 먼저 저장된 글을 보고 다시 누르면 새 판본으로 저장합니다.' }
        : { errors: [], message: '다른 곳에서 먼저 저장했습니다. 먼저 저장된 글을 읽지 못했습니다. 다시 누르세요.' }
    }
    return { errors: Array.isArray(body.errors) ? body.errors as string[] : [], message: codeMessage(body) }
  } catch { return { errors: [], message: failed } }
}
