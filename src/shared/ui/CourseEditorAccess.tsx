'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import type { CourseSave } from './course-save'

const sameTab = {
  login: '운영 로그인이 끝났습니다. 새 탭에서 로그인한 뒤 이 탭에서 확인하세요.',
  role: '최고관리자 권한이 없습니다. 권한을 받은 뒤 이 탭에서 다시 확인하세요.',
  discarded: '편집을 시작한 운영 계정과 달라서 저장 전 입력을 버렸습니다.',
  check: '이 탭에 입력을 보관했습니다. 로그인과 현재 판본을 확인하세요.',
}

/** 숨긴 편집기는 같은 탭에 둔다. 다른 계정으로 확인하면 편집기를 내려 입력을 버린다. */
export function CourseEditorAccess({ access, href, children }: { access: CourseSave; href: string; children: ReactNode }) {
  const { lock, busy, baseRevision, message, confirm } = access
  const panel = useRef<HTMLElement>(null)
  const kind = lock?.kind
  useEffect(() => { if (kind) panel.current?.focus() }, [kind])
  return <>
    {lock && <section ref={panel} tabIndex={-1} className="course-editor admin-panel course-group" aria-label="편집을 계속하기">
      {lock.kind === 'conflict'
        ? <p role="status">{`편집은 ${baseRevision}번에서 시작했고 지금은 ${lock.revision}번입니다. 아래 입력을 최신 화면과 비교해 고칠 칸을 다시 입력하세요.`}</p>
        : <p role="status">{message && lock.kind === 'check' ? message : sameTab[lock.kind]}</p>}
      <div className="course-choices">
        {lock.kind === 'discarded' ? <a href={href}>편집 화면 다시 열기</a> : <>
          {lock.kind === 'conflict'
            ? <a href={href} target="_blank" rel="noopener noreferrer">최신 편집 화면 열기(새 탭)</a>
            : <a href="/admin/login" target="_blank" rel="noopener noreferrer">운영 로그인 열기(새 탭)</a>}
          <button type="button" disabled={busy} onClick={confirm}>로그인 확인</button>
        </>}
      </div>
    </section>}
    {kind !== 'discarded' && <div hidden={Boolean(lock && lock.kind !== 'conflict')}>
      <fieldset className="course-access-content" disabled={Boolean(lock) || busy}>{children}</fieldset>
    </div>}
  </>
}
