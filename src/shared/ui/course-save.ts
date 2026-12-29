'use client'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { courseCheckHeader, courseOwnerHeader, courseRefusal, isCourseRevision, type CourseLock } from '@/shared/course-editor'

type FieldError = { field: string; message: string }
type CourseAnswer = { code?: string; revision?: number; errors?: FieldError[] }
const messages: Record<string, string> = {
  INVALID_COURSE: '빨간 줄에 적은 칸을 고치세요.',
  STORE_UNAVAILABLE: '저장소에 연결하지 못했습니다. 저장하지 않았습니다.',
}

/** 편집 탭이 처음 받은 계정 대조값과 기준 판본으로 읽기·저장·로그인 확인을 보낸다. */
export function useCourseSave(url: string, owner: string, revision: number) {
  const router = useRouter()
  const [openedBy] = useState(owner)
  const [baseRevision, setBaseRevision] = useState(revision)
  const [lock, setLock] = useState<CourseLock | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<FieldError[]>([])
  const pending = useRef(false)
  const discarded = openedBy !== owner
  if (discarded && lock?.kind !== 'discarded') setLock({ kind: 'discarded' })

  async function run<T>(work: () => Promise<T>) {
    if (pending.current || refreshing || discarded) return
    pending.current = true
    setBusy(true)
    try { return await work() } finally { pending.current = false; setBusy(false) }
  }

  function ask(query = '', init: RequestInit = {}) {
    const headers = new Headers(init.headers)
    headers.set(courseOwnerHeader, openedBy)
    return fetch(url + query, { ...init, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30_000) })
  }

  function refuse(response: Response, answer: CourseAnswer) {
    const next = courseRefusal(response.status, answer.code)
    if (next) setLock(next)
    if (answer.code === 'COURSE_CHANGED') setMessage('다른 곳에서 먼저 저장했습니다. 현재 판본을 확인하세요.')
    return next
  }

  async function save(body: object) {
    if (lock) return
    await run(async () => {
      setMessage(''); setErrors([])
      try {
        const response = await ask('', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, baseRevision }) })
        const answer = await response.json() as CourseAnswer
        if (!response.ok) {
          if (!refuse(response, answer)) {
            if (response.status >= 500 && answer.code !== 'STORE_UNAVAILABLE') throw new Error()
            setErrors(answer.errors ?? [])
            setMessage(messages[String(answer.code)] ?? '저장하지 못했습니다. 다시 누르세요.')
          }
          return
        }
        if (answer.revision !== baseRevision + 1) throw new Error()
        setBaseRevision(answer.revision)
        startRefresh(() => router.refresh())
      } catch {
        setLock({ kind: 'check' })
        setMessage('저장 결과를 확인하지 못했습니다. 현재 판본을 확인하세요.')
      }
    })
  }

  async function readVersion<T>(revision: number) {
    if (lock) return
    return run(async () => {
      const response = await ask('?revision=' + revision)
      const answer = await response.json()
      if (!response.ok) {
        if (refuse(response, answer as CourseAnswer)) return
        throw new Error()
      }
      return answer as T
    })
  }

  async function confirm() {
    if (!lock || lock.kind === 'discarded') return
    await run(async () => {
      setLock({ kind: 'check' })
      setMessage('')
      try {
        const response = await ask('', { method: 'GET', headers: { [courseCheckHeader]: '1' } })
        const answer = await response.json() as CourseAnswer
        if (!response.ok) {
          if (!refuse(response, answer)) throw new Error()
          return
        }
        if (!isCourseRevision(answer.revision) || Object.keys(answer).length !== 1) throw new Error()
        setLock(answer.revision === baseRevision ? null : { kind: 'conflict', revision: answer.revision })
      } catch { setMessage('로그인과 현재 판본을 확인하지 못했습니다. 다시 누르세요.') }
    })
  }

  return { baseRevision, lock, busy: busy || refreshing, message, save, readVersion, confirm,
    wrong: (field: string) => errors.find(error => error.field === field)?.message }
}

export type CourseSave = ReturnType<typeof useCourseSave>
