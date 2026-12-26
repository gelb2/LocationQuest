// 정본: [지도의 서울 행사](../../../../design/UI-CANON.md#지도의-서울-행사)
const reach = 3000, most = 12;

/** 오늘의 한국 날짜. */
export const koreanDay = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' }).format(now);

/** 보고 있는 자리에서 3km 안의 행사를 가까운 차례로 고른다. 끝난 행사는 빼고, 한 달 안에 시작하는 것까지 싣는다. `middle` 은 지도의 자리다. */
export function nearby(events, middle, point, day) {
  const soon = koreanDay(new Date(Date.parse(day) + 30 * 86_400_000));
  return events.filter(event => event.end >= day && event.start <= soon)
    .map(event => { const at = point(...event.at); return { event, at, far: Math.hypot(at[0] - middle[0], at[1] - middle[1]) }; })
    .filter(({ far }) => far <= reach).sort((a, b) => a.far - b.far).slice(0, most);
}

const locales = { ko: 'ko-KR', en: 'en-GB', ja: 'ja-JP', de: 'de-DE' };
/** 고른 언어로 적은 기간. */
export function spanText({ start, end }, tongue) {
  const form = new Intl.DateTimeFormat(locales[tongue], { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
  return start === end ? form.format(new Date(start)) : form.formatRange(new Date(start), new Date(end));
}

/** 요금. 적히지 않은 행사는 비운다. */
export function feeText(fee, say) {
  if (fee === undefined) return '';
  if (!fee?.length) return say(fee ? '무료' : '유료');
  const [low, high] = fee.map(value => '₩' + value.toLocaleString('en-US'));
  return low === high ? low : `${low} – ${high}`;
}

/** 하루 한 번 바뀌는 행사 목록. 받지 못하면 비우고, 지도는 행사 칸 없이 열린다. */
export async function readEvents(fetcher = fetch) {
  try {
    const answer = await fetcher('/seoul-events/map.json', { signal: AbortSignal.timeout(8000) });
    if (answer.ok) return (await answer.json()).events.filter(({ title, at }) => title?.ko && at?.length === 2);
  } catch { /* 연결이 끊겼거나 행사 목록이 없는 곳에서 열었다. */ }
  return [];
}
