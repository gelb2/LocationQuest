'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { operationsSwitches, type OperationsSettings, type OperationsSwitch } from '../contract'

const errors: Record<string, string> = {
  INVALID_SETTINGS: '변경 사유를 적으세요.',
  SETTINGS_CHANGED: '다른 최고관리자가 먼저 바꿨습니다. 바뀐 값을 확인한 뒤 다시 저장하세요.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

export function SettingsForm({ settings }: { settings: Pick<OperationsSettings, OperationsSwitch | 'revision'> }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget, input = new FormData(form)
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: settings.revision, reason: input.get('reason'),
          ...Object.fromEntries(operationsSwitches.map(({ key }) => [key, input.has(key)])) }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (result.code === 'SETTINGS_CHANGED') router.refresh()
        return setMessage(errors[result.code] ?? '저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
      }
      form.reset()
      setMessage(result.outcome === 'changed' ? '운영 스위치를 저장했습니다.' : '바뀐 값이 없습니다.')
      router.refresh()
    } catch {
      setMessage('저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form key={settings.revision} className="review-form operator-form" onSubmit={save}>
    <fieldset className="mission-fields">
      <legend>{`운영 스위치 · 판본 ${settings.revision}`}</legend>
      {operationsSwitches.map(({ key, label, effect }) => <div key={key}>
        <label className="check"><input name={key} type="checkbox" defaultChecked={settings[key]} /><strong>{label}</strong></label>
        <p>{effect}</p>
      </div>)}
    </fieldset>
    <label>변경 사유<textarea name="reason" required maxLength={500} rows={2} /></label>
    <button type="submit" disabled={busy}>운영 스위치 저장</button>
    {message && <p role="status">{message}</p>}
  </form>
}
