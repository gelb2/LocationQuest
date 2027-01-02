// 정본: [자치구 화면](../../../../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 자치구 25곳과 첫 화면을 네 언어 HTML로 만든다. 스크립트가 없어도 모든 글과 링크가 보인다.
import { createHash } from 'node:crypto';
import { foreign, handWords } from './mend.mjs';
import { nearTo } from './nearby.mjs';
import { publicPlaceLinks } from './place-links.mjs';
import { readerFiles } from './reader-files.mjs';
import { keyOf } from './tongues.mjs';
import { aboutText, admissionText, amounts, districtIds, districtName, feeText, fill, hoursText, periodText, say, tongueNames, tongues, whenText } from './words.mjs';

export const eventTongues = ['en', 'ja', 'de'], placeTongues = ['de'];
const escape = text => String(text).replace(/[&<>"']/gu, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[sign]);
const data = value => JSON.stringify(value).replace(/</gu, '\\u003c');
const locales = { ko: 'ko_KR', en: 'en_US', ja: 'ja_JP', de: 'de_DE' };
const regions = { jongno: 'jongno-gu', dongdaemun: 'dongdaemun-gu', gangnam: 'gangnam-gu' };

const style = `
:root{color-scheme:dark;--ground:#0e1416;--ink:#eef2ee;--soft:#9aaba6;--line:#26343a;--mark:#fac84d}
*{box-sizing:border-box}
body{margin:0;background:var(--ground);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR","Noto Sans JP","Hiragino Sans",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
:lang(ja){word-break:normal}:lang(ja) body,[lang=ja]{font-family:"Hiragino Sans","Noto Sans JP",system-ui,sans-serif}[lang=ko]{font-family:"Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif}
a{color:inherit;text-underline-offset:.22em;text-decoration-color:var(--soft)}a:hover{color:var(--mark)}
:focus-visible{outline:2px solid var(--mark);outline-offset:3px}
.wrap{max-width:68rem;margin:0 auto;padding:0 1.25rem}
.top{display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;align-items:center;justify-content:space-between;padding-block:1rem;border-bottom:1px solid var(--line)}
.top>a{font-weight:700;text-decoration:none}
.tongues{display:flex;flex-wrap:wrap;gap:0 1.1rem;font-size:.9rem;color:var(--soft)}.tongues a{padding-block:.5rem;text-decoration:none}.tongues [aria-current]{color:var(--ink);border-bottom:2px solid var(--mark)}
h1{font-size:clamp(2.1rem,7vw,4.2rem);line-height:1.02;letter-spacing:-.03em;font-weight:750;margin:3.2rem 0 1rem;text-wrap:balance}
.lead{max-width:44rem;color:var(--soft);margin:0 0 1.6rem;font-size:1.05rem;text-wrap:pretty}
.jump{display:flex;flex-wrap:wrap;gap:.3rem 1.4rem;margin:1.4rem 0 0}.jump b{color:var(--mark);font-variant-numeric:tabular-nums}
.go{display:inline-block;background:var(--mark);color:var(--ground);font-weight:700;padding:.78rem 1.2rem;border-radius:2px;text-decoration:none}.go:hover{color:var(--ground);background:#ffdb7d}
h2{font-size:1.5rem;letter-spacing:-.015em;margin:3.4rem 0 .4rem;display:flex;gap:.6rem;align-items:baseline}h2 span{color:var(--mark);font-variant-numeric:tabular-nums}
h3{font-size:1rem;color:var(--soft);font-weight:600;margin:2rem 0 0}
ul{list-style:none;margin:0;padding:0}
.event{display:grid;grid-template-columns:16rem 1fr;gap:.2rem 1.6rem;padding:1.1rem 0;border-top:1px solid var(--line)}
.when{font-variant-numeric:tabular-nums}.when small{display:block;color:var(--soft);font-size:.86rem}
.name{font-weight:650;font-size:1.08rem;line-height:1.4}.name a{text-decoration-thickness:1px}
.first{display:block;color:var(--soft);font-size:.86rem;font-weight:400}
.what{margin:.3rem 0 0;color:var(--soft);font-size:.94rem}.what b{color:var(--ink);font-weight:600}
.place{padding:1rem 0;border-top:1px solid var(--line)}.place dl{display:grid;grid-template-columns:7.5rem 1fr;gap:.15rem 1rem;margin:.4rem 0 0;font-size:.94rem;color:var(--soft)}.place dt{color:var(--soft)}.place dd{margin:0;color:var(--ink)}
.gu{display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));column-gap:2rem;margin-top:1rem}
.gu a{display:grid;grid-template-columns:1fr auto;gap:0 1rem;padding:.9rem 0;border-top:1px solid var(--line);text-decoration:none}.gu strong{font-size:1.15rem}.gu span{text-align:right;color:var(--soft);font-size:.9rem;font-variant-numeric:tabular-nums}.gu em{font-style:normal;color:var(--mark)}
.note{color:var(--mark)}.when .moved{color:var(--mark)}#off .name a,#off time{text-decoration:line-through;text-decoration-color:var(--soft)}
footer{margin-top:4rem;padding-block:1.6rem 3rem;border-top:1px solid var(--line);color:var(--soft);font-size:.88rem}footer p{margin:.25rem 0}
@media (max-width:40rem){.event{grid-template-columns:1fr}.place dl{grid-template-columns:1fr}.place dt{margin-top:.35rem;font-size:.84rem}h1{margin-top:2.2rem}}
@media print{:root{--ground:#fff;--ink:#000;--soft:#444;--line:#bbb;--mark:#000}.go,.tongues{display:none}}`;

// 끝난 행사를 숨기고 시작한 행사를 위로 옮긴다. 날짜는 한국 날짜다. 고른 언어는 지도와 함께 쓴다.
const legacyScript = `(()=>{const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short'}).format(new Date()),now=document.getElementById('now'),soon=document.getElementById('soon'),off=document.getElementById('off'),near=document.getElementById('near');
for(const row of document.querySelectorAll('[data-end]')){if(row.dataset.end<day)row.remove();else if(now&&row.parentNode===soon&&row.dataset.start<=day)now.append(row)}
for(const list of [now,soon,off,near])if(list){const {length}=list.children,head=list.previousElementSibling;head.querySelector('span').textContent=length;head.hidden=!length}
const seen=document.querySelector('[data-received]');if(seen&&(Date.parse(day)-Date.parse(seen.dataset.received))/864e5>3)seen.nextElementSibling.hidden=false;
for(const link of document.querySelectorAll('[data-tongue]'))link.addEventListener('click',()=>{try{localStorage.setItem('lq-language',link.dataset.tongue)}catch{}})})()`;
const script = legacyScript.replace(/^const seen=.*\n/mu, '');
const hash = text => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
const legacyPolicy = `default-src 'none'; style-src ${hash(style)}; script-src ${hash(legacyScript)}; img-src 'self'; base-uri 'none'; form-action 'none'`;

const policy = legacyPolicy.replace('style-src ', "style-src 'self' ").replace(hash(legacyScript), hash(script)).replace('script-src ', "script-src 'self' ");

// 앱에서는 같은 두 파일을 따로 읽고, 웹에서는 아래 HTML에 넣는다.
export const districtPageAssets = Object.freeze({ style, script, policy, legacyScript, legacyPolicy });

const pathOf = (tongue, district) => `/${tongue}/seoul${district ? '/' + district : ''}`;

function shell({ origin, tongue, district, title, about, received, body, structured }) {
  const links = tongues.map(each => `<link rel="alternate" hreflang="${each}" href="${origin}${pathOf(each, district)}">`).join('');
  return `<!doctype html><html lang="${tongue}"><head><meta charset="utf-8"><meta data-received="${received}"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><meta name="description" content="${escape(about)}"><link rel="canonical" href="${origin}${pathOf(tongue, district)}">${links}<link rel="alternate" hreflang="x-default" href="${origin}${pathOf('en', district)}"><meta property="og:type" content="website"><meta property="og:site_name" content="LocationQuest"><meta property="og:locale" content="${locales[tongue]}"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(about)}"><meta property="og:url" content="${origin}${pathOf(tongue, district)}"><meta property="og:image" content="${origin}/share.jpg"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#0e1416"><link rel="icon" href="/favicon.ico"><style>${style}</style><script type="application/ld+json">${data(structured)}</script></head><body><div class="wrap"><header class="top"><a href="/">LocationQuest</a><nav class="tongues" aria-label="Language">${tongues.map(each => `<a href="${pathOf(each, district)}" hreflang="${each}" lang="${each}" data-tongue="${each}"${each === tongue ? ' aria-current="page"' : ''}>${tongueNames[each]}</a>`).join('')}</nav></header>${body}</div><script>${script}</script><script type="module" src="/source-reader/district.mjs"></script></body></html>`;
}

/** 고른 언어의 글과 한국어 원문. 옮긴 글이 없으면 원문만 보인다. */
const worded = (text, tongue, memory) => tongue === 'ko' || !text ? text : handWords[text]?.[tongue] ?? memory[keyOf(text, eventTongues)]?.[tongue] ?? text;
/** 행사 이름. 주최 쪽이 정한 외국어 이름이 있으면 그것을 쓰고, 독일어는 공식 영어 이름에서 옮긴다. */
const titleIn = (event, tongue, memory) => event.names?.[tongue] ?? (event.names?.en && tongue === 'de' ? memory[keyOf(event.names.en, placeTongues)]?.de ?? event.names.en : worded(event.title, tongue, memory));
const linkIn = (event, tongue) => event.links?.[tongue] ?? (tongue === 'ko' ? undefined : event.links?.en) ?? event.address;
export { foreign };

/** 관광 자료의 칸. 원천에 없는 언어는 손으로 옮긴 글을 먼저 쓴다. 독일어는 영어에서 옮기고, 영어 안내가 없으면 한국어에서 옮긴 것을 쓴다. */
export function fieldOf(field, tongue, memory) {
  if (tongue === 'ko') return field.ko;
  const said = foreign(field[tongue]);
  if (said) return said;
  const listed = handWords[field.ko]?.[tongue];
  if (listed) return listed;
  const english = foreign(field.en);
  const fromEnglish = tongue === 'de' && english ? memory[keyOf(english, placeTongues)]?.de ?? (/[A-Za-z]{3}/u.test(english) ? undefined : english) : undefined;
  return fromEnglish ?? (field.ko ? memory[keyOf(field.ko, eventTongues)]?.[tongue] : undefined);
}

/** 장소의 이름. 원천에 외국어 이름이 없으면 옮긴 것을, 아직 옮기지 못했으면 한국어를 쓴다. */
const nameIn = (place, tongue, memory) => tongue === 'ko' ? place.name.ko : foreign(place.name[tongue]) ?? handWords[place.name.ko]?.[tongue] ?? foreign(place.name.en) ?? worded(place.name.ko, tongue, memory);
const siteOf = (place, tongue) => place.address[tongue] ?? place.address.en;

const mapLink = (district, event) => {
  const query = new URLSearchParams({ city: 'seoul', view: '3d', region: regions[district] ?? district });
  if (event) { query.set('at', event.at.join()); if (event.id) query.set('event', event.id); }
  return '/?' + query;
};

function eventRow(event, tongue, memory, day, from, near) {
  const title = titleIn(event, tongue, memory), place = worded(event.place, tongue, memory), fee = feeText(event, tongue), hours = hoursText(event.hours);
  const more = [say.kind[event.kind][tongue], fee && `<b>${escape(fee)}</b>`, from && `<a href="${pathOf(tongue, event.district)}">${districtName(event.district, tongue)}</a>`, event.at && !event.off && `<a href="${escape(mapLink(event.district, event))}">${say.map[tongue]}</a>`].filter(Boolean).join(' · ');
  return `<li class="event${near ? ' near' : ''}" id="${near ? 'near-' : ''}${escape(event.id)}" data-start="${event.start}" data-end="${event.end}"><div class="when"><time datetime="${event.start}">${whenText(event.start, event.end, day, tongue)}</time>${event.off ? `<small class="moved">${say[event.off][tongue]}</small>` : event.before ? `<small class="moved">${fill(say.moved[tongue], { WHEN: periodText(event.before.start, event.before.end, tongue) })}</small>` : ''}${hours && !event.off ? `<small>${escape(hours)}</small>` : ''}</div><div><div class="name"><a href="${escape(linkIn(event, tongue))}" rel="nofollow noopener">${escape(title)}</a>${title === event.title ? '' : `<span class="first" lang="ko">${escape(event.title)}</span>`}</div><p class="what">${more}</p>${place ? `<p class="what">${escape(place)}${place === event.place ? '' : ` <span lang="ko">${escape(event.place)}</span>`}</p>` : ''}</div></li>`;
}

/** 지난번 날짜만 아는 축제. 다음 날짜를 짐작하지 않는다. */
function yearlyRow(event, tongue, memory) {
  const title = worded(event.title, tongue, memory), place = worded(event.place, tongue, memory);
  return `<li class="event yearly" id="${escape(event.id)}"><div class="when">${fill(say.lastTime[tongue], { WHEN: periodText(event.start, event.end, tongue) })}</div><div><div class="name"><a href="${escape(event.address)}" rel="nofollow noopener">${escape(title)}</a>${title === event.title ? '' : `<span class="first" lang="ko">${escape(event.title)}</span>`}</div>${place ? `<p class="what">${escape(place)}${place === event.place ? '' : ` <span lang="ko">${escape(event.place)}</span>`}</p>` : ''}</div></li>`;
}

function placeRow(place, tongue, memory) {
  const name = nameIn(place, tongue, memory), link = siteOf(place, tongue);
  const row = (word, said, lang) => said && said.length < 400 ? `<dt>${say[word][tongue]}</dt><dd${lang ? ` lang="${lang}"` : ''}>${escape(said)}</dd>` : '';
  // 번역이 없는 길 주소는 택시 기사에게 보일 수 있게 한국어로 둔다.
  const street = tongue === 'de' ? place.street.en : place.street[tongue];
  const rows = row('hours', fieldOf(place.hours, tongue, memory)) + row('closed', fieldOf(place.closed, tongue, memory)) + row('admission', admissionText(place.fee, tongue)) + row('way', fieldOf(place.way, tongue, memory)) + (street ? row('street', street) : row('street', place.street.en ?? place.street.ko, place.street.en ? 'en' : 'ko'));
  return `<li class="place" id="${escape(place.id)}"><div class="name">${link ? `<a href="${escape(link)}" rel="noopener">${escape(name)}</a>` : escape(name)}${name === place.name.ko ? '' : `<span class="first" lang="ko">${escape(place.name.ko)}</span>`}</div>${rows && `<dl>${rows}</dl>`}${place.at ? `<p class="what"><a href="${escape(mapLink(place.district, { at: place.at }))}">${say.map[tongue]}</a></p>` : ''}</li>`;
}

const postal = (district, tongue) => ({ '@type': 'PostalAddress', addressCountry: 'KR', addressRegion: say.city[tongue], addressLocality: districtName(district, tongue) });

/** 요금을 읽은 행사만 값을 적는다. 읽지 못한 요금은 화면에만 있다. */
function offerOf(event) {
  if (event.free === true) return { offers: { '@type': 'Offer', price: 0, priceCurrency: 'KRW', url: event.address } };
  const found = event.free === false ? amounts(event.fee) : [], [low, high] = [Math.min(...found), Math.max(...found)];
  if (!found.length) return {};
  return { offers: low === high ? { '@type': 'Offer', price: low, priceCurrency: 'KRW', url: event.address } : { '@type': 'AggregateOffer', lowPrice: low, highPrice: high, priceCurrency: 'KRW', url: event.address } };
}

function eventData(event, tongue, memory, origin) {
  const place = worded(event.place, tongue, memory);
  return { '@type': 'Event', '@id': `${origin}/#event-${event.id}`, name: titleIn(event, tongue, memory), startDate: event.start, endDate: event.end, ...(event.off ? { eventStatus: `https://schema.org/Event${event.off === 'cancelled' ? 'Cancelled' : 'Postponed'}` } : event.before && { eventStatus: 'https://schema.org/EventRescheduled', previousStartDate: event.before.start }), ...(!/온라인|zoom/iu.test(event.place) && { eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode' }), url: linkIn(event, tongue), ...offerOf(event),
    location: { '@type': 'Place', name: place, address: postal(event.district, tongue), ...(event.at && { geo: { '@type': 'GeoCoordinates', latitude: event.at[0], longitude: event.at[1] } }) },
    ...(event.free !== undefined && { isAccessibleForFree: event.free }) };
}

function placeData(place, tongue, memory, origin) {
  const street = place.street[tongue] ?? place.street.en ?? place.street.ko, name = nameIn(place, tongue, memory), link = siteOf(place, tongue);
  return { '@type': place.kind === 'luggage' ? 'Place' : 'TouristAttraction', '@id': `${origin}/#place-${place.id}`, name, ...(name !== place.name.ko && { alternateName: place.name.ko }), ...(link && { url: link }), ...(place.at && { geo: { '@type': 'GeoCoordinates', latitude: place.at[0], longitude: place.at[1] } }), ...(place.fee !== undefined && { isAccessibleForFree: place.fee === 0 }),
    address: { ...postal(place.district, tongue), ...(street && { streetAddress: street }) } };
}

const order = { festival: 0, exhibition: 1, performance: 2, event: 3 };
/** 화면 104장과 사이트맵, 지도가 읽는 행사 목록, 앱의 자치구 색인과 원문 주소 목록을 만든다. 열쇠는 저장소에 둘 이름이다. */
export function build({ events, off = [], yearly = [], centres = {}, places: storedPlaces, memory, day, received, origin }) {
  const places = storedPlaces.map(publicPlaceLinks);
  const files = new Map(), live = events.filter(event => event.end >= day);
  const by = (list, id) => list.filter(({ district }) => district === id);
  for (const tongue of tongues) {
    for (const id of districtIds) {
      const gone = by(off, id).filter(event => event.end >= day), mine = by(live, id).sort((a, b) => order[a.kind] - order[b.kind] || a.end.localeCompare(b.end)), now = mine.filter(event => event.start <= day), soon = mine.filter(event => event.start > day).sort((a, b) => a.start.localeCompare(b.start));
      const near = nearTo(id, live, centres), again = by(yearly, id), spots = by(places, id), NAME = districtName(id, tongue);
      const title = fill(say.title[tongue], { NAME }), about = aboutText(tongue, NAME, { now: now.length, soon: soon.length, places: spots.length });
      const list = (name, rows) => `<h2 id="${name}-events"${rows.length ? '' : ' hidden'}>${say[name][tongue]} <span>${rows.length}</span></h2><ul id="${name}">${rows.map(event => eventRow(event, tongue, memory, day)).join('')}</ul>`;
      const groups = ['sight', 'nature', 'culture', 'market', 'luggage'].map(kind => [kind, spots.filter(place => place.kind === kind).sort((a, b) => nameIn(a, tongue, memory).localeCompare(nameIn(b, tongue, memory), tongue))]).filter(([, rows]) => rows.length);
      const body = `<main><h1>${NAME}</h1><p class="lead">${escape(about)}</p><p><a class="go" href="${escape(mapLink(id))}">${fill(say.mapDistrict[tongue], { NAME })}</a></p><p class="jump">${[['now', now.length], ['soon', soon.length], ['places', spots.length]].filter(([, count]) => count).map(([name, count]) => `<a href="#${name === 'places' ? name : name + '-events'}">${say[name][tongue]}</a>`).join('')}</p>${mine.length ? list('now', now) + list('soon', soon) : `<h2>${say.events[tongue]}</h2><p class="lead">${say.none[tongue]}</p>`}${gone.length ? list('off', gone) : ''}${near.length ? `<h2 id="near-events">${say.near[tongue]} <span>${near.length}</span></h2><ul id="near">${near.map(event => eventRow(event, tongue, memory, day, true, true)).join('')}</ul>` : ''}${again.length ? `<h2 id="yearly-events">${say.yearly[tongue]} <span>${again.length}</span></h2><p class="lead">${say.nextTime[tongue]}</p><ul id="yearly">${again.map(event => yearlyRow(event, tongue, memory)).join('')}</ul>` : ''}${spots.length ? `<h2 id="places">${say.places[tongue]} <span>${spots.length}</span></h2>${groups.map(([kind, rows]) => `<h3>${say.group[kind][tongue]}</h3><ul>${rows.map(place => placeRow(place, tongue, memory)).join('')}</ul>`).join('')}` : ''}<h2><a href="${pathOf(tongue)}">${say.all[tongue]}</a></h2></main>`;
      const structured = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: title, description: about, inLanguage: tongue, url: origin + pathOf(tongue, id), dateModified: received }, ...[...mine, ...gone].filter(event => event.place).map(event => eventData(event, tongue, memory, origin)), ...spots.map(place => placeData(place, tongue, memory, origin))] };
      files.set(pathOf(tongue, id) + '.html', shell({ origin, tongue, district: id, title, about, received, body, structured }));
    }
    const counts = { EVENTS: live.length, PLACES: places.length }, about = fill(say.indexAbout[tongue], counts);
    const rows = districtIds.map(id => ({ id, name: districtName(id, tongue), now: by(live, id).filter(event => event.start <= day).length, places: by(places, id).length })).sort((a, b) => a.name.localeCompare(b.name, tongue));
    const festivals = live.filter(event => event.kind === 'festival').sort((a, b) => a.start.localeCompare(b.start)), now = festivals.filter(event => event.start <= day), soon = festivals.filter(event => event.start > day);
    const list = (name, some) => some.length ? `<h3>${say[name][tongue]} <span>${some.length}</span></h3><ul id="${name}">${some.map(event => eventRow(event, tongue, memory, day, true)).join('')}</ul>` : '';
    const body = `<main><h1>${say.indexHead[tongue]}</h1><p class="lead">${escape(about)}</p><p><a class="go" href="/?city=seoul&amp;view=3d">${fill(say.mapDistrict[tongue], { NAME: say.city[tongue] })}</a></p><h2>${say.districts[tongue]}</h2><ul class="gu">${rows.map(row => `<li><a href="${pathOf(tongue, row.id)}"><strong>${row.name}</strong><span>${say.now[tongue]} <em>${row.now}</em></span><span></span><span>${say.places[tongue]} ${row.places}</span></a></li>`).join('')}</ul>${festivals.length ? `<h2>${say.festivals[tongue]}</h2>${list('now', now)}${list('soon', soon)}` : ''}</main>`;
    files.set(pathOf(tongue) + '.html', shell({ origin, tongue, title: say.indexTitle[tongue], about, received, body, structured: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: say.indexTitle[tongue], description: about, inLanguage: tongue, url: origin + pathOf(tongue), dateModified: received, hasPart: rows.map(row => ({ '@type': 'WebPage', name: row.name, url: origin + pathOf(tongue, row.id) })) } }));
  }
  // 지도는 좌표가 있는 행사만 찍는다. 네 언어를 한 파일에 담아 언어를 바꿀 때 다시 받지 않는다.
  const four = said => Object.fromEntries(tongues.map(tongue => [tongue, said(tongue)]));
  // 안내 글은 그 언어가 없으면 영어를, 영어도 없으면 한국어를 넣는다. 화면에 싣지 않는 긴 글은 지도에도 넣지 않는다.
  const guide = field => {
    const said = four(tongue => [fieldOf(field, tongue, memory), foreign(field.en), field.ko].find(text => text && text.length < 400));
    return Object.values(said).every(Boolean) ? said : undefined;
  };
  const placeLinks = place => {
    const links = four(tongue => siteOf(place, tongue) ?? '');
    // 한 언어에서만 원문을 열 수 있는 장소도 그 주소를 받는다.
    return Object.values(links).some(Boolean) ? links : undefined;
  };
  files.set('/seoul-events/map.json', JSON.stringify({ received, places: places.filter(place => place.at).map(place => ({ id: place.id, district: place.district, kind: place.kind, name: four(tongue => nameIn(place, tongue, memory)), at: place.at, hours: guide(place.hours), closed: guide(place.closed), link: placeLinks(place) })),
    events: live.filter(event => event.at).map(event => ({ id: event.id, district: event.district, kind: event.kind, title: four(tongue => titleIn(event, tongue, memory)), place: event.place && four(tongue => worded(event.place, tongue, memory)), start: event.start, end: event.end, hours: hoursText(event.hours) || undefined, fee: event.free === undefined ? undefined : event.free ? [] : amounts(event.fee).length ? [Math.min(...amounts(event.fee)), Math.max(...amounts(event.fee))] : null, at: event.at,
      link: event.address, links: event.links && four(tongue => linkIn(event, tongue)) })) }));
  for (const [name, text] of readerFiles(files.get('/seoul-events/map.json'), (tongue, id) => files.get(pathOf(tongue, id) + '.html'))) files.set('/' + name, text);
  const address = [undefined, ...districtIds].flatMap(id => tongues.map(tongue => `<url><loc>${origin}${pathOf(tongue, id)}</loc><lastmod>${received}</lastmod>${[...tongues.map(each => [each, each]), ['x-default', 'en']].map(([name, each]) => `<xhtml:link rel="alternate" hreflang="${name}" href="${origin}${pathOf(each, id)}"/>`).join('')}</url>`));
  files.set('/seoul-events/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${address.join('')}</urlset>\n`);
  return files;
}
