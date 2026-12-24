// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
// 전차 시안의 조작판은 지도 화면과 한 페이지에 놓인다. 시안 코드가 페이지 전체에서 data-* 단추를 찾으면
// 지도의 단추까지 묶인다. 구역 목록(data-view)을 누르면 전차 재질이 디버그용 선으로 바뀌던 고장이다.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../game-mode/', import.meta.url), read = path => readFileSync(new URL(path, root), 'utf8');

test('시안의 단추는 시안 조작판 안에서만 찾는다', async () => {
  const mapKey = { dataset: { view: 'places' } }, ownKey = { dataset: { view: 'wire' } }, asked = [];
  const panel = { querySelectorAll: at => { asked.push(at); return [ownKey]; } };
  const before = globalThis.document;
  globalThis.document = { getElementById: id => id === 'roe-grid' && { closest: at => at === '.panel' && panel }, querySelectorAll: () => [mapKey, ownKey] };
  try {
    const { keysOf } = await import('../../game-mode/src/ui/original-keys.js');
    assert.deepEqual([...keysOf('view')], [ownKey]);
    assert.deepEqual(asked, ['[data-view]']);
  } finally { globalThis.document = before; }
});

test('전투가 불러오는 시안 코드는 페이지 전체에서 data-* 단추 여럿을 찾지 않는다', () => {
  const found = [];
  for (const file of readdirSync(new URL('src/', root), { recursive: true })) {
    if (!file.endsWith('.js') || file.endsWith('.test.js')) continue;
    for (const [at] of read(`src/${file}`).matchAll(/document\.querySelectorAll\([^)]*data-[^)]*\)/g)) found.push(`${file}: ${at}`);
  }
  assert.deepEqual(found, []);
});

test('시안 조작판의 단추는 모두 roe-grid가 든 조작판 안에 있다', () => {
  const page = read('index.html'), start = page.indexOf('<div class="panel">'), roe = page.indexOf('id="roe-grid"');
  assert.ok(start > 0 && roe > start);
  for (const name of ['data-cam', 'data-aim', 'data-view', 'data-light', 'data-roe']) {
    const first = page.indexOf(name);
    assert.ok(first > start, `${name} 단추가 조작판 앞에 있다`);
  }
});
