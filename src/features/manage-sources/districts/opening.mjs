// 정본: [박물관과 전통시장, 궁의 여는 시간](../../../../SOURCE-PIPELINE-CANON.md#박물관과-전통시장-궁의-여는-시간)
// 여는 시간과 쉬는 날을 네 언어의 문형으로 적는다. 다 읽지 못한 글은 한국어 원문만 둔다.
import { tongues } from './words.mjs';

const four = said => Object.fromEntries(tongues.map(tongue => [tongue, said(tongue)]));
const week = { ko: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'], en: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'], ja: ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'], de: ['sonntags', 'montags', 'dienstags', 'mittwochs', 'donnerstags', 'freitags', 'samstags'] };
const words = {
  newYear: { ko: '1월 1일', en: '1 January', ja: '1月1日', de: '1. Januar' }, holidays: { ko: '공휴일', en: 'public holidays', ja: '祝日', de: 'Feiertage' }, labour: { ko: '근로자의 날', en: '1 May', ja: '5月1日', de: '1. Mai' },
  seollal: { ko: '설날', en: 'Lunar New Year', ja: '旧正月', de: 'koreanisches Neujahr' }, chuseok: { ko: '추석', en: 'Chuseok', ja: '秋夕(チュソク)', de: 'Chuseok' },
  seollalAll: { ko: '설 연휴', en: 'Lunar New Year holidays', ja: '旧正月連休', de: 'Feiertage zum koreanischen Neujahr' }, chuseokAll: { ko: '추석 연휴', en: 'Chuseok holidays', ja: '秋夕(チュソク)連休', de: 'Chuseok-Feiertage' },
  none: { ko: '연중무휴', en: 'Open all year', ja: '年中無休', de: 'Ganzjährig geöffnet' },
  next: { ko: '쉬는 요일이 공휴일이면 열고 그다음 평일에 쉼', en: 'if that day is a public holiday, open and closed on the next weekday', ja: '休館日が祝日の場合は開館し、次の平日に休館', de: 'fällt der Tag auf einen Feiertag, geöffnet und am nächsten Werktag geschlossen' },
  others: { ko: '그 밖에 정한 날', en: 'and some other days', ja: 'ほか館が定める日', de: 'sowie weitere Tage' },
  onHoliday: { ko: '공휴일', en: 'public holidays', ja: '祝日', de: 'an Feiertagen' }, last: { ko: '입장 마감', en: 'last entry', ja: '最終入場', de: 'letzter Einlass' },
  tour: { ko: '월·목·금요일은 정해진 시각에 해설사와 함께 관람', en: 'Mondays, Thursdays and Fridays by guided tour at set times only', ja: '月・木・金曜日は決まった時刻のガイド付き見学のみ', de: 'montags, donnerstags und freitags nur mit Führung zu festen Zeiten' },
};

/** 쉬는 날. `{ days, marks, next }`를 문형으로 적는다. */
export const closedText = ({ days = [], marks = [], next = false }) => four(tongue => {
  const list = [...days.map(day => week[tongue][day]), ...marks.map(mark => words[mark][tongue])];
  return list.join(tongue === 'ja' ? '、' : ', ') + (next ? ` (${words.next[tongue]})` : '');
});

const short = '일월화수목금토';
/** 표준데이터의 휴관정보. 뜻을 모르는 말이 남으면 원문을 한국어로만 준다. */
export function closedOf(said) {
  let text = said?.replace(/\s+/gu, ' ').trim() ?? '';
  if (!text) return {};
  if (/^연중\s*무휴$/u.test(text)) return words.none;
  const marks = new Set(), days = new Set(), take = (pattern, work) => { text = text.replace(pattern, (...found) => { work(...found); return ' '; }); };
  let next = false;
  take(/\(?(?:단,\s*)?월요일이\s*공휴일(?:,?\s*또는 대체\s*공휴일)?인\s*경우\s*(?:에는\s*)?(?:당일은 개관하고\s*)?그?\s*다음\s*(?:날|첫\s*번째 평일)(?:에 휴관)?\)?|\(월요일이[^)]*다음[^)]*\)|\(단,\s*월요일이[^)]*다음[^)]*\)/gu, () => { next = true; });
  // 학교 기념일과 방학처럼 날짜를 알 수 없는 날은 외국어로 `그 밖에 정한 날`이라 적고, 한국어는 원문을 둔다.
  const whole = said.replaceAll('+', ', ').replace(/\s+/gu, ' ').trim();
  take(/(?:개교|창립|[가-힣]*\s*창학)기념일(?:\([^)]*\))?|방학\s*기간|방학|전시\s*준비\s*기간|기타\s*관장이[가-힣\s]*|국경일|부활\s*대축일|성탄\s*대축일|성삼일|12\/25\s*성탄절/gu, () => marks.add('others'));
  for (const [name, key] of [['설', 'seollal'], ['추석', 'chuseok']]) take(new RegExp(`${name}(?:날|\\s*명절)?\\s*(연휴)?(?:\\s*당일)?`, 'gu'), (_, all) => { marks.add(key + (all ? 'All' : '')); });
  take(/신정|1월\s*1일|(?<!\d)1\.\s?1\.?(?!\d)/gu, () => marks.add('newYear')); take(/근로자의\s*날(?:\(5\.1\))?/gu, () => marks.add('labour'));
  take(/(?:법정|법적|국가)?\s*공휴일/gu, () => marks.add('holidays')); take(/주말/gu, () => { days.add(6); days.add(0); });
  take(/([월화수목금토일])요일|(?<![가-힣])([월화수목금토일])(?![가-힣])/gu, (_, long, single) => days.add(short.indexOf(long ?? single)));
  if (/[가-힣\d]/u.test(text.replace(/매주|휴관|명절|당일|및|등|\s/gu, '')) || !days.size && !marks.size) return { ko: whole };
  if (marks.has('seollalAll')) marks.delete('seollal'); if (marks.has('chuseokAll')) marks.delete('chuseok');
  const order = ['newYear', 'seollal', 'seollalAll', 'chuseok', 'chuseokAll', 'labour', 'holidays', 'others'];
  const text4 = closedText({ days: [...days].sort((a, b) => (a || 7) - (b || 7)), marks: order.filter(mark => marks.has(mark)), next });
  return marks.has('others') ? { ...text4, ko: whole } : text4;
}

/** 여는 시간. `holiday`는 공휴일에 다를 때, `last`는 입장 마감이다. */
export const hoursSaid = ({ open, close, holiday, last, tour }) => four(tongue => `${open}–${close}` + (last ? ` (${words.last[tongue]} ${last})` : '') + (holiday ? `, ${words.onHoliday[tongue]} ${holiday}` : '') + (tour ? (tongue === 'ja' ? '。' : '. ') + words.tour[tongue] : ''));

const notice = '(?:있을 수 있|될 수 있|할 수 있습|중단할 수|상이하|다르[니므]|유동적|바랍니다|참고해|참고 혹은|확인\\s*바람|확인\\s*요망|확인\\s*필수|부탁드립니다|문의해|subject to change|may vary|may change|may be (?:suspended|limited|halted)|vary (?:by|depending|according)|varies|please (?:check|refer|note|contact)|場合があ|ご確認|お問い合わせください|変更される)';
const group = new RegExp(`\\s*\\([^()\\d]*${notice}[^()\\d]*\\)`, 'giu'), sentence = new RegExp(`(?<=^|[\\s※*＊.。])((?:(?:AM|PM|KST|a\\.m\\.|p\\.m\\.)\\s+)*)[^\\d.。()※*＊]*${notice}[^\\d.。()※*＊]*(?:[.。]|(?=[※*＊(])|$)`, 'giu');
/** 여는 시간 글에서 `사정에 따라 바뀔 수 있습니다` 같은 안내 문장을 뺀다. 시각이 하나도 남지 않으면 원문을 둔다. */
export function onlyHours(said) {
  if (!said) return said;
  const left = said.replace(group, ' ').replace(sentence, '$1 ').replace(/\s+(?:[※*＊,-]\s*)+$/gu, '').replace(/\s+/gu, ' ').trim();
  return /\d/u.test(left) ? left : said;
}
