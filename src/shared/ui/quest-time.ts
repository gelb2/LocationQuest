const questTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Seoul',
})

export function formatQuestTime(value: string) {
  return questTime.format(new Date(value))
}

export function durationLabel(total: number) {
  const hours = Math.floor(total / 3600), minutes = Math.floor(total % 3600 / 60), seconds = hours ? 0 : total % 60
  return [hours && hours + '시간', minutes && minutes + '분', (seconds || total < 60) && seconds + '초'].filter(Boolean).join(' ')
}

/** A course without a time limit stores the largest integer of seconds. Every other limit is a day at most. */
export const timeLimited = (seconds: number) => seconds <= 86_400

export const limitLabel = (seconds: number) => timeLimited(seconds) ? '제한 시간 ' + durationLabel(seconds) : '제한 시간 없음'

/** More than a day left can only be a mission without a time limit. */
export const untimed = (deadlineAt: string, serverNow: string) => !timeLimited((Date.parse(deadlineAt) - Date.parse(serverNow)) / 1000)
