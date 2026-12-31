// 정본: [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 맥에서 매일 만든 공개 화면과 지도 자료만 읽는다. 수집 원문, 번역 기억과 운영 DB는 열지 않는다.
import { lstatSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { districtPageAssets } from '../src/features/manage-sources/districts/pages.mjs';
import { amounts, districtIds, say, tongues } from '../src/features/manage-sources/districts/words.mjs';
import { named } from './app-name.mjs';

const districts = ['', ...districtIds.map(id => '/' + id)];
export const districtPages = tongues.flatMap(lang => districts.map(end => lang + '/seoul' + end));
export const eventFile = 'seoul-events/map.json';
const sheet = 'seoul-events/districts.css', clock = 'seoul-events/districts.js';
const readerScript = '<script type="module" src="/source-reader/district.mjs"></script>';
const { style, script, policy, legacyScript, legacyPolicy } = districtPageAssets;
/** 주소에는 화면 이름만 쓰고, 앱이 담은 확장자로 파일 종류를 구분한다. */
export const directoryPath = name => '/' + name.replace(/\.html$/u, '');

export function directoryRoot() {
  const home = process.env.LQ_DISTRICTS_HOME || join(homedir(), 'Library/Application Support/LocationQuest/districts');
  return process.env.LQ_DISTRICTS_OUT || join(home, 'data/out/districts');
}

function read(folder, name) {
  const path = join(folder, name);
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error('자치구 공개 자료를 찾을 수 없습니다. ' + name + '  ' + folder);
  return readFileSync(path, 'utf8');
}

// 앱의 보안 정책은 인라인 스타일과 스크립트를 허용하지 않는다. 웹에서 검증한 두 원본만 파일로 나눈다.
export function localPage(html, page, received) {
  const [lang, , district] = page.split('/');
  const meta = [policy, legacyPolicy].map(text => '<meta http-equiv="Content-Security-Policy" content="' + text + '">').find(text => html.includes(text));
  const css = '<style>' + style + '</style>';
  const js = [script, legacyScript].map(text => '<script>' + text + '</script>').find(text => html.includes(text));
  if (!meta || !js || ![css, 'data-received="' + received + '"', '<html lang="' + lang + '"'].every(token => html.includes(token))) {
    throw new Error('날짜나 화면 구성이 다른 자치구 자료입니다. ' + page);
  }
  const source = district ? html : html.replace(/ 매일 새로 고칩니다\.|, updated daily\.|毎日更新。|, täglich aktualisiert\./gu, text => text.startsWith(',') ? '.' : '');
  const out = source.replace(meta, '').replace(readerScript, '')
    .replace('<meta data-received="' + received + '">', '')
    .replace(css, '<link rel="stylesheet" href="/' + sheet + '">')
    .replace(/<script type="application\/ld\+json">[^<]*<\/script>/u, '')
    .replace(js, '').replace(/<footer><p[^>]*>[\s\S]*?<\/footer>/u, '')
    .replaceAll('href="/?', 'href="/game-map/index.html?')
    .replaceAll('href="/"', 'href="/game-map/home.html"');
  if (/<(?:script|style|iframe|base|object|embed|form)\b/iu.test(out)) throw new Error('앱에 넣을 수 없는 자치구 화면입니다. ' + page);
  return named(page + '.html', Buffer.from(out.replace('</body>', '<script src="/' + clock + '"></script>' + readerScript + '</body>'))).toString('utf8');
}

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

export function seoulDirectory(folder = directoryRoot()) {
  const raw = read(folder, eventFile);
  const { events, places, received } = JSON.parse(raw);
  const usable = (items, key) => Array.isArray(items) && items.length > 0 &&
    items.every(item => item?.id && item[key]?.ko && Array.isArray(item.at) && item.at.length === 2 && item.at.every(Number.isFinite));
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(received) || !usable(events, 'title') || !usable(places, 'name')) {
    throw new Error('서울 행사나 가 볼 곳의 이름·날짜·좌표가 빠졌습니다. ' + folder);
  }
  const files = new Map([[sheet, style], [clock, script]]);
  const records = Object.create(null), districtsById = new Map();
  const mapped = new Set([...events, ...places].map(({ id }) => id));
  const listEvents = new Map(), listPlaces = new Map();
  let origin;
  for (const page of districtPages) {
    const name = page + '.html';
    const html = read(folder, name);
    files.set(name, localPage(html, page, received));
    const [lang, , district] = page.split('/');
    if (district) {
      sourcesOn(html, district, lang, records, districtsById);
      listOnlyOn(html, lang, mapped, listEvents, listPlaces);
    }
    origin ??= html.match(/<link rel="canonical" href="(https:\/\/[^/"]+)\//u)?.[1];
  }
  files.set(eventFile, raw);
  files.set('seoul-events/reader-directory.json', JSON.stringify({
    origin, districts: Object.fromEntries(districtsById), events: [...listEvents.values()], places: [...listPlaces.values()],
  }));
  files.set('seoul-events/reader-index.json', JSON.stringify({ origin, records }));
  return files;
}

/** Atlas reads the same dated directory and source index inside its map. */
export function seoulDirectoryData(folder = directoryRoot()) {
  const files = seoulDirectory(folder);
  return new Map([eventFile, 'seoul-events/reader-directory.json', 'seoul-events/reader-index.json']
    .map(name => [name, files.get(name)]));
}
