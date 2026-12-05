import type { AssistSave } from '../contract'

const when = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' })
const at = (value: string) => when.format(new Date(value))

/** The connection now: cut (by the editor or a new approval), ended at its 12 hours, or open until then. */
export function connectionLabel(save: AssistSave, full = false) {
  if (save.revokedAt) return full ? `연결 끊김 · ${at(save.revokedAt)}` : '연결 끊김'
  if (save.ended && save.endsAt) return full ? `연결 끝남 · ${at(save.endsAt)}` : '연결 끝남'
  return full && save.endsAt ? `연결 중 · ${at(save.endsAt)}에 끝남` : '연결 중'
}

/** One line for the draft list: which AI app saved it, when, and whether its connection is still open. */
export function assistLine(client: string | null, save: AssistSave | null) {
  return [`AI 앱 ${client ?? ''}`.trim(), save && at(save.savedAt) + ' 저장', save && connectionLabel(save)].filter(Boolean).join(' · ')
}

/**
 * A draft an AI app saved through the operator MCP: the app, when, the connection and the editor who approved it, whether the connection
 * has ended, and that only a publisher's review here opens it. [운영 MCP 초안 계약](../../../../OPERATOR-SECURITY-CANON.md#운영-mcp-초안-계약)
 */
export function AssistSaved({ client, save, draft }: { client: string | null; save: AssistSave | null; draft: boolean }) {
  return <section className="quest-preview" aria-label="AI 앱 저장 기록">
    <h2>AI 앱이 저장한 초안</h2>
    <p>{[`앱 ${client ?? '이름 없음'}`, save && `${at(save.savedAt)} 저장`].filter(Boolean).join(' · ')}</p>
    {save ? <>
      <p>{`연결 ${save.grantId.slice(0, 8)} · ${save.editor} 계정이 ${at(save.approvedAt)}에 승인`}</p>
      <p>{connectionLabel(save, true)}</p>
    </> : <p>운영 MCP 저장 기록이 없습니다.</p>}
    {draft && <p>AI 앱은 게시하지 못합니다. 게시 담당자가 게시 검수의 미리보기로 미션 문구와 제한 시간을 확인한 뒤 <strong>검수한 코스 게시</strong>를 눌러야 참가자에게 열립니다.</p>}
  </section>
}
