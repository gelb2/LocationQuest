import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { service, title } from '../../scripts/app-name.mjs';
import { sourceReaderFiles, placeDirectory, fromHome, gather, tilesNear, uneven, wanted } from '../scripts/pack.mjs';

const seoul = '/game-map/cities/seoul/';

test('비교판은 서울 조각을 시험 구역 둘레로 좁히고 광주 지도와 재질, 소리를 담는다', () => {
  const asked = new Set([seoul + 'tiles/3_-2/ground.json', '/game-map/data/gwangju/used.json']), tiles = tilesNear(asked, 1);
  assert.equal(tiles.size, 9);
  assert.ok(wanted(seoul + 'rest/2_-3.json', tiles, asked));
  assert.ok(!wanted(seoul + 'rest/9_9.json', tiles, asked));
  assert.ok(wanted(seoul + 'far/all.json', tiles, asked));
  assert.ok(wanted('/game-map/assets/map-abc.js', tiles, asked));
  assert.ok(wanted('/game-mode/audio/ost/a.m4a', tiles, asked));
  assert.ok(wanted('/game-map/data/gwangju/used.json', tiles, asked));
  assert.ok(wanted('/game-map/data/gwangju/other.json', tiles, asked));
});

test('한 판을 설치하면 첫 비행에서 쓰지 않은 서울과 광주 조각도 들어간다', () => {
  const asked = new Set(['/game-map/home.html']);
  for (const prefix of ['data', 'far', 'navigation', 'rings', 'tiles', 'cities/seoul/tiles', 'cities/seoul/rest', 'ads']) {
    assert.ok(wanted('/game-map/' + prefix + '/9_9/a.json', undefined, asked), prefix);
  }
  assert.ok(!wanted('/game-map/drafts/old.json', undefined, asked));
  assert.ok(!wanted('/game-map/tiles-backup/old.json', undefined, asked));
});

test('첫 화면부터 연 판의 파일 목록만 받는다', () => {
  assert.ok(fromHome(new Set(['/game-map/home.html', seoul + 'tiles/3_-2/ground.json'])));
  assert.ok(!fromHome(new Set(['/game-map/index.html', seoul + 'tiles/3_-2/ground.json'])));
});

test('내용이 같은 파일은 한 벌만 담고 판마다 표에 적으며, 이어 둔 game-mode 폴더를 따라간다', () => {
  const root = mkdtempSync(join(tmpdir(), 'lq-pack-'));
  try {
    for (const [name, code] of [['a', '1'], ['b', '2']]) { mkdirSync(join(root, name, 'game-map/assets'), { recursive: true }); writeFileSync(join(root, name, 'game-map/assets/same.js'), 'same'); writeFileSync(join(root, name, 'game-map/assets/code.js'), code); }
    mkdirSync(join(root, 'sound')); writeFileSync(join(root, 'sound/shot.m4a'), 'boom');
    for (const name of ['a', 'b']) symlinkSync(join(root, 'sound'), join(root, name, 'game-mode'));
    const kept = [], lists = gather({ a: join(root, 'a'), b: join(root, 'b') }, () => true, at => kept.push(at));
    assert.deepEqual(kept.sort(), ['/game-map/assets/code.js', '/game-map/assets/code.js', '/game-map/assets/same.js', '/game-mode/shot.m4a']);
    assert.deepEqual(Object.keys(lists.a), Object.keys(lists.b));
    assert.equal(lists.a['/game-map/assets/same.js'], lists.b['/game-map/assets/same.js']);
    assert.notEqual(lists.a['/game-map/assets/code.js'], lists.b['/game-map/assets/code.js']);
  } finally { rmSync(root, { recursive: true }); }
});

test('판마다 담긴 지도 조각이 다르면 어느 판에 무엇이 없는지 적는다', () => {
  const list = (...ids) => Object.fromEntries(ids.map(id => [`${seoul}tiles/${id}/a.json`, 'x']));
  assert.deepEqual(uneven({ a: list('1_1', '1_2'), b: list('1_1') }), { count: 2, missing: ['b 1_2'] });
});

test('화면에 보이는 이름은 묶을 때 앱의 이름으로 바꾸고, 바꿀 것이 없는 파일은 원본을 그대로 담는다', () => {
  const root = mkdtempSync(join(tmpdir(), 'lq-pack-name-'));
  try {
    mkdirSync(join(root, 'game-map'));
    writeFileSync(join(root, 'game-map/home.html'), `<h1>${service}</h1><meta name="${service.toLowerCase()}-prd">`);
    writeFileSync(join(root, 'game-map/plain.js'), 'let a=1');
    writeFileSync(join(root, 'game-map/places.json'), `["${service}"]`);
    const kept = {}, { a: list } = gather({ a: root }, () => true, (at, from, file, size, text) => { kept[at] = text?.toString(); });
    assert.deepEqual(kept, { '/game-map/home.html': `<h1>${title}</h1><meta name="${service.toLowerCase()}-prd">`, '/game-map/places.json': undefined, '/game-map/plain.js': undefined });
    // 묶음 속 이름은 바꾼 글로 정한다. 이름이 바뀌면 묶음의 파일도 새것이 된다.
    writeFileSync(join(root, 'game-map/home.html'), `<h1>${title}</h1><meta name="${service.toLowerCase()}-prd">`);
    assert.equal(gather({ a: root }, () => true, () => {}).a['/game-map/home.html'], list['/game-map/home.html']);
  } finally { rmSync(root, { recursive: true }); }
});

test('원문 도구는 네 파일을 모두 포함하고 허용 표는 앱이 직접 읽는 자리에만 둔다', t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-reader-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const names = ['reader.css', 'reader.mjs', 'district.mjs', 'history.mjs'];
  mkdirSync(join(root, 'source-reader'));
  assert.throws(() => sourceReaderFiles(root));
  for (const name of [...names, 'unused.txt']) writeFileSync(join(root, 'source-reader', name), name);
  assert.deepEqual(sourceReaderFiles(root), names.map(name => ['/source-reader/' + name, join(root, 'source-reader', name)]));
  const index = 'seoul-events/reader-index.json', path = 'seoul-events/reader-directory.json';
  const origin = 'https://example.org', districts = { market: 'jung' };
  const secret = JSON.stringify({ origin, records: { '/ko/seoul/jung#market': 'https://example.org/market' } });
  const visible = JSON.stringify({ origin, districts });
  const lists = { a: { ['/' + index]: 'previous' }, b: {} };
  const files = new Map([[path, visible]]);
  mkdirSync(join(root, 'files'));
  assert.throws(() => placeDirectory(files, root, lists), /허용 표/);
  files.set(index, JSON.stringify({ origin, records: {} }));
  assert.throws(() => placeDirectory(files, root, lists), /비었습니다/);
  files.set(index, secret);
  placeDirectory(files, root, lists);
  for (const list of Object.values(lists)) {
    assert.equal(list['/' + index], undefined);
    assert.equal(readFileSync(join(root, 'files', list['/' + path]), 'utf8'), visible);
  }
  assert.equal(readFileSync(join(root, index), 'utf8'), secret);
});
