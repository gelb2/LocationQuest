// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { pageLifetime } from './shared/page-entry.js';

test('문서를 나갈 때 지도와 저장소를 닫고, 뒤로 가기 캐시에 보관할 때는 화면을 남긴다', t => {
  const page = new EventTarget(), had = Object.getOwnPropertyDescriptor(globalThis, 'addEventListener');
  Object.defineProperty(globalThis, 'addEventListener', { value: page.addEventListener.bind(page), configurable: true });
  t.after(() => had ? Object.defineProperty(globalThis, 'addEventListener', had) : delete globalThis.addEventListener);
  const work = [], lifetime = pageLifetime(() => work.push('지도'), () => work.push('저장소'));
  const hide = persisted => page.dispatchEvent(Object.assign(new Event('pagehide'), { persisted }));
  hide(true);
  assert.deepEqual(work, []);
  hide(false);
  hide(false);
  lifetime.close();
  assert.equal(lifetime.signal.aborted, true);
  assert.deepEqual(work, ['지도', '저장소']);
});

test('다시 연 홈은 자체 비행이나 정지 포스터만 준비한다', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  const main = read('./main.js'), flight = read('./mapped/home-flight.js');
  assert.match(main, /boot\.still[\s\S]*?boot\.ready\(/);
  assert.match(flight, /prepareFlightEntry\(boot.phase\)/);
  assert.match(flight, /pageLifetime\(\(\) => map\.leave\(\)/);
  assert.doesNotMatch(main + flight, /prepareExplore|prepareBattle|openBattlePage|openExplorePage/);
});
