// 정본: [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 맥에서 매일 만든 공개 화면과 지도 자료만 읽는다. 수집 원문, 번역 기억과 운영 DB는 열지 않는다.
import { lstatSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { districtPageAssets } from '../src/features/manage-sources/districts/pages.mjs';
import { dayText, districtIds, say, tongues } from '../src/features/manage-sources/districts/words.mjs';
import { named } from './app-name.mjs';

const districts = ['', ...districtIds.map(id => '/' + id)];
export const districtPages = tongues.flatMap(lang => districts.map(end => lang + '/seoul' + end));
export const eventFile = 'seoul-events/map.json';
const sheet = 'seoul-events/districts.css', clock = 'seoul-events/districts.js';
const { style, script, policy } = districtPageAssets;
// 매일 갱신하는 웹과 달리 설치판은 앱을 만들 때 담은 자료를 쓴다.
const daily = { ko: ' 매일 새로 고칩니다.', en: ', updated daily.', ja: '毎日更新。', de: ', täglich aktualisiert.' };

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
  const date = say.received[lang] + ' ' + dayText(received, lang);
  const meta = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">';
  const css = '<style>' + style + '</style>', js = '<script>' + script + '</script>';
  if (![meta, css, js, 'data-received="' + received + '"', '<html lang="' + page.split('/')[0] + '">'].every(token => html.includes(token))) {
    throw new Error('날짜나 화면 구성이 다른 자치구 자료입니다. ' + page);
  }
  const source = district ? html : html.replaceAll(daily[lang], ['en', 'de'].includes(lang) ? '.' : '');
  const out = source.replace(meta, '').replace('<p class="lead">', '<p class="lead"><small>' + date + '</small><br>').replace(css, '<link rel="stylesheet" href="/' + sheet + '">')
    .replace(/<script type="application\/ld\+json">[^<]*<\/script>/u, '')
    .replace(js, '').replaceAll('href="/?', 'href="/game-map/index.html?')
    .replaceAll('href="/"', 'href="/game-map/home.html"');
  if (/<(?:script|style|iframe|base|object|embed|form)\b/iu.test(out)) throw new Error('앱에 넣을 수 없는 자치구 화면입니다. ' + page);
  return named(page + '.html', Buffer.from(out.replace('</body>', '<script src="/' + clock + '"></script></body>'))).toString('utf8');
}

export function seoulDirectory(folder = directoryRoot()) {
  const raw = read(folder, eventFile);
  const { events, places, received } = JSON.parse(raw);
  const usable = (items, key) => Array.isArray(items) && items.length > 0 &&
    items.every(item => item?.id && item[key]?.ko && Array.isArray(item.at) && item.at.length === 2 && item.at.every(Number.isFinite));
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(received) || !usable(events, 'title') || !usable(places, 'name')) {
    throw new Error('서울 행사나 가 볼 곳의 이름·날짜·좌표가 빠졌습니다. ' + folder);
  }
  const files = new Map([[eventFile, raw], [sheet, style], [clock, script]]);
  for (const page of districtPages) {
    const name = page + '.html';
    files.set(name, localPage(read(folder, name), page, received));
  }
  return files;
}
