'use client'
// 정본: [편집 입력 보존](../../../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본)
import { forgetAllInput } from './kept-input'
import { Say } from './Say'

/** Ends the sign-in and drops the unsaved input this tab kept for it. */
export function SignOutForm({ action, label, className }: { action: string; label: string; className: string }) {
  return <form method="post" action={action} onSubmit={forgetAllInput}>
    <button className={className} type="submit"><Say text={label} /></button>
  </form>
}
