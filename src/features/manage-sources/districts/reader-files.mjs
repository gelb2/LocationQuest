// 정본: [자치구 화면](../../../../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 앱이 읽는 자치구 색인과 원문 주소 목록을 공개 구 화면에서 만든다. 하루 발행과 앱 묶기가 함께 쓴다.
// Cloud Run 이미지는 이 폴더만 담는다.
import { mendMap } from './mend.mjs';
import { amounts, districtIds, say, tongues } from './words.mjs';

const entities = { amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' };
const unescape = value => value.replace(/&(amp|quot|#39|lt|gt);/gu, (_, name) => entities[name]);
const rowsOn = html => html.matchAll(/<li class="(event(?: yearly)?|place)" id="([^"]+)"([^>]*)>([\s\S]*?)<\/li>/gu);

// 원문 주소는 앱에 넣는 공개 구 화면의 정규 항목에서만 읽는다.
function sourcesOn(html, district, lang, records, districtsById) {
  for (const [, , id, , markup] of rowsOn(html)) {
    const key = unescape(id);
    const address = markup.match(/<div class="name"><a href="([^"]+)"/u)?.[1];
    const path = '/' + lang + '/seoul/' + district + '#' + encodeURIComponent(key);
    records[path] = address ? unescape(address) : null;
    if (!districtsById.has(key)) districtsById.set(key, district);
    else if (districtsById.get(key) !== district) districtsById.set(key, undefined);
  }
}

// 공개 지도에서 빠진 항목은 구 화면의 날짜와 네 언어 안내를 쓴다.
function listOnlyOn(html, lang, mapped, events, places) {
  const current = html.replace(/<ul id="off">[\s\S]*?<\/ul>/gu, '');
  for (const [, kind, key, attributes, markup] of rowsOn(current)) {
    const id = unescape(key);
    if (mapped.has(id) || kind === 'event yearly') continue;
    const [, address, name] = markup.match(/<div class="name">(?:<a href="([^"]+)"[^>]*>)?([^<]+)/u) ?? [];
    if (!name) continue;
    const link = address ? unescape(address) : '';
    if (kind === 'place') {
      const place = places.get(id) ?? { id, name: {}, link: {}, hours: {}, closed: {} };
      place.name[lang] = unescape(name);
      place.link[lang] = link;
      for (const [, label, value] of markup.matchAll(/<dt>([^<]+)<\/dt><dd[^>]*>([^<]+)<\/dd>/gu)) {
        if (label === say.hours[lang]) place.hours[lang] = unescape(value);
        if (label === say.closed[lang]) place.closed[lang] = unescape(value);
      }
      places.set(id, place);
      continue;
    }
    const [, start, end] = attributes.match(/ data-start="([\d-]+)" data-end="([\d-]+)"/u) ?? [];
    if (!start || !end) continue;
    const event = events.get(id) ?? { id, title: {}, start, end, place: {}, links: {} };
    event.title[lang] = unescape(name);
    event.links[lang] = link;
    const [, venue] = [...markup.matchAll(/<p class="what">([^<]*)/gu)].map(([, value]) => value);
    if (venue) event.place[lang] = unescape(venue.trim());
    if (lang === 'ko') {
      const hours = markup.match(/<\/time><small>([^<]+)<\/small>/u)?.[1];
      if (hours) event.hours = unescape(hours);
      const admission = markup.match(/<p class="what">[^<]*<b>([^<]+)<\/b>/u)?.[1];
      if (admission) {
        const won = amounts(unescape(admission));
        event.fee = admission === say.free.ko ? [] : won.length ? [Math.min(...won), Math.max(...won)] : null;
      }
    }
    events.set(id, event);
  }
}

/** `map` 은 공개 지도 목록의 글, `pageOf(언어, 구)` 는 공개 구 화면의 글이다. 두 파일의 이름과 글을 준다. */
export function readerFiles(map, pageOf) {
  const { events, places } = JSON.parse(map);
  const records = Object.create(null), districtsById = new Map();
  const mapped = new Set([...events, ...places].map(({ id }) => id));
  const listEvents = new Map(), listPlaces = new Map();
  let origin;
  for (const lang of tongues) for (const district of districtIds) {
    const html = pageOf(lang, district);
    sourcesOn(html, district, lang, records, districtsById);
    listOnlyOn(html, lang, mapped, listEvents, listPlaces);
    origin ??= html.match(/<link rel="canonical" href="(https:\/\/[^/"]+)\//u)?.[1];
  }
  return new Map([
    ['seoul-events/reader-directory.json', mendMap(JSON.stringify({
      origin, districts: Object.fromEntries(districtsById), events: [...listEvents.values()], places: [...listPlaces.values()],
    })).map],
    ['seoul-events/reader-index.json', JSON.stringify({ origin, records })],
  ]);
}
