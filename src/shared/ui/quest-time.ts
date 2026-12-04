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
