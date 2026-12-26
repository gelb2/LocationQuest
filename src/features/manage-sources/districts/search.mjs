// 정본: [자치구 화면](../../../../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 만든 화면 104장과 사이트맵에 검색엔진이 읽을 것이 맞게 들었는지 본다. 하루 작업이 올리기 전에 부르고, 만든 폴더도 볼 수 있다.
// `node search.mjs <만든 폴더>` 폴더에는 en/seoul.html 과 seoul-events/sitemap.xml 이 있다.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { districtIds, tongues } from './words.mjs';

const signs = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const plain = text => text.replace(/&(?:amp|lt|gt|quot|#39);/gu, sign => signs[sign]);
const all = (text, pattern) => [...text.matchAll(pattern)].map(([, ...found]) => found.map(part => part && plain(part)));
/** 검색 결과에서 잘리지 않는 길이. 한글과 한자는 두 칸으로 센다. */
const width = text => [...text].reduce((sum, sign) => sum + (/[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯]/u.test(sign) ? 2 : 1), 0);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const isDay = text => /^\d{4}-\d\d-\d\d$/u.test(text ?? '') && !Number.isNaN(Date.parse(text));
const isLink = text => { try { return /^https?:$/u.test(new URL(text).protocol); } catch { return false; } };

function placeFaults(item, name) {
  const { address } = item;
  return [!item.name?.trim() && `${name} 이름 없음`, address?.['@type'] !== 'PostalAddress' || address.addressCountry !== 'KR' || !address.addressRegion || !address.addressLocality ? `${name} 주소 없음` : ''].filter(Boolean);
}

function eventFaults(item, row) {
  const name = 'Event ' + item['@id'], { geo, offers } = item.location ? { geo: item.location.geo, offers: item.offers } : {};
  return [!item.name?.trim() && `${name} 이름 없음`, !isDay(item.startDate) || !isDay(item.endDate) || item.startDate > item.endDate ? `${name} 날짜 ${item.startDate}~${item.endDate}` : '',
    row && (row.start !== item.startDate || row.end !== item.endDate) && `${name} 화면의 날짜와 다름`, !row && `${name} 화면에 없는 행사`, !isLink(item.url) && `${name} 주소 ${item.url}`,
    geo && !(geo.latitude > 37.4 && geo.latitude < 37.72 && geo.longitude > 126.7 && geo.longitude < 127.2) && `${name} 서울 밖 좌표`,
    offers && (offers.priceCurrency !== 'KRW' || !(offers.price >= 0 || offers.lowPrice < offers.highPrice)) && `${name} 요금`,
    ...placeFaults(item.location ?? {}, name + ' 장소')].filter(Boolean);
}

function dataFaults(text, { address, tongue, title, about, district }) {
  let found;
  try { found = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/su.exec(text)?.[1]); } catch { return ['구조화 데이터를 읽지 못함']; }
  const list = found['@graph'] ?? [found], of = type => list.filter(item => item['@type'] === type), [page] = of('CollectionPage'), faults = [];
  if (found['@context'] !== 'https://schema.org' || !page || !same([page.name, page.description, page.inLanguage, page.url], [title, about, tongue, address]) || !isDay(page.dateModified)) faults.push('CollectionPage가 화면과 다름');
  const ids = list.flatMap(item => item['@id'] ?? []);
  if (new Set(ids).size !== ids.length) faults.push('같은 @id가 두 번 있음');
  if (!district) return same(page?.hasPart?.map(part => part.url).sort(), districtIds.map(id => address + '/' + id).sort()) ? faults : [...faults, '25개 구의 주소가 hasPart와 다름'];
  // 여는 자리를 모르는 행사는 Event로 내지 않는다. 구글이 자리 없는 행사를 받지 않는다.
  const rows = all(text, /<li class="event" id="([^"]*)" data-start="([^"]*)" data-end="([^"]*)">(.*?)<\/li>/gsu).map(([id, start, end, body]) => ({ id, start, end, venue: body.split('<p class="what">').length > 2 }));
  const spots = all(text, /<li class="place" id="([^"]*)">/gu).map(([id]) => id), events = of('Event'), places = [...of('TouristAttraction'), ...of('Place')], idOf = item => item['@id'].replace(/^.*#(?:event|place)-/u, '');
  if (!same(events.map(idOf).sort(), rows.filter(row => row.venue).map(row => row.id).sort())) faults.push(`Event ${events.length}건이 화면의 자리 있는 행사 ${rows.filter(row => row.venue).length}건과 다름`);
  if (!same(places.map(idOf).sort(), [...spots].sort())) faults.push(`Place ${places.length}곳이 화면의 가 볼 곳 ${spots.length}곳과 다름`);
  for (const item of events) faults.push(...eventFaults(item, rows.find(row => row.id === idOf(item))));
  for (const item of places) faults.push(...placeFaults(item, 'Place ' + item['@id']), ...((item.url === undefined || isLink(item.url)) && item.address?.streetAddress ? [] : [`Place ${item['@id']} 누리집 주소가 틀리거나 도로 주소 없음`]));
  return faults;
}

const alternates = (origin, rest) => [...tongues.map(each => [each, `${origin}/${each}${rest}`]), ['x-default', `${origin}/en${rest}`]].sort();

function pageFaults(text, { origin, tongue, district }, known) {
  const rest = '/seoul' + (district ? '/' + district : ''), address = `${origin}/${tongue}${rest}`, head = text.slice(0, text.indexOf('</head>'));
  const titles = all(head, /<title>([^<]*)<\/title>/gu).flat(), abouts = all(head, /<meta name="description" content="([^"]*)">/gu).flat(), [title] = titles, [about] = abouts;
  const property = name => all(head, new RegExp(`<meta property="${name}" content="([^"]*)">`, 'gu')).flat(), faults = [];
  if (titles.length !== 1 || width(title) < 15 || width(title) > 65) faults.push(`title ${titles.length}개, 너비 ${width(title ?? '')}: ${title}`);
  if (abouts.length !== 1 || width(about) < 50 || width(about) > 165) faults.push(`description ${abouts.length}개, 너비 ${width(about ?? '')}: ${about}`);
  if (/(?:^|\D)0(?:건|곳|件|か所| )|undefined|NaN|\{[A-Z]+\}|(?:^|\D)1 (?:festivals|events|places|laufende Feste|kommende Veranstaltungen|Orte)\b/u.test(title + ' ' + about)) faults.push('title이나 description에 0건, 빈칸, 틀린 단·복수: ' + about);
  if (!text.startsWith(`<!doctype html><html lang="${tongue}">`)) faults.push('html lang');
  if (!same(all(head, /<link rel="canonical" href="([^"]*)">/gu).flat(), [address])) faults.push('canonical');
  if (!same(all(head, /<link rel="alternate" hreflang="([^"]*)" href="([^"]*)">/gu).sort(), alternates(origin, rest))) faults.push('hreflang');
  if (!same(['og:url', 'og:title', 'og:description'].map(property).flat(), [address, title, about]) || property('og:locale')[0]?.slice(0, 2) !== tongue || !property('og:image')[0]?.startsWith(origin + '/')) faults.push('공유 미리보기(og)');
  if (/<meta name="robots"/u.test(head)) faults.push('robots가 색인을 막을 수 있음');
  if (all(text, /<h1>([^<]*)<\/h1>/gu).flat().filter(Boolean).length !== 1) faults.push('h1');
  const lost = new Set(all(text, /href="(\/(?:ko|en|ja|de)\/[^"#?]*)/gu).flat().filter(path => !known.has(path + '.html')));
  if (lost.size) faults.push('없는 화면으로 가는 링크 ' + [...lost].join(', '));
  return { title, about, faults: [...faults, ...dataFaults(text, { address, tongue, title, about, district })] };
}

function mapFaults(text, origin) {
  const wanted = [undefined, ...districtIds].flatMap(id => tongues.map(tongue => [`${origin}/${tongue}/seoul${id ? '/' + id : ''}`, '/seoul' + (id ? '/' + id : '')])), rows = all(text ?? '', /<url><loc>([^<]*)<\/loc><lastmod>([^<]*)<\/lastmod>(.*?)<\/url>/gsu);
  const faults = same(rows.map(([address]) => address).sort(), wanted.map(([address]) => address).sort()) ? [] : [`사이트맵 주소 ${rows.length}개가 화면 ${wanted.length}장과 다름`], rests = new Map(wanted);
  for (const [address, day, links] of rows) if (!isDay(day) || !same(all(links, /<xhtml:link rel="alternate" hreflang="([^"]*)" href="([^"]*)"\/>/gu).sort(), alternates(origin, rests.get(address)))) faults.push('사이트맵의 언어 짝이나 날짜 ' + address);
  return faults;
}

/** `files`는 주소와 글. 틀린 곳을 한 줄씩 준다. 비어 있으면 모두 맞다. */
export function searchFaults(files, origin) {
  const faults = mapFaults(files.get('/seoul-events/sitemap.xml'), origin), seen = new Map();
  for (const tongue of tongues) for (const district of [undefined, ...districtIds]) {
    const path = `/${tongue}/seoul${district ? '/' + district : ''}.html`, text = files.get(path);
    if (!text) { faults.push(path + ' 없음'); continue; }
    const page = pageFaults(text, { origin, tongue, district }, files);
    faults.push(...page.faults.map(line => `${path} ${line}`));
    for (const said of [page.title, page.about]) { if (seen.has(said)) faults.push(`${path} ${seen.get(said)}와 같은 글: ${said}`); seen.set(said, path); }
  }
  return faults;
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  const folder = process.argv[2], files = new Map();
  if (!folder) throw new Error('만든 폴더를 적으세요');
  for (const entry of await readdir(folder, { recursive: true })) if (/\.(?:html|xml)$/u.test(entry)) files.set('/' + entry, await readFile(join(folder, entry), 'utf8'));
  const origin = /<loc>(https?:\/\/[^/<]+)/u.exec(files.get('/seoul-events/sitemap.xml') ?? '')?.[1], faults = searchFaults(files, origin);
  console.log(faults.length ? faults.join('\n') : `화면 ${files.size - 1}장과 사이트맵의 검색 정보가 맞다 (${origin})`);
  if (faults.length) process.exitCode = 1;
}
