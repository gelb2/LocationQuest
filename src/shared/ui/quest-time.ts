const questTime = new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Seoul',
})

export function formatQuestTime(value: string) {
  return questTime.format(new Date(value))
}
