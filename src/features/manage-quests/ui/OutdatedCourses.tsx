'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { questAdminMessage, questAdminRequest } from '../api/admin-quests'

export interface OutdatedCourse {
  id: string
  title: string
  places: { id: string; name: string }[]
}

/** Courses that lost a mission because its place was edited or closed. */
export function OutdatedCourses({ courses, canPublish }: { courses: OutdatedCourse[]; canPublish: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')

  async function republish(course: OutdatedCourse) {
    setBusy(course.id)
    setMessage('')
    try {
      await questAdminRequest('quest-courses/' + course.id + '/edition', 'POST')
      setMessage(course.title + ' 코스를 다시 열었습니다.')
      router.refresh()
    } catch (error) {
      setMessage(questAdminMessage(error))
    } finally {
      setBusy('')
    }
  }

  return <>
    {courses.map(course => <div className="outdated" key={course.id}>
      <p><strong>{course.title}</strong> · {course.places.map(place => place.name).join(', ')} 정보가 바뀌어 완주할 수 없습니다.</p>
      {canPublish ? <button type="button" disabled={busy !== ''} onClick={() => republish(course)}>{busy === course.id ? '여는 중' : '코스 다시 열기'}</button>
        : <p>퀘스트 게시자가 코스를 다시 열어야 합니다.</p>}
    </div>)}
    {message && <p role="status">{message}</p>}
  </>
}
