// 정본: [자치구 소식 가공](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-가공)
// 글에 적힌 이름표(기간, 장소, 요금 …) 뒤의 값만 읽는다. 적히지 않은 값은 비워 두고, 날짜를 확인할 수 없는 글은 이유와 함께 버린다.

const pad = n => String(n).padStart(2, '0');
const weekdays = '일월화수목금토';
const day = String.raw`(?:\s*일)?\.?\s*(?:[(（]\s*([일월화수목금토]|Sun|Mon|Tue|Wed|Thu|Fri|Sat)[^)）]{0,12}[)）])?`;
const clock = String.raw`(?:\s*,?\s*(?:오전|오후|낮|밤)?\s*\d{1,2}\s*(?::\s*\d{2}|시(?:\s*\d{1,2}\s*분)?))?`;
const first = new RegExp(String.raw`(20\d\d)\s*(?:[.\-/]|년)\s*(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})(?!\d)${day}`, 'u');
const until = new RegExp(String.raw`^${clock}\s*(?:[~∼～〜–—]|부터|\s-\s|-\s*(?=20\d\d))\s*(?:(20\d\d)\s*(?:[.\-/]|년)\s*)?(?:(\d{1,2})\s*(?:[.\-/]|월)\s*)?(\d{1,2})(?![\d:시])${day}`, 'u');
const english = { Sun: '일', Mon: '월', Tue: '화', Wed: '수', Thu: '목', Fri: '금', Sat: '토' };

function dateOf(year, month, date, weekday) {
  const at = new Date(Date.UTC(year, month - 1, date));
  if (at.getUTCMonth() !== month - 1 || at.getUTCDate() !== date) return null;
  const said = english[weekday] ?? weekday;
  return { iso: `${year}-${pad(month)}-${pad(date)}`, fits: !said || weekdays[at.getUTCDay()] === said };
}

// 연도 없이 요일만 적은 날짜는 올해와 앞뒤 해 가운데 요일이 맞는 해가 하나일 때만 읽는다.
const yearless = /(?<![\d.])(?:'?(\d\d)\s*\.\s*)?(\d{1,2})\s*(?:[./]|월)\s*(\d{1,2})(?!\d)(?:\s*일)?\.?\s*[(（]\s*([일월화수목금토])[^)）]{0,12}[)）]/u;
function withYear(text, now) {
  const said = yearless.exec(text);
  if (!said || +said[2] > 12 || +said[3] > 31) return null;
  const years = (said[1] ? [2000 + +said[1]] : [now - 1, now, now + 1]).filter(year => dateOf(year, +said[2], +said[3], said[4])?.fits);
  return years.length === 1 ? text.slice(0, said.index) + `${years[0]}.${said[2]}.${said[3]}(${said[4]})` + text.slice(said.index + said[0].length) : null;
}

/** 글에서 첫 기간을 읽는다. 요일이 날짜와 어긋나면 잘못 적힌 날짜라 쓰지 않는다. */
export function periodOf(said, now = new Date().getFullYear()) {
  // 궁능유적본부는 해를 `'26.11.3.`처럼 적는다.
  const text = said.replace(/['’‘](\d\d)(?=\s*\.\s*\d{1,2}\s*\.)/gu, '20$1');
  const from = first.exec(text);
  if (!from) {
    const whole = withYear(text, now);
    if (!whole) return { reason: '날짜 없음' };
    const found = periodOf(whole, now);
    return found.start ? { ...found, guessed: true } : found;
  }
  const start = dateOf(+from[1], +from[2], +from[3], from[4]);
  if (!start) return { reason: '달력에 없는 날짜' };
  const to = until.exec(text.slice(from.index + from[0].length));
  let end = start;
  if (to) {
    const month = +(to[2] ?? from[2]), year = +(to[1] ?? (month < +from[2] ? +from[1] + 1 : from[1]));
    // `2026.12.29(화) ~ 2026.12.31`의 앞 연도가 옳고 뒤 연도를 빠뜨린 경우만 채운다.
    end = dateOf(year, month, +to[3], to[4]);
    if (!end) return { reason: '달력에 없는 날짜' };
  }
  if (!start.fits || !end.fits) return { reason: '요일이 날짜와 다름' };
  if (end.iso < start.iso) return { reason: '끝나는 날이 앞섬' };
  return { start: start.iso, end: end.iso };
}

const labels = {
  period: ['개최기간', '공연기간', '전시기간', '행사기간', '축제기간', '운영기간', '행사일시', '공연일시', '전시일시', '공연일정', '행사일정', '전시일정', '개최일시', '공연일자', '전시일자', '행사일자', '운영일시', '공연일', '전시일', '기간', '일시', '일자', '날짜', '일정'],
  place: ['축제장소', '공연장소', '전시장소', '행사장소', '개최장소', '공연장', '장소', '위치'],
  fee: ['관람료', '입장료', '관람요금', '이용요금', '티켓가격', '티켓', '참가비', '참여비', '가격', '요금', '기본가', '비용'],
  hours: ['이용시간', '관람시간', '운영시간', '공연시간', '전시시간', '행사시간', '시간'],
};
const others = ['개최지역', '전화번호', '웹사이트', '장애인 편의시설', '주소', '축제성격', '접수기간', '신청기간', '모집기간', '예매기간', '접수일시', '접수일자', '공연진', '전시명', '공연명', '행사명', '신청방법', '신청일시', '모집인원', '모집대상', '관람연령', '관람등급', '연령', '연 령', '대상', '문의', '주최', '주관', '후원', '예매', '장르', '구분', '구 분', '출연', '지휘', '러닝타임', '소요시간', '할인혜택', '할인', '부가비용', '접수', '신청', '정원', '내용', '작품', '작가', '프로그램', '첨부파일', '첨부', '작성자', '작성일', '등록일', '담당부서', '조회수', '자세히', '예매하기', '문의처', '담당', '공연정보', '전시정보', '공연문의', '전시문의', '공연종료', '행사종료', '전시종료', '상영작', '관람인원', '주최·주관', '주최/주관', '주최 및 주관', '제작', '협력', '협찬', '예약', '참여방법', '참가방법', '운영시간대', '주차', '비용안내', '홈페이지', '비고', '주의사항', '유의사항'];
const loose = word => [...word.replaceAll(' ', '')].join('\\s*');
// 긴 이름표를 먼저 본다. `접수기간`을 `기간`으로 읽지 않으려고 앞이 한글이면 이름표로 치지 않는다.
const names = [...Object.values(labels).flat(), ...others].sort((a, b) => b.length - a.length);
const label = new RegExp(String.raw`(?<![가-힣])(${names.map(loose).join('|')})(?:\s*[:：|/·]\s*|(?=\s))`, 'gu');

const bullets = /\s*자세히\s*보기|(?<=\S)\s*(?:[■□▪▫●◎◆◇▶▷♥☞✔✅📍📅※]|\s[가-하]\.(?=\s|$)|\s[-*·](?=[가-힣]))/u, menu = /^(?:안내|대관|및|별|은|는|을|를|이|가|에)(?=\s|$)/u;

/** 이름표마다 다음 이름표까지의 글. 같은 이름표가 또 나오면 첫 값을 둔다. */
export function labelled(text) {
  const marks = [...text.matchAll(label)].map(mark => ({ name: mark[1].replace(/\s/gu, ''), at: mark.index, from: mark.index + mark[0].length }));
  const said = {};
  for (const [index, mark] of marks.entries()) {
    const value = text.slice(mark.from, marks[index + 1]?.at ?? mark.from + 200).split(bullets)[0].replace(/\s+/gu, ' ').replace(/^[\s:：\-|·○●■□▶▷ㅇ※]+|[\s\-|·○●■□▶▷ㅇ※,]+$/gu, '').trim();
    for (const [key, list] of Object.entries(labels)) if (list.includes(mark.name) && value && !menu.test(value) && !said[key]) said[key] = value;
  }
  return said;
}

const short = (text, limit) => text && text.length <= limit ? text : undefined;
const times = /(?:[01]?\d|2[0-4])\s*[:：]\s*[0-5]\d(?:\s*[~∼～\-–]\s*(?:[01]?\d|2[0-4])\s*[:：]\s*[0-5]\d)?/gu;
/** `오후 7시 30분`을 `19:30`으로 바꾼다. */
const clocks = text => text.replace(/(?:(오전|오후|낮|밤|저녁)\s*)?(\d{1,2})\s*시(?!\s*간)(?:\s*(\d{1,2})\s*분|\s*(반))?/gu, (all, half, hour, minute, middle) =>
  +hour > 24 ? all : `${pad(+hour + (/오후|저녁|밤|낮/u.test(half ?? '') && +hour < 12 && !(half === '낮' && +hour > 9) ? 12 : 0))}:${middle ? '30' : pad(+(minute ?? 0))}`);

/** 요금 글에서 무료인지 읽는다. 적히지 않았으면 undefined다. `성인 3,000 / 미취학 무료`는 유료다. */
export const freeOf = fee => !fee ? undefined : /\d[\d,]*\s*(?:원|만\s*원)|\d,\d{3}|유료/u.test(fee) && !/^\s*(?:전석\s*)?무료/u.test(fee) ? false : /무료|^0\s*원?$/u.test(fee) ? true : undefined;

/** 상세 글 하나를 사실로 바꾼다. `bare`는 목록이 기간에 이름표를 붙이지 않는 곳이다. */
export function factsOf(text, bare = false) {
  const said = labelled(text), period = periodOf(said.period ?? (bare ? text : ''));
  const hours = [...new Set([...clocks(`${said.hours ?? ''} ${said.period ?? ''}`).matchAll(times)].map(([time]) => time.replace(/\s/gu, '').replace(/[∼～–-]/u, '~').replace('：', ':')))].filter(time => !time.startsWith('00:00') && time !== '23:59').slice(0, 3);
  return { ...period, place: short(said.place, 60), fee: short(said.fee, 80), free: freeOf(said.fee), hours: hours.length ? hours.join(', ') : undefined };
}

const kinds = [
  ['festival', /축제|페스티벌|페스타|해맞이|해돋이|달맞이|야행|퍼레이드|문화제|빛초롱|크리스마스\s*마켓|카니발/u],
  ['exhibition', /전시|개인전|기획전|특별전|회원전|초대전|사진전|수상작|비엔날레|아트페어|[가-힣]展|\s전$/u],
  ['performance', /공연|음악회|콘서트|연주회|뮤지컬|연극|오페라|발레|국악|무용|리사이틀|합창|재즈|클래식|버스킹|독주회|판소리|마술|영화(?!산업)|(?<!화)상영|시네마|버라이어티/u],
  ['event', /행사|마켓|장터|플리마켓|체험|투어|해설|걷기|개장|눈놀이터|눈썰매|얼음썰매|스케이트|박람회|대회|팝업|산책/u],
];
const notForVisitors = /모집|체험단|오리엔테이션|채용|입찰|공고|공모|선정(?!작)|심의|결과(?!보고\s*(?:展|전))|수강|강좌|강의|교육생|아카데미|설명회|대관\s*(?:신청|안내|접수)|간담회|주민자치|자치회관|보조금|지원사업\s*(?:안내|신청)|임명|합격|서포터즈|봉사|일자리|고시|안내문|취소|연기(?:\s*안내)?\s*$|행사\s*연기|신년인사회|사전예약\s*서비스|오페라글라스|순회일정|워크숍|워크샵|특강|상담|자문|평가|회의|소식지|온라인|교실|북큐레이션|자율학습|자녀교육|교육\s*프로그램|읽는\s*인간|가이드\s*\d+월호/u;

/** 제목으로 종류를 정한다. 방문객이 갈 수 있는 것이 아니면 null이다. */
export function kindOf(title, hint) {
  if (/^\s*[([【][^)\]】]*(?:모집|채용)[^)\]】]*[)\]】]/u.test(title)) return null;
  // 구립도서관의 강좌와 독서 모임은 동네 회원의 일이다. 전시와 공연은 그대로 둔다.
  if (/도서관[\])]/u.test(title) && !/전시|공연|음악회|콘서트/u.test(title)) return null;
  if (notForVisitors.test(title.replace(/^\s*[([【][^)\]】]*[)\]】]/u, ' '))) return null;
  return kinds.find(([, shape]) => shape.test(title))?.[0] ?? hint ?? null;
}

/** 이름으로 종류를 모르는 행사는 열리는 자리로 정한다. */
export const kindAt = (title, place = '', kind) => kinds.some(([, shape]) => shape.test(title)) ? kind : /미술관|박물관|갤러리|전시|뮤지엄/u.test(place) ? 'exhibition' : /극장|공연장|콘서트홀|아트홀|아트힐/u.test(place) ? 'performance' : kind;

/** 취소와 연기 글을 원래 글과 잇는 이름. */
export const calledOff = title => /취소|연기/u.test(title) && !/연기\s*(?:력|자|상)/u.test(title);
export const coreOf = title => titleOf(title).replace(/취소|연기|행사|운영|개최|안내|알림|연장|[^\p{L}\p{N}]/gu, '');

/** 제목 앞뒤의 상태 표시와 군더더기를 뗀다. */
export const titleOf = title => title.replace(/^\s*[\p{Extended_Pictographic}\uFE0F\s]+|[\p{Extended_Pictographic}\uFE0F\s]+$/gu, '').replace(/^\s*[[(](?:기획|대관|공동기획|협력전시|대관전시|대관공연|기획공연|기획전시|뮤지컬|연극|콘서트|음악|클래식|무용|국악|전시|복합|발표회|축제|행사)[\])]\s*/u, '').replace(/^\s*【[^】]*\d[^】]*】\s*/u, '').replace(/^(?:\s*(?:새글|NEW|HOT|공지|진행중|예정|종료|기획|대관|공동기획|전시중|공연예정|공연|전시|강좌|축제|행사|\d{1,2}\s+\d{1,2}월)(?=\s))+/gu, '')
  .replace(/(?:NEW|새글|(?:pdf|jpg|png|다중|여러개의)\s*파일\s*첨부|다중파일|자세히\s*보기|상세보기)\s*$/gu, '').replace(/\s*(?:개최|관람|행사)?\s*(?:안내|알림|개최)\s*(?:드립니다)?\s*[.!]*$/u, '').replace(/\s+/gu, ' ').trim();
