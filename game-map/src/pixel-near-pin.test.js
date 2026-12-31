// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 서울 2D·3D 둘러보기 전환의 주변 행사·장소 핀 주소 기록과 1회 복원 검사.
import assert from 'node:assert/strict';
import test from 'node:test';
import { takeNear, writeNear } from './mapped/opening/near-pin.js';

const keep = { at: '37.551200,126.988200', clock: '19:10', run: 'run-42', region: 'namsan' };
const checkKeep = q => Object.entries(keep).forEach(([k, v]) => assert.equal(q.get(k), v));
const noNear = q => { assert.equal(q.has('nearEvent'), false); assert.equal(q.has('nearPlace'), false); assert.equal(q.has('nearDistrict'), false); };

test('서울 2D⇄3D 전환은 자치구 문맥이 있는 핀을 함께 옮기고 한 번만 복원한다', () => {
  const q = new URLSearchParams({ ...keep, city: 'seoul', view: '3d', nearDistrict: 'stale' });
  writeNear(q, 'seoul', { kind: 'event', id: 'mapo-fac-2744', district: 'mapo' });
  assert.equal(q.get('nearEvent'), 'mapo-fac-2744');
  assert.equal(q.get('nearDistrict'), 'mapo');
  assert.deepEqual(takeNear(q, 'seoul', '3d'), { kind: 'event', id: 'mapo-fac-2744', district: 'mapo' });
  noNear(q);
  const bad = new URLSearchParams({ city: 'seoul', view: '3d', nearEvent: 'ev', nearDistrict: 'INVALID!' });
  assert.equal(takeNear(bad, 'seoul', '3d'), undefined);
  noNear(bad);
});

test('서울 2D⇄3D 전환은 한글·공백 포함 ID를 한 번만 복원하고 기존 좌표를 보존한다', () => {
  for (const [view, kind, key, id, oldKey] of [
    ['3d', 'event', 'nearEvent', '남산 벚꽃 축제', 'nearPlace'],
    ['2d', 'place', 'nearPlace', '명동 성당 앞', 'nearEvent'],
  ]) {
    const q = new URLSearchParams({ ...keep, city: 'seoul', view, event: 'stale-ev', [oldKey]: 'old-id' });
    writeNear(q, 'seoul', { kind, id });
    assert.equal(q.get(key), id);
    assert.equal(q.has('event') || q.has(oldKey), false);
    checkKeep(q);
    assert.deepEqual(takeNear(q, 'seoul', view), { kind, id });
    assert.equal(takeNear(q, 'seoul', view), undefined);
    noNear(q);
    checkKeep(q);
  }
});

test('takeNear는 외부 event 키를 유지하고 중복·동시 지정과 잘못된 ID를 거부한다', () => {
  const withExt = new URLSearchParams({ ...keep, city: 'seoul', view: '3d', event: 'ext-1', nearEvent: 'ev-1' });
  assert.deepEqual(takeNear(withExt, 'seoul', '3d'), { kind: 'event', id: 'ev-1' });
  assert.equal(withExt.get('event'), 'ext-1');
  noNear(withExt);
  for (const raw of [
    'city=seoul&view=3d&event=ext-2&nearEvent=a&nearEvent=b',
    'city=seoul&view=2d&event=ext-2&nearPlace=a&nearPlace=b',
    'city=seoul&view=3d&event=ext-2&nearEvent=a&nearPlace=b',
    'city=seoul&view=3d&event=ext-2&nearEvent=%20앞공백',
    'city=seoul&view=2d&event=ext-2&nearPlace=',
  ]) {
    const q = new URLSearchParams(raw);
    assert.equal(takeNear(q, 'seoul', q.get('view')), undefined);
    assert.equal(q.get('event'), 'ext-2');
    noNear(q);
  }
});

test('pick과 배타적이며 다른 도시·금지 조건·뷰 불일치를 차단한다', () => {
  const picked = new URLSearchParams({ ...keep, city: 'seoul', view: '3d', pick: 'tower', event: 'old', nearEvent: 'x' });
  writeNear(picked, 'seoul', { kind: 'place', id: 'plaza' });
  assert.equal(picked.get('pick'), 'tower');
  assert.equal(picked.has('event'), false);
  noNear(picked); checkKeep(picked);
  picked.set('nearPlace', 'plaza');
  assert.equal(takeNear(picked, 'seoul', '3d'), undefined);
  assert.equal(picked.get('pick'), 'tower');
  noNear(picked);
  for (const [params, city, next] of [
    [{ city: 'gwangju', view: '3d' }, 'gwangju', '3d'],
    [{ city: 'gwangju', view: '3d' }, 'seoul', '3d'],
    [{ city: 'seoul', view: '3d' }, 'gwangju', '3d'],
    [{ city: 'seoul', view: '3d', battle: '1' }, 'seoul', '3d'],
    [{ city: 'seoul', view: '2d', operation: 'op-1' }, 'seoul', '2d'],
    [{ city: 'seoul', view: 'board' }, 'seoul', 'board'],
    [{ city: 'seoul', view: '2d' }, 'seoul', '3d'],
  ]) {
    const q = new URLSearchParams({ ...keep, ...params, event: 'stale', nearEvent: 'old-e', nearPlace: 'old-p' });
    writeNear(q, city, { kind: 'event', id: '남산' });
    assert.equal(q.has('event'), false);
    if (params.view === '2d' && next === '3d') assert.equal(q.get('nearEvent'), '남산');
    else { noNear(q); q.set('nearPlace', 'p1'); }
    assert.equal(takeNear(q, city, next), undefined);
    noNear(q); checkKeep(q);
  }
  for (const bad of [null, { kind: 'other', id: 'a' }, { kind: 'event', id: '' }, { kind: 'place', id: ' 공백 ' }]) {
    const q = new URLSearchParams({ city: 'seoul', view: '3d', event: 'stale', nearPlace: 'old' });
    writeNear(q, 'seoul', bad);
    assert.equal(q.has('event'), false); noNear(q);
  }
  assert.equal(writeNear('?city=seoul', 'seoul', { kind: 'event', id: 'a' }), undefined);
  assert.equal(takeNear('?city=seoul&nearEvent=a', 'seoul', '3d'), undefined);
});
