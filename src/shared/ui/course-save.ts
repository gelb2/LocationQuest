'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

type FieldError = { field: string; message: string }
const messages: Record<string, string> = {
  INVALID_COURSE: '빨간 줄에 적은 칸을 고치세요.',
  COURSE_CHANGED: '다른 곳에서 먼저 저장했습니다. 화면을 새로 열어 바뀐 값을 확인하세요.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  STORE_UNAVAILABLE: '저장소에 연결하지 못했습니다. 저장하지 않았습니다.',
}

/** 지도 코스의 두 편집기가 함께 쓰는 저장: 같은 요청, 칸별 오류, 저장한 뒤 다시 읽기. */
export function useCourseSave(url: string) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  async function save(body: object) {
    setBusy(true); setMessage(''); setErrors([])
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const answer = await response.json() as { code?: string; errors?: FieldError[] }
      if (response.ok) router.refresh()
      else { setErrors(answer.errors ?? []); setMessage(messages[String(answer.code)] ?? '저장하지 못했습니다. 다시 누르세요.') }
    } catch { setMessage('저장 결과를 확인하지 못했습니다. 화면을 새로 열어 확인하세요.') } finally { setBusy(false) }
  }
  return { busy, message, save, wrong: (field: string) => errors.find(error => error.field === field)?.message }
}
