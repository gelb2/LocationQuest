// 정본: [웹 구조](../../WEB-ARCHITECTURE-CANON.md)
// 건물을 바꿔 그려 보는 일은 편집기 주소(editor=1)에서만 일어난다. 플레이 화면에서는 부르는 곳이 없고, 장마다 도는 자리도 아무 일을 하지 않는다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { tileDrafts } from './world-real/tile-drafts.js';

const root = new URL('../../', import.meta.url);
const files = ['game-map/src', 'game-mode/src'].flatMap(folder => readdirSync(new URL(folder, root), { recursive: true })
  .filter(name => name.endsWith('.js') && !name.endsWith('.test.js')).map(name => folder + '/' + name));
const using = pattern => files.filter(file => pattern.test(readFileSync(new URL(file, root), 'utf8'))).sort();

test('건물을 바꿔 그리는 함수는 편집기 연결부만 부르고, 연결부는 editor=1 에서만 켜진다', () => {
  assert.deepEqual(using(/world\??\.(redraw|onDrawn)\b/), ['game-map/src/world-real/map/editor.js']);
  assert.deepEqual(using(/tileDrafts\(/), ['game-map/src/world-real/tile-drafts.js', 'game-map/src/world-real/tile-world.js']);
  assert.deepEqual(using(/\bbuildingEditor\(/), ['game-map/src/world-real/map.js', 'game-map/src/world-real/map/editor.js']);
  const calls = readFileSync(new URL('game-map/src/world-real/map.js', root), 'utf8').split('\n').filter(line => line.includes('buildingEditor('));
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^\s*if \(tiles && view\.get\('editor'\) === '1'\) buildingEditor\(/);
});

// 관광코스 편집 연결부가 생기기 전의 코드에는 부르는 줄이 없어 실패한다.
test('관광코스 편집 연결부는 editor=tours 에서만 켜지고, 길 찾는 스레드는 게임의 로딩 목록에 들지 않는다', () => {
  assert.deepEqual(using(/\btourEditor(?:\?\.)?\(/), ['game-map/src/world-real/map.js', 'game-map/src/world-real/map/tour-editor.js']);
  const calls = readFileSync(new URL('game-map/src/world-real/map.js', root), 'utf8').split('\n').filter(line => line.includes('tourEditor?.('));
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^\s*if \(tiles && view\.get\('editor'\) === 'tours'\) tourEditor\?\.\(/);
  // vite.config.js 는 이름이 `-worker-<해시>.js` 로 끝나는 묶음을 게임의 로딩에서 미리 받는다.
  const [thread, ...more] = using(/courseLegs\(tileFrame/);
  assert.deepEqual([thread, more], ['game-map/src/world-real/map/tour-walks.js', []]);
  assert.deepEqual(using(/tour-walks\.js/), ['game-map/src/world-real/map/tour-editor.js']);
});

// 게임 코스의 도로 지도가 생기기 전의 코드에는 부르는 줄이 없어 실패한다.
test('게임 코스의 도로 지도는 관리 화면에 담긴 editor=argos 에서만 열고, 같은 출처의 바깥 화면하고만 주고받는다', () => {
  assert.deepEqual(using(/\bopenCourseEditor\b/), ['game-map/src/battle-entry.js', 'game-map/src/battle/course-editor.js']);
  const main = readFileSync(new URL('game-map/src/battle-entry.js', root), 'utf8'), editor = readFileSync(new URL('game-map/src/battle/course-editor.js', root), 'utf8');
  assert.match(main, /!page\.top && page\.configuration\.get\('editor'\) === 'argos'/);
  assert.match(main, /import\('\.\/battle\/course-editor\.js'\)/);
  assert.match(editor, /if \(origin !== home \|\| source !== outside\) return;/);
  assert.equal(editor.match(/postMessage\(/g).length, 1);
  assert.match(editor, /outside\.postMessage\(message, home\)/);
});

test('바꿔 그린 적이 없으면 장마다 불러도 조각을 짓거나 바꾸거나 버리지 않는다', () => {
  const never = name => () => assert.fail(name + ' 을 불렀다');
  const tiles = new Map(), drafts = tileDrafts({ tiles, slots: [], newSlot: never('newSlot'), held: never('held'), build: never('build'), ready: never('ready'), close: never('close'), shown: never('shown') });
  drafts.onDrawn(never('알림'));
  for (let frame = 0; frame < 100; frame++) drafts.step();
  drafts.left({ id: '6_6' });
  assert.deepEqual([[...drafts.everyTile()], drafts.spares], [[], []]);
  assert.deepEqual([drafts.again('6_6'), drafts.of('6_6'), drafts.making.size], [false, undefined, 0]);
});
