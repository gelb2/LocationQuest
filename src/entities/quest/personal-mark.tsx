// 정본: [개인 코스](../../../QUEST-COURSE-CANON.md#코스-정책)

/** Marks a course a participant's AI made: only its maker sees it, and it stays out of rankings, stamps and races. */
export function PersonalMark({ client }: { client?: string }) {
  return <p className="personal-mark">AI로 만든 개인 코스{client && <span> · {client}</span>}</p>
}

export const personalNote = '나만 보는 코스라 순위, 동네 도장, 겨루기에 넣지 않습니다.'
