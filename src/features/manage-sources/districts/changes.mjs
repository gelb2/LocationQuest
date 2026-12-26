// 정본: [자치구 소식의 한살이](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식의-한살이)
// 어제 실은 날짜를 기억해 두었다가 바뀐 행사를 찾는다. 바뀐 날부터 이레 동안 앞의 날짜를 함께 보인다.
const shownDays = 7, daysFrom = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** `past`는 행사 번호마다 마지막으로 실은 날짜. 다달이 늘어나는 예약 묶음(`rolling`)은 바뀐 것으로 보지 않는다. */
export function follow(events, past, day) {
  const next = Object.fromEntries(Object.entries(past).filter(([, row]) => row.end >= day));
  const shown = events.map(({ rolling, ...event }) => {
    const { start, end } = event, old = next[event.id];
    const moved = old && !rolling && (old.start !== start || old.end !== end);
    let was = moved ? { start: old.start, end: old.end, on: day } : old?.was;
    // 하루 만에 원래 날짜로 돌아오면 바뀐 일이 없던 것이다.
    if (moved && old.was?.start === start && old.was.end === end) was = undefined;
    if (was && daysFrom(was.on, day) >= shownDays) was = undefined;
    next[event.id] = { start, end, ...(was && { was }) };
    return was ? { ...event, before: { start: was.start, end: was.end } } : event;
  });
  return { events: shown, past: next };
}
