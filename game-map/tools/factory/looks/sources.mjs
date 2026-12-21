// 사진 출처마다 하나씩: 응답을 읽는 순수 함수(parse*)와 부르는 함수(search*). 후보 하나의 모양:
//   { source, url(받을 주소), page(사람이 보는 쪽), title, author, license, taken, lat, lon, heading, dist, w, h, score }
// 로그인, 캡차, 접근 차단, robots.txt가 막은 곳은 넘어간다. 카카오·네이버·구글 거리뷰, 브이월드 3D, 에스맵 3D는 쓰지 않는다.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allowed, angleGap, bearing, core, http, meters, readJson } from './lib.mjs';

const strip = html => (html ?? '').replace(/<[^>]*>/gu, '').replace(/&amp;/gu, '&').replace(/&quot;/gu, '"').replace(/&#0?39;/gu, "'").replace(/\s+/gu, ' ').trim();
const API = 'https://commons.wikimedia.org/w/api.php', KOW = 'https://ko.wikipedia.org/w/api.php';
const isPhoto = title => /\.(jpe?g|png)$/iu.test(title) && !/(logo|map|locator|flag|icon|symbol|emblem|svg|diagram|plan|sign\b)/iu.test(title);

// ── 위키데이터 ──
export const sparql = box => `SELECT ?i ?l ?img ?c ?site WHERE { SERVICE wikibase:box { ?i wdt:P625 ?c . bd:serviceParam wikibase:cornerSouthWest "Point(${box.west} ${box.south})"^^geo:wktLiteral . bd:serviceParam wikibase:cornerNorthEast "Point(${box.east} ${box.north})"^^geo:wktLiteral . } OPTIONAL{?i wdt:P18 ?img} OPTIONAL{?i wdt:P856 ?site} OPTIONAL{?i rdfs:label ?l FILTER(lang(?l)="ko")} FILTER(BOUND(?img) || BOUND(?site)) }`;
export function parseSparql(json) {
  const out = new Map();
  for (const row of json?.results?.bindings ?? []) {
    const id = row.i?.value?.split('/').pop(), m = /Point\(([-\d.]+) ([-\d.]+)\)/u.exec(row.c?.value ?? ''); if (!id || !m) continue;
    const item = out.get(id) ?? { id, label: row.l?.value ?? null, lon: +m[1], lat: +m[2], images: [], site: null };
    if (row.img?.value) { const name = decodeURIComponent(row.img.value.split('/').pop()); if (!item.images.includes(name)) item.images.push(name); }
    if (row.site?.value) item.site = row.site.value;
    out.set(id, item);
  }
  return [...out.values()];
}
export async function wikidataBox(box, deps) {
  const url = 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql(box));
  return parseSparql(await http(url, { deps, headers: { Accept: 'application/sparql-results+json' }, gap: 1500, retries: 3, maxWait: 60000 }));
}
/** 건물 가까이(건물 앞 70m)이거나, 이름이 같고 250m 안인 위키데이터 항목. */
export function nearWikidata(unit, items) {
  return items.map(item => ({ item, d: meters(unit, item) })).filter(({ item, d }) => d < 70 || d < 250 && [unit.name, ...unit.names].some(n => core(n).length > 1 && (core(item.label ?? '').includes(core(n)) || core(n).includes(core(item.label ?? 'x'))))).sort((a, b) => a.d - b.d);
}

// ── 위키미디어 공용 ──
export const parseGeo = json => (json?.query?.geosearch ?? []).map(g => ({ title: g.title, lat: g.lat, lon: g.lon, dist: g.dist })).filter(g => isPhoto(g.title));
export const parseSearch = json => (json?.query?.search ?? []).map(s => ({ title: s.title })).filter(s => isPhoto(s.title));
export const parseMembers = json => (json?.query?.categorymembers ?? []).map(s => ({ title: s.title })).filter(s => isPhoto(s.title));
export function parseInfo(json) {
  const out = {};
  for (const page of Object.values(json?.query?.pages ?? {})) {
    const info = page.imageinfo?.[0]; if (!info) continue; const meta = info.extmetadata ?? {};
    out[page.title] = { url: info.thumburl ?? info.url, original: info.url, page: info.descriptionurl, author: strip(meta.Artist?.value) || null, license: strip(meta.LicenseShortName?.value) || null, taken: strip(meta.DateTimeOriginal?.value) || meta.DateTime?.value || null, w: info.thumbwidth ?? info.width, h: info.thumbheight ?? info.height, mime: info.mime };
  }
  return out;
}
export const geoUrl = (lat, lon, radius) => `${API}?action=query&list=geosearch&gscoord=${lat}|${lon}&gsradius=${radius}&gsnamespace=6&gslimit=30&format=json`;
export const bboxUrl = (n, w, so, e) => `${API}?action=query&list=geosearch&gsbbox=${n}|${w}|${so}|${e}&gsnamespace=6&gslimit=500&format=json`;
export const searchInfoUrl = (q, limit = 6) => `${API}?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=${limit}&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1280&format=json`;
export const searchUrl = (q, limit = 10) => `${API}?action=query&list=search&srsearch=${encodeURIComponent(q)}&srnamespace=6&srlimit=${limit}&format=json`;
export const memberUrl = cat => `${API}?action=query&list=categorymembers&cmtitle=${encodeURIComponent('Category:' + cat)}&cmtype=file&cmlimit=20&format=json`;
export const infoUrl = titles => `${API}?action=query&titles=${encodeURIComponent(titles.join('|'))}&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1280&format=json`;
export async function commonsInfo(titles, deps) {
  const out = {}; for (let i = 0; i < titles.length; i += 20) Object.assign(out, parseInfo(await http(infoUrl(titles.slice(i, i + 20)), { deps }))); return out;
}

// ── 한국어 위키백과: 문서의 대표 사진 ──
export const wikipediaUrl = q => `${KOW}?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=pageimages|coordinates&piprop=name&pilimit=4&format=json`;
export function parseWikipedia(json) {
  return Object.values(json?.query?.pages ?? {}).map(p => ({ article: p.title, image: p.pageimage ? 'File:' + p.pageimage : null, lat: p.coordinates?.[0]?.lat, lon: p.coordinates?.[0]?.lon })).filter(p => p.image && isPhoto(p.image));
}

// ── 공개 거리 사진 ──
export const kartaUrl = (lat, lon, radius) => `https://api.kartaview.org/2.0/photo/?lat=${lat}&lng=${lon}&radius=${radius}`;
export function parseKarta(json) {
  return (json?.result?.data ?? []).filter(p => !/BLUR/iu.test(p.autoImgProcessingResult ?? '')).map(p => ({ url: p.fileurlProc ?? p.fileurlLTh ?? p.fileurl, page: `https://kartaview.org/details/${p.sequenceId ?? p.sequence_id ?? ''}/${p.sequenceIndex ?? ''}`, lat: +p.lat, lon: +(p.lng ?? p.lon), heading: Number(p.heading), taken: p.shotDate ?? p.dateAdded, license: 'CC BY-SA 4.0', author: 'KartaView 기여자', w: +p.width || undefined, h: +p.height || undefined })).filter(p => p.url && Number.isFinite(p.lat) && Number.isFinite(p.lon));
}
export const panoUrl = (lat, lon, half = .0006) => `https://api.panoramax.xyz/api/search?bbox=${lon - half},${lat - half},${lon + half},${lat + half}&limit=40`;
export function parsePanoramax(json) {
  return (json?.features ?? []).map(f => ({ url: f.assets?.sd?.href ?? f.assets?.hd?.href, page: f.links?.find(l => l.rel === 'self')?.href, lon: f.geometry?.coordinates?.[0], lat: f.geometry?.coordinates?.[1], heading: Number(f.properties?.['view:azimuth']), taken: f.properties?.datetime, license: f.properties?.license ?? f.links?.find(l => l.rel === 'license')?.title ?? null, author: f.providers?.[0]?.name ?? null, pano: f.properties?.['pers:interior_orientation']?.field_of_view === 360 })).filter(p => p.url && Number.isFinite(p.lat));
}
/** 길에서 찍은 사진 가운데, 카메라가 건물 앞 8~90m에서 건물 쪽을 보고(±22°) 있는 것. 건물 정면이 향한 방위(facing)와 마주 볼수록 앞선다. */
export function facingPhotos(unit, list) {
  return list.filter(p => !p.pano).map(p => { const d = meters(p, unit), look = bearing(p, unit), gap = Number.isFinite(p.heading) ? angleGap(p.heading, look) : 90, front = unit.facing == null ? 0 : angleGap(look, (unit.facing + 180) % 360); return { ...p, dist: Math.round(d), gap: Math.round(gap), front: Math.round(front), score: 100 - d * .4 - gap * 1.2 - front * .3 }; }).filter(p => p.dist >= 8 && p.dist <= 90 && p.gap <= 22).sort((a, b) => b.score - a.score);
}

// ── 기관 공식 누리집: 첫 쪽과 시설·전경 쪽의 큰 사진 ──
const KEEP = /(전경|시설|조감|외관|캠퍼스|본관|건물|building|campus|main|front|exterior|facility)/iu, SKIP = /(logo|icon|btn|button|banner|sns|qr|blank|sprite|arrow|bg_|thumb_s|profile)/iu;
export function parseOfficialPage(html, base) {
  const out = [], seen = new Set(), add = (src, text, strong) => { if (!src || /^data:/u.test(src)) return; let url; try { url = new URL(src, base).href; } catch { return; } if (seen.has(url) || SKIP.test(url) || !/\.(jpe?g|png)(\?|$)/iu.test(url)) return; seen.add(url); out.push({ url, text: text ?? '', strong }); };
  for (const m of html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/giu)) add(m[1], 'og', true);
  for (const m of html.matchAll(/<img\b[^>]*>/giu)) { const tag = m[0], src = /\bsrc=["']([^"']+)["']/iu.exec(tag)?.[1], alt = /\balt=["']([^"']*)["']/iu.exec(tag)?.[1] ?? ''; if (KEEP.test(alt + ' ' + src)) add(src, alt, false); }
  const links = [...html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([^<]{2,24})</giu)].filter(m => /(시설안내|전경|오시는|캠퍼스|소개|연혁|건물|facility|campus|about)/iu.test(m[2])).map(m => { try { return new URL(m[1], base).href; } catch { return null; } }).filter(Boolean);
  return { images: out, links: [...new Set(links)].slice(0, 3) };
}
export async function officialPhotos(site, deps) {
  const out = [], pages = [site];
  for (let i = 0; i < pages.length && i < 4; i++) {
    const url = pages[i]; if (!/^https?:/u.test(url) || !(await allowed(url, deps))) continue;
    let html; try { html = await http(url, { kind: 'text', deps, gap: 1500 }); } catch { continue; }
    if (/(captcha|로그인이 필요|접근이 제한|Access Denied)/iu.test(html.slice(0, 4000)) && html.length < 6000) continue;
    const { images, links } = parseOfficialPage(html, url); for (const image of images) out.push({ url: image.url, page: url, title: image.text, strong: image.strong });
    if (i === 0) pages.push(...links);
  }
  return out;
}
export function officialSites(unit, root) {
  const file = join(root, 'landmarks/official-links.json'); if (!existsSync(file)) return [];
  const names = [unit.name, ...unit.names].map(core).filter(n => n.length > 1);
  return JSON.parse(readFileSync(file, 'utf8')).filter(x => [x.name, ...(x.aliases ?? [])].some(n => names.includes(core(n)))).map(x => x.source?.url).filter(Boolean);
}
