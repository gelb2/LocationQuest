import { durationLabel } from '@/shared/ui/quest-time'
import type { ParticipantRecord } from './server/ranking-repository'

const weeks = 12, dayMs = 86_400_000

/** The last twelve weeks, one square a day, oldest first. The last column ends today in Korea. */
export function RecordCard({ record, points }: { record: ParticipantRecord; points: number }) {
  const done = new Map(record.days.map(day => [day.date, day.done]))
  const today = Date.now() + 9 * 3_600_000
  const days = Array.from({ length: weeks * 7 }, (_, index) => new Date(today - (weeks * 7 - 1 - index) * dayMs).toISOString().slice(0, 10))
  return <>
    <dl className="record">
      <div><dt>찾은 장소</dt><dd>{record.done}곳</dd></div>
      <div><dt>시험 점수</dt><dd>{points.toLocaleString('ko-KR')}점</dd></div>
      <div><dt>완주한 코스</dt><dd>{record.courses}개</dd></div>
      <div><dt>평균 시간</dt><dd>{record.averageSeconds === null ? '없음' : durationLabel(record.averageSeconds)}</dd></div>
    </dl>
    {record.done > 0 && <>
      <p className="facts">연속 {record.currentStreak}일 · 가장 길게 {record.bestStreak}일</p>
      <div className="days" role="img" aria-label={`최근 12주 가운데 ${record.days.length}일에 장소를 찾았습니다.`}>
        {days.map(day => <i key={day} className={done.has(day) ? 'on' : undefined} />)}
      </div>
    </>}
  </>
}
