// 정본: [자치구 화면](../../../../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 자치구 화면의 네 언어 글. 날짜, 요금, 기간은 여기 문형으로만 적는다.
export const tongues = ['ko', 'en', 'ja', 'de'];
export const tongueNames = { ko: '한국어', en: 'English', ja: '日本語', de: 'Deutsch' };

const roman = 'jongno jung yongsan seongdong gwangjin dongdaemun jungnang seongbuk gangbuk dobong nowon eunpyeong seodaemun mapo yangcheon gangseo guro geumcheon yeongdeungpo dongjak gwanak seocho gangnam songpa gangdong'.split(' ');
const korean = '종로 중 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동'.split(' ');
const kanji = '鍾路 中 龍山 城東 広津 東大門 中浪 城北 江北 道峰 蘆原 恩平 西大門 麻浦 陽川 江西 九老 衿川 永登浦 銅雀 冠岳 瑞草 江南 松坡 江東'.split(' ');
/** 자치구 이름. 일본어 한자는 지도의 이름과 같다. */
export const districtName = (id, tongue) => {
  const at = roman.indexOf(id);
  return tongue === 'ko' ? korean[at] + '구' : tongue === 'ja' ? kanji[at] + '区' : id[0].toUpperCase() + id.slice(1) + '-gu';
};
export const districtIds = roman;

const months = { en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), de: 'Jan. Feb. März Apr. Mai Juni Juli Aug. Sept. Okt. Nov. Dez.'.split(' ') };
const parts = iso => iso.split('-').map(Number);
export function dayText(iso, tongue) {
  const [year, month, date] = parts(iso);
  if (tongue === 'ko') return `${year}년 ${month}월 ${date}일`;
  if (tongue === 'ja') return `${year}年${month}月${date}日`;
  return tongue === 'de' ? `${date}. ${months.de[month - 1]} ${year}` : `${date} ${months.en[month - 1]} ${year}`;
}
/** 기간. 같은 해와 같은 달은 되풀이하지 않는다. */
export function periodText(start, end, tongue) {
  if (start === end) return dayText(start, tongue);
  const [y1, m1, d1] = parts(start), [y2, m2, d2] = parts(end), last = dayText(end, tongue);
  if (y1 !== y2) return dayText(start, tongue) + ' – ' + last;
  if (tongue === 'ko') return dayText(start, tongue) + ' – ' + (m1 === m2 ? '' : `${m2}월 `) + `${d2}일`;
  if (tongue === 'ja') return dayText(start, tongue) + ' – ' + (m1 === m2 ? '' : `${m2}月`) + `${d2}日`;
  const name = month => months[tongue][month - 1], dot = tongue === 'de' ? '.' : '';
  return `${d1}${dot}${m1 === m2 ? '' : ' ' + name(m1)} – ${last}`;
}

/** 화면에 적는 기간. 한 해 넘게 이어지는 상설 전시와 해설은 끝나는 날만 적는다. */
export const whenText = (start, end, day, tongue) => start <= day && Date.parse(end) - Date.parse(start) > 366 * 86_400_000 ? fill(say.until[tongue], { DATE: dayText(end, tongue) }) : periodText(start, end, tongue);

/** 시각. 여는 시간의 범위가 있으면 범위만 적는다. 그 옆의 낱개는 입장 마감이나 매표 시각이다. */
export function hoursText(hours) {
  const all = hours?.split(/\s*,\s*/u) ?? [], spans = all.filter(one => one.includes('~'));
  return (spans.length ? spans : all).join(', ').replaceAll('~', '–');
}

/** 요금 글에서 원 단위 금액을 읽는다. `2만 5천원`처럼 읽기 어려운 말이 있으면 비운다. */
export function amounts(fee) {
  if (!fee || /천\s*원|\d\s*만\s*\d/u.test(fee)) return [];
  const found = [...fee.matchAll(/(\d[\d,]*)\s*(만)?\s*원/gu)].map(([, number, ten]) => Number(number.replaceAll(',', '')) * (ten ? 10_000 : 1));
  return found.every(value => value >= 100 && value <= 2_000_000) ? found : [];
}
const won = value => '₩' + value.toLocaleString('en-US');
/** 요금. 적히지 않았으면 비운다. 구민·단체 할인은 방문객의 값이 아니어서 가장 높은 값과 함께 범위로 적는다. */
export function feeText({ fee, free }, tongue) {
  if (free === true) return say.free[tongue];
  if (free !== false) return '';
  if (tongue === 'ko' && fee) return fee;
  const found = amounts(fee), [low, high] = [Math.min(...found), Math.max(...found)];
  return !found.length ? say.paid[tongue] : low === high ? won(low) : `${won(low)} – ${won(high)}`;
}

/** 가 볼 곳의 어른 관람료. */
export const admissionText = (fee, tongue) => fee === undefined ? '' : fee === 0 ? say.free[tongue] : fill(say.adult[tongue], { WON: tongue === 'ko' || tongue === 'ja' ? fee.toLocaleString('en-US') : won(fee) });

export const say = {
  free: { ko: '무료', en: 'Free', ja: '無料', de: 'Eintritt frei' },
  paid: { ko: '유료', en: 'Paid entry', ja: '有料', de: 'Kostenpflichtig' },
  city: { ko: '서울', en: 'Seoul', ja: 'ソウル', de: 'Seoul' },
  indexTitle: { ko: '서울 25개 자치구, 지금 열리는 행사와 가 볼 곳', en: 'Seoul by district: what’s on now and places to visit', ja: 'ソウル25区の開催中のイベントと見どころ', de: 'Seoul nach Bezirken: aktuelle Veranstaltungen und Sehenswertes' },
  indexHead: { ko: '서울 25개 자치구', en: 'Seoul, district by district', ja: 'ソウルを区ごとに', de: 'Seoul, Bezirk für Bezirk' },
  title: { ko: '{NAME} 행사와 가 볼 곳', en: '{NAME}, Seoul: events and places to visit', ja: 'ソウル {NAME}のイベントと見どころ', de: '{NAME}, Seoul: Veranstaltungen und Sehenswertes' },
  indexAbout: { ko: '서울 25개 자치구에서 열리는 축제·전시·공연 {EVENTS}건과 가 볼 곳 {PLACES}곳을 모았습니다. 매일 새로 고칩니다.', en: '{EVENTS} festivals, exhibitions and shows and {PLACES} places across Seoul’s 25 districts, updated daily.', ja: 'ソウル25区の祭り・展示・公演{EVENTS}件と見どころ{PLACES}か所を区ごとに掲載。毎日更新。', de: '{EVENTS} Feste, Ausstellungen und Aufführungen und {PLACES} Orte in den 25 Bezirken Seouls, täglich aktualisiert.' },
  now: { ko: '지금 열림', en: 'On now', ja: '開催中', de: 'Läuft gerade' },
  soon: { ko: '곧 열림', en: 'Coming up', ja: '開催予定', de: 'Demnächst' },
  off: { ko: '취소되거나 미뤄진 행사', en: 'Cancelled or postponed', ja: '中止・延期', de: 'Abgesagt oder verschoben' },
  cancelled: { ko: '취소되었습니다.', en: 'Cancelled.', ja: '中止になりました。', de: 'Abgesagt.' },
  postponed: { ko: '미뤄졌습니다. 새 날짜는 아직 발표되지 않았습니다.', en: 'Postponed. No new date has been announced.', ja: '延期になりました。新しい日程は未発表です。', de: 'Verschoben. Ein neuer Termin steht noch nicht fest.' },
  moved: { ko: '날짜가 바뀌었습니다. 원래 {WHEN}', en: 'New dates. Previously {WHEN}', ja: '日程が変わりました。変更前 {WHEN}', de: 'Neuer Termin. Zuvor {WHEN}' },
  until: { ko: '{DATE}까지', en: 'Until {DATE}', ja: '{DATE}まで', de: 'Bis {DATE}' },
  none: { ko: '지금 알려진 행사가 없습니다.', en: 'No events are listed right now.', ja: '現在掲載中のイベントはありません。', de: 'Derzeit sind keine Veranstaltungen eingetragen.' },
  festivals: { ko: '서울의 축제', en: 'Festivals across Seoul', ja: 'ソウルの祭り', de: 'Feste in Seoul' },
  near: { ko: '가까운 구의 행사', en: 'Events in nearby districts', ja: '近くの区のイベント', de: 'Veranstaltungen in Nachbarbezirken' },
  yearly: { ko: '해마다 열리는 축제', en: 'Annual festivals', ja: '毎年開かれる祭り', de: 'Jährliche Feste' },
  lastTime: { ko: '지난번 {WHEN}', en: 'Last held {WHEN}', ja: '前回 {WHEN}', de: 'Zuletzt {WHEN}' },
  nextTime: { ko: '다음 날짜는 주최 쪽 안내에서 확인하세요.', en: 'Check with the organiser for the next dates.', ja: '次回の日程は主催者の案内をご確認ください。', de: 'Den nächsten Termin bitte beim Veranstalter erfragen.' },
  districts: { ko: '자치구별로 보기', en: 'By district', ja: '区ごとに見る', de: 'Nach Bezirk' },
  events: { ko: '행사', en: 'Events', ja: 'イベント', de: 'Veranstaltungen' },
  places: { ko: '가 볼 곳', en: 'Places to visit', ja: '見どころ', de: 'Sehenswertes' },
  hours: { ko: '여는 시간', en: 'Hours', ja: '営業時間', de: 'Öffnungszeiten' },
  closed: { ko: '쉬는 날', en: 'Closed', ja: '休み', de: 'Geschlossen' },
  admission: { ko: '관람료', en: 'Admission', ja: '観覧料', de: 'Eintritt' },
  adult: { ko: '어른 {WON}원', en: 'Adults {WON}', ja: '大人 {WON}ウォン', de: 'Erwachsene {WON}' },
  way: { ko: '가는 길', en: 'Getting there', ja: '行き方', de: 'Anfahrt' },
  street: { ko: '주소', en: 'Address', ja: '住所', de: 'Adresse' },
  map: { ko: '3D 지도에서 보기', en: 'See on the 3D map', ja: '3Dマップで見る', de: 'Auf der 3D-Karte' },
  mapDistrict: { ko: '{NAME} 3D 지도 열기', en: 'Open the 3D map of {NAME}', ja: '{NAME}の3Dマップを開く', de: '3D-Karte von {NAME} öffnen' },
  all: { ko: '서울 25개 자치구', en: 'All 25 districts', ja: 'ソウル25区', de: 'Alle 25 Bezirke' },
  received: { ko: '행사 자료를 마지막으로 받은 날', en: 'Event data last received', ja: 'イベント情報の最終取得日', de: 'Veranstaltungsdaten zuletzt abgerufen' },
  stale: { ko: '새 자료를 받지 못하고 있습니다. 가기 전에 주최 쪽 안내를 확인하세요.', en: 'New data has not arrived for several days. Check the organiser’s page before you go.', ja: '新しい情報を取得できていません。お出かけ前に主催者の案内をご確認ください。', de: 'Seit mehreren Tagen kamen keine neuen Daten. Bitte vor dem Besuch die Seite des Veranstalters prüfen.' },
  korea: { ko: '시각은 한국 시각입니다.', en: 'Times are Korea Standard Time (UTC+9).', ja: '時刻は韓国時間です。', de: 'Zeiten in koreanischer Zeit (UTC+9).' },
  standard: { ko: '공공데이터포털 전국 박물관미술관·전통시장 표준데이터', en: 'Korean national standard data on museums and traditional markets (data.go.kr)', ja: '韓国公共データポータル 博物館・美術館、在来市場標準データ', de: 'Nationale Standarddaten zu Museen und traditionellen Märkten (data.go.kr)' },
  royal: { ko: '국가유산청 궁능유적본부 관람시간', en: 'Royal Palaces and Tombs Center, opening hours', ja: '国家遺産庁 宮陵遺跡本部 観覧時間', de: 'Zentrum für Königspaläste und -gräber, Öffnungszeiten' },
  names: { ko: '', en: 'Names without an official translation were translated by machine; the Korean original is shown below each name.', ja: '公式の訳がない名称は機械翻訳です。韓国語の原題を併記しています。', de: 'Namen ohne offizielle Übersetzung sind maschinell übersetzt; der koreanische Originaltitel steht darunter.' },
  from: { ko: '자료', en: 'Sources', ja: '出典', de: 'Quellen' },
  seoulEvents: { ko: '서울특별시 문화행사 정보(공공누리 제1유형)', en: 'Seoul Metropolitan Government, cultural events (KOGL Type 1)', ja: 'ソウル特別市 文化行事情報（公共ヌリ第1類型）', de: 'Stadt Seoul, Kulturveranstaltungen (KOGL Typ 1)' },
  seoulBookings: { ko: '서울특별시 공공서비스예약', en: 'Seoul Public Service Reservation', ja: 'ソウル特別市 公共サービス予約', de: 'Öffentliche Reservierungen der Stadt Seoul' },
  seoulPlaces: { ko: '서울관광재단 관광 정보', en: 'Seoul Tourism Organization', ja: 'ソウル観光財団', de: 'Seoul Tourism Organization' },
  districtSource: { ko: '{BY} 누리집', en: 'Website of the {NAME} cultural foundation or district office', ja: '{NAME}の文化財団・区役所の公式サイト', de: 'Website der Kulturstiftung oder des Bezirksamts von {NAME}' },
  kind: {
    festival: { ko: '축제', en: 'Festival', ja: '祭り', de: 'Fest' }, exhibition: { ko: '전시', en: 'Exhibition', ja: '展示', de: 'Ausstellung' },
    performance: { ko: '공연', en: 'Performance', ja: '公演', de: 'Aufführung' }, event: { ko: '행사', en: 'Event', ja: 'イベント', de: 'Veranstaltung' },
  },
  group: {
    sight: { ko: '명소', en: 'Sights', ja: '名所', de: 'Sehenswürdigkeiten' }, nature: { ko: '공원과 자연', en: 'Parks and nature', ja: '公園と自然', de: 'Parks und Natur' },
    culture: { ko: '문화와 체험', en: 'Culture and activities', ja: '文化と体験', de: 'Kultur und Erlebnisse' },
    market: { ko: '전통시장', en: 'Traditional markets', ja: '在来市場', de: 'Traditionelle Märkte' },
    luggage: { ko: '짐 맡기는 곳', en: 'Luggage storage', ja: '荷物預かり', de: 'Gepäckaufbewahrung' },
  },
};
export const fill = (text, values) => text.replace(/\{([A-Z]+)\}/gu, (all, key) => values[key] ?? all);

/** 구 화면의 소개 글. 화면의 첫 줄이고 검색 결과의 설명이다. 없는 것은 적지 않고 하나일 때의 꼴을 따로 쓴다. */
export function aboutText(tongue, NAME, { now, soon, places }) {
  const one = (count, single, many) => count === 1 ? single : `${count} ${many}`;
  if (tongue === 'ko') {
    const list = [now && `지금 열리는 축제·전시·공연 ${now}건`, soon && `곧 열리는 행사 ${soon}건`, places && `가 볼 곳 ${places}곳`].filter(Boolean);
    return list.length ? `${NAME}${now || soon ? '에서' : '의'} ${list.join(', ')}. 기간, 장소, 요금, 가는 길.` : `${NAME}의 축제·전시·공연과 가 볼 곳. 기간, 장소, 요금, 가는 길.`;
  }
  if (tongue === 'ja') {
    const list = [now && `開催中の祭り・展示・公演${now}件`, soon && `開催予定のイベント${soon}件`, places && `見どころ${places}か所`].filter(Boolean);
    return list.length ? `ソウル ${NAME}の${list.join('、')}。期間、会場、料金、行き方。` : `ソウル ${NAME}の祭り・展示・公演と見どころ。期間、会場、料金、行き方。`;
  }
  const english = tongue === 'en', list = english
    ? [now && one(now, '1 event on now', 'festivals, exhibitions and shows on now'), soon && (now ? `${soon} coming up` : one(soon, '1 event coming up', 'events coming up')), places && one(places, '1 place to visit', 'places to visit')]
    : [now && one(now, '1 laufende Veranstaltung', 'laufende Feste, Ausstellungen und Aufführungen'), soon && (now ? `${soon} weitere in Kürze` : one(soon, '1 kommende Veranstaltung', 'kommende Veranstaltungen')), places && one(places, '1 Ort zum Besuchen', 'Orte zum Besuchen')];
  const [first = english ? 'Festivals, exhibitions, shows and places to visit' : 'Feste, Ausstellungen, Aufführungen und Sehenswertes', ...rest] = list.filter(Boolean);
  const all = [`${first} in ${NAME}`, ...rest], last = all.length > 1 ? `${english ? ' and ' : ' und '}${all.pop()}` : '';
  return all.join(', ') + last + (english ? ', with dates, venues, prices and directions.' : ', mit Terminen, Preisen und Anfahrt.');
}
