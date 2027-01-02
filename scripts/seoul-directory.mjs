// 정본: [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 맥에서 매일 만든 공개 화면과 지도 자료만 읽는다. 수집 원문, 번역 기억과 운영 DB는 열지 않는다.
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { foreign, mendMap, mendPage } from '../src/features/manage-sources/districts/mend.mjs';
import { districtPageAssets } from '../src/features/manage-sources/districts/pages.mjs';
import { readerFiles } from '../src/features/manage-sources/districts/reader-files.mjs';
import { districtIds, tongues } from '../src/features/manage-sources/districts/words.mjs';
import { named } from './app-name.mjs';

const districts = ['', ...districtIds.map(id => '/' + id)];
export const districtPages = tongues.flatMap(lang => districts.map(end => lang + '/seoul' + end));
export const eventFile = 'seoul-events/map.json';
const sheet = 'seoul-events/districts.css', clock = 'seoul-events/districts.js';
const readerScript = '<script type="module" src="/source-reader/district.mjs"></script>';
const { style, script, policy, legacyScript, legacyPolicy } = districtPageAssets;
/** 주소에는 화면 이름만 쓰고, 앱이 담은 확장자로 파일 종류를 구분한다. */
export const directoryPath = name => '/' + name.replace(/\.html$/u, '');

export const publicDirectory = () => join(homedir(), 'Library/Application Support/LocationQuest/districts-public');

export function directoryRoot() {
  return process.env.LQ_DISTRICTS_OUT || publicDirectory();
}

function read(folder, name) {
  const path = join(folder, name);
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error('자치구 공개 자료를 찾을 수 없습니다. ' + name + '  ' + folder + '  `npm run districts:pull`로 받으세요.');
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

/** 외국어 화면에 실리는 칸에 한국어가 하나라도 남으면 번역 표가 빠진 것이다. 칸이 없는 언어는 앱이 한국어를 보이므로 함께 센다. */
const worded = [['events', 'title', '행사 이름'], ['events', 'place', '행사 장소'], ['places', 'name', '명소 이름'], ['places', 'hours', '운영 시간'], ['places', 'closed', '쉬는 날']];
export function untranslated({ events, places }) {
  const lists = { events, places };
  return worded.flatMap(([list, key, said]) => ['en', 'ja', 'de'].flatMap(lang => {
    const left = lists[list].map(item => item[key]?.[lang] ?? item[key]?.ko).filter(text => text && !foreign(text));
    return left.length ? [{ said, lang, left }] : [];
  }));
}

/** 받은 폴더의 지도 목록과 구 화면에 남은 한국어를 번역 표로 바꿔 적는다. */
export function mendFolder(folder) {
  const { map, swaps } = mendMap(read(folder, eventFile));
  writeFileSync(join(folder, eventFile), map);
  for (const page of districtPages) writeFileSync(join(folder, page + '.html'), mendPage(read(folder, page + '.html'), page.split('/')[0], swaps));
}

export function seoulDirectory(folder = directoryRoot()) {
  const { map: raw, swaps } = mendMap(read(folder, eventFile));
  const { events, places, received } = JSON.parse(raw);
  const usable = (items, key) => Array.isArray(items) && items.length > 0 &&
    items.every(item => item?.id && item[key]?.ko && Array.isArray(item.at) && item.at.length === 2 && item.at.every(Number.isFinite));
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(received) || !usable(events, 'title') || !usable(places, 'name')) {
    throw new Error('서울 행사나 가 볼 곳의 이름·날짜·좌표가 빠졌습니다. ' + folder);
  }
  const files = new Map([[sheet, style], [clock, script]]);
  const originals = new Map();
  for (const page of districtPages) {
    const name = page + '.html';
    const html = mendPage(read(folder, name), page.split('/')[0], swaps);
    files.set(name, localPage(html, page, received));
    originals.set(page, html);
  }
  files.set(eventFile, raw);
  for (const [name, text] of readerFiles(raw, (lang, district) => originals.get(lang + '/seoul/' + district))) files.set(name, text);
  const listOnly = JSON.parse(files.get('seoul-events/reader-directory.json'));
  const left = [...untranslated({ events, places }), ...untranslated(listOnly)];
  if (left.length) {
    const said = left.map(({ said, lang, left }) => `${said} ${lang} ${left.length}건: ${[...new Set(left)].slice(0, 3).join(' / ')}`);
    throw new Error(`외국어 글에 한국어가 남았습니다. src/features/manage-sources/districts 의 name-words.json 이나 guide-words.json 에 옮김을 더하세요. ${said.join(' · ')} ${folder}`);
  }
  return files;
}

/** Atlas reads the same dated directory and source index inside its map. */
export function seoulDirectoryData(folder = directoryRoot()) {
  const files = seoulDirectory(folder);
  return new Map([eventFile, 'seoul-events/reader-directory.json', 'seoul-events/reader-index.json']
    .map(name => [name, files.get(name)]));
}
