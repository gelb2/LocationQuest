// 정본: [지도의 서울 행사](../../../../design/UI-CANON.md#지도의-서울-행사)
import { koreanDay } from '../../shared/seoul-events.js';

export const reach = 3000;
const most = 12;

/** 끝나지 않았고 한 달 안에 시작하는 행사. */
export function ahead(events, day) {
  const soon = koreanDay(new Date(Date.parse(day) + 30 * 86_400_000));
  return events.filter(event => event.end >= day && event.start <= soon);
}
export const eventsForView = (events, day, district) => district ? events.filter(event => event.end >= day) : ahead(events, day);
/** 보고 있는 자리에서 3km 안의 행사나 가 볼 곳을 가까운 차례로 고른다. `middle` 은 지도의 자리다. `kept` 는 멀어도 남길 항목의 번호다. */
export function nearest(entries, middle, point, kept) {
  return entries.filter(entry => entry.at).map(entry => { const at = point(...entry.at); return { entry, at, far: Math.hypot(at[0] - middle[0], at[1] - middle[1]) }; })
    .filter(({ entry, far }) => far <= reach || entry.id === kept).sort((a, b) => a.far - b.far);
}
/** 목록에 싣는 열두 줄. */
export const nearby = (entries, middle, point) => nearest(entries, middle, point).slice(0, most);

/** 행사는 언어별 주소를 우선 쓰고, 이전 지도 파일의 기본 주소도 읽는다. */
export const sourceLink = ({ links, link }, tongue) => links?.[tongue]
  ?? (typeof link === 'string' ? link : link?.[tongue] ?? link?.ko);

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
