// 정본: [자치구 화면](../../WEB-ARCHITECTURE-CANON.md#자치구-화면)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { districtPages, eventFile, seoulDirectory } from '../../scripts/seoul-directory.mjs';
import { build } from '../../src/features/manage-sources/districts/pages.mjs';

function published(t) {
  const folder = mkdtempSync(join(tmpdir(), 'seoul-directory-'));
  t.after(() => rmSync(folder, { force: true, recursive: true }));
  const day = '2026-12-26', at = [37.57, 126.98], district = 'jongno';
  const events = [{ id: 'a1', district, kind: 'festival', title: '<빛>축제', place: '광장', start: day, end: '2027-01-02', at, address: 'https://example.test/', free: true }];
  const places = [{ id: 'p1', district, kind: 'luggage', name: { ko: '서울역' }, address: {}, street: {}, at }];
  const pages = build({ events, places, day, received: day, memory: {}, origin: 'https://example.test' });
  for (const [name, text] of pages) {
    const path = join(folder, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return folder;
}

test('서울 네 언어의 구별 화면과 지도를 한 날짜의 자료로 묶고 웹에서 받은 지도 원문을 보존한다', t => {
  const folder = published(t), files = seoulDirectory(folder);
  assert.equal(files.size, 107);
  assert.equal(files.get(eventFile), readFileSync(join(folder, eventFile), 'utf8'));
  assert.equal(districtPages.length, 104);
  for (const path of districtPages) {
    const page = files.get(path + '.html');
    assert.match(page, /<link rel="stylesheet" href="\/seoul-events\/districts\.css">/u);
    assert.match(page, /<script src="\/seoul-events\/districts\.js"><\/script>/u);
    assert.doesNotMatch(page, /<script>|<style>|Content-Security-Policy|href="\/\?/u);
    assert.match(page, /href="\/game-map\/index\.html\?city=seoul/u);
  }
  const jongno = files.get('ko/seoul/jongno.html');
  assert.match(jongno, /&lt;빛&gt;축제/u);
  assert.match(jongno, /region=jongno-gu&amp;at=37\.57%2C126\.98&amp;event=a1/u);
  assert.match(jongno, /region=jongno-gu&amp;at=37\.57%2C126\.98"/u);
  assert.ok(files.get('seoul-events/districts.css') && files.get('seoul-events/districts.js'));
  assert.equal(files.has('seoul-events/sitemap.xml'), false);
});

test('화면 누락, 수집 날짜가 다른 자료, 알 수 없는 스크립트와 빈 핀 목록은 설치판에 넣지 않는다', t => {
  const folder = published(t), file = join(folder, 'ko/seoul.html'), html = readFileSync(file, 'utf8');
  rmSync(file);
  assert.throws(() => seoulDirectory(folder), /찾을 수 없습니다/u);
  writeFileSync(file, html.replace('data-received="2026-12-26"', 'data-received="2026-12-27"'));
  assert.throws(() => seoulDirectory(folder), /날짜나 화면 구성/u);
  writeFileSync(file, html.replace('</head>', '<script src="/other.js"></script></head>'));
  assert.throws(() => seoulDirectory(folder), /넣을 수 없는/u);
  writeFileSync(file, html);
  const raw = JSON.parse(readFileSync(join(folder, eventFile), 'utf8'));
  for (const part of [{ events: [] }, { places: [] }, { events: [{ id: 'a1', title: { ko: '축제' }, at: [1, null] }] }]) {
    writeFileSync(join(folder, eventFile), JSON.stringify({ ...raw, ...part }));
    assert.throws(() => seoulDirectory(folder), /이름·날짜·좌표/u);
  }
});
