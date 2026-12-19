// 사진 파일 이름·제목에 다른 건물의 이름이 있으면 같은 건물로 통과시키지 않는다(사진 확인 호출이 크라운관 사진을 평화의전당으로 통과시킨 일의 재발 방지).
import { loadList } from './subject.mjs';

const norm = text => String(text ?? '').normalize('NFC').replace(/File:|\.(jpe?g|png|webp)$/gi, '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
const namesOf = item => [item.name, item.names?.en, ...(item.names?.old ?? [])].filter(Boolean).map(norm).filter(name => name.length >= 3);

/**
 * ref(제목·출처 주소·크레딧)가 다른 명소의 이름을 적고 이 명소의 이름은 적지 않았으면 그 이름을 돌려준다. 아니면 null.
 * 같은 구역의 명소와 주요 건물 이름만 견준다. 이 명소 이름에 다른 이름이 포함된 경우(예: `경희대학교`와 `경희대학교 중앙박물관`)는 더 긴 이름이 이긴다.
 */
export function namesOtherBuilding(ref, entry, list = loadList()) {
  const text = norm(`${ref.title ?? ''} ${decodeURIComponent(String(ref.url ?? '').split('/').pop() ?? '')}`);
  if (!text) return null;
  const mine = namesOf(entry);
  const myLongest = Math.max(0, ...mine.filter(name => text.includes(name)).map(name => name.length));
  let other = null;
  for (const item of list) {
    if (item.id === entry.id || item.zone !== entry.zone) continue;
    for (const name of namesOf(item)) {
      if (mine.includes(name) || !text.includes(name) || name.length <= myLongest) continue;
      if (!other || name.length > other.length) other = { name: item.name, id: item.id, length: name.length };
    }
  }
  return other && { name: other.name, id: other.id };
}

const BUILDING = /[가-힣A-Za-z0-9]{2,}(?:도서관|박물관|미술관|센터|병원|대학교|학교|성당|교회|타워|시장|기념관|전당|강당|회관|캠퍼스|[관당원역])/g;
const GENERIC = new Set(['경희대', '경희대학교', '캠퍼스', '서울', '대학교', '학교', '전경', '정면', '원경', '야경', '입구']);

/** 제목에 건물 이름 꼴의 낱말이 있는데 이 명소의 이름은 하나도 없으면 그 낱말들을 돌려준다(명단에 없는 다른 건물일 수 있다). 아니면 null. */
export function suspectOther(ref, entry) {
  const raw = String(ref.title ?? '').replace(/File:/i, '').replace(/\.(jpe?g|png|webp)$/i, '');
  const text = norm(raw), mine = namesOf(entry);
  if (mine.some(name => text.includes(name) || name.includes(text))) return null;
  const tokens = [...new Set((raw.match(BUILDING) ?? []).map(token => token.replace(/\s+/g, '')))].filter(token => !GENERIC.has(token) && !mine.some(name => name.includes(norm(token)) || norm(token).includes(name)));
  return tokens.length ? tokens : null;
}
