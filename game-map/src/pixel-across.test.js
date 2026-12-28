import { flatAddress, selectArrival } from './mapped/opening/pin-view.js';
// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 2D에서 다른 도시 핀을 고른 뒤 그 도시 3D 둘러보기로 전환할 때의 주소 생성과 첫 진입 장소 복원 회귀 검사.
import assert from 'node:assert/strict';
import test from 'node:test';
import { acrossAddress, arrivalIndex, arrivalQuery } from './mapped/opening/across.js';
import { pinsOf } from './mapped/region-pins.js';

test('타도시 핀을 고른 뒤 3D 전환 주소는 원래 핀의 구역과 ID를 쓰고 앞 도시의 옛 선택과 run을 지운다', () => {
  const [pin] = pinsOf([
    { city: 'gwangju', region: 'songjeong', title: '송정동', shift: [9000, 0], places: [{ id: 'songjeong-park', title: '송정공원', point: [10, 20] }] },
  ]);
  const current = new URLSearchParams({
    city: 'seoul', region: 'namsan', view: '2d',
    run: 'run-42', spot: '37.5512,126.9882', name: '옛 미션', kind: 'park', tiles: '0',
    battle: '1', operation: 'op-1', [arrivalQuery]: 'old-place',
    clock: '19:10', date: '8-13', season: 'autumn',
  });
  const before = current.toString();

  const href = acrossAddress(current, 'gwangju', 'gyeongan', [37.4138, 127.2551], pin.from);
  assert.equal(current.toString(), before, '입력 URLSearchParams를 변형하지 않는다');
  assert.ok(href.startsWith('?'));

  const query = new URLSearchParams(href);
  assert.equal(query.get('city'), 'gwangju');
  assert.equal(query.get('view'), '3d');
  assert.equal(query.get('region'), 'songjeong');
  assert.equal(query.get('at'), '37.413800,127.255100');
  assert.equal(query.get(arrivalQuery), 'songjeong-park');
  assert.equal(query.get('clock'), '19:10');
  assert.equal(query.get('date'), '8-13');
  assert.equal(query.get('season'), 'autumn');
  for (const dropped of ['run', 'spot', 'name', 'kind', 'tiles', 'battle', 'operation']) {
    assert.equal(query.has(dropped), false, `${dropped}는 지운다`);
  }
});

test('핀이 없거나 목적 도시와 다르거나 유효하지 않으면 넘긴 구역을 쓰고 선택 쿼리를 남기지 않는다', () => {
  const stale = `?city=seoul&region=namsan&view=2d&run=7&spot=37.5,127.0&name=남산&kind=tower&tiles=0&at=37.55,126.98&${arrivalQuery}=old-id`;
  const cases = [
    undefined,
    null,
    { city: 'seoul', region: 'namsan', id: 'n-seoul-tower', title: '남산' },
    { city: 'gwangju', region: '', id: 'songjeong-park', title: '송정동' },
    { city: 'gwangju', region: 'songjeong', id: '   ', title: '송정동' },
    { city: 'gwangju', region: 'songjeong', id: 'self', title: '송정동' },
    { city: 'gwangju', region: 'songjeong', id: 'mission', title: '송정동' },
  ];
  for (const from of cases) {
    const query = new URLSearchParams(acrossAddress(stale, 'gwangju', 'gyeongan', [37.41, 127.25], from));
    assert.equal(query.get('city'), 'gwangju');
    assert.equal(query.get('region'), 'gyeongan');
    assert.equal(query.get('view'), '3d');
    assert.equal(query.get('at'), '37.410000,127.250000');
    assert.equal(query.has(arrivalQuery), false);
    assert.equal(query.has('run'), false);
    assert.equal(query.has('spot'), false);
  }

  const withoutCenter = new URLSearchParams(acrossAddress(stale, 'gwangju', 'gyeongan', undefined, undefined));
  assert.equal(withoutCenter.has('at'), false, 'center가 없으면 앞 도시의 at을 남기지 않는다');
  assert.equal(withoutCenter.has('spot'), false);
  assert.equal(withoutCenter.has('run'), false);
  assert.equal(withoutCenter.has(arrivalQuery), false);
});

test('arrivalIndex는 실제 일치 장소의 숫자 인덱스만 고르고 query를 변형하지 않는다', () => {
  const [pin] = pinsOf([
    { city: 'seoul', region: 'namsan', title: '남산', shift: [0, 0], places: [{ id: 'gis/n-seoul-tower', title: 'N서울타워', point: [12, 34] }] },
  ]);
  const query = new URLSearchParams(acrossAddress('?city=gwangju&view=2d', 'seoul', 'jongno', [37.551169, 126.988227], pin.from));
  const snapshot = query.toString();
  const landmarks = [
    { id: 'self', title: '내 위치', live: true },
    { id: 'namsan-gate', title: '남산 입구', point: [0, 0] },
    { id: 'gis/n-seoul-tower', title: 'N서울타워', point: [12, 34] },
  ];

  assert.equal(arrivalIndex(query, 'seoul', 'namsan', landmarks), 2);
  assert.equal(query.toString(), snapshot, 'arrivalIndex는 query를 변형하지 않는다');
  assert.equal(query.get(arrivalQuery), 'gis/n-seoul-tower');
});

test('arrivalIndex는 접두어·제목·위치 근사와 합성 장소를 거부한다', () => {
  const base = { city: 'gwangju', region: 'songjeong', view: '3d', at: '37.413800,127.255100' };
  const landmarks = [
    { id: 'self', title: '내 위치', live: true, point: [0, 0] },
    { id: 'mission', title: '미션 장소', point: [0, 0] },
    { id: 'done-0', title: '송정공원', done: true, point: [0, 0] },
    { id: 'spot-0', title: '찾을 장소', unnamed: true, point: [0, 0] },
    { id: 'songjeong-park', title: '송정공원', point: [0, 0] },
  ];

  assert.equal(arrivalIndex(new URLSearchParams({ ...base, [arrivalQuery]: 'songjeong' }), 'gwangju', 'songjeong', landmarks), -1, '접두어 매칭 금지');
  assert.equal(arrivalIndex(new URLSearchParams({ ...base, [arrivalQuery]: 'songjeong-park-1' }), 'gwangju', 'songjeong', landmarks), -1, '부분 매칭 금지');
  assert.equal(arrivalIndex(new URLSearchParams({ ...base, [arrivalQuery]: '송정공원' }), 'gwangju', 'songjeong', landmarks), -1, '제목 매칭 금지');
  assert.equal(arrivalIndex(new URLSearchParams({ ...base, [arrivalQuery]: 'missing' }), 'gwangju', 'songjeong', landmarks), -1, '좌표 근사 매칭 금지');
  for (const synthetic of ['self', 'mission', 'done-0', 'spot-0']) {
    assert.equal(arrivalIndex(new URLSearchParams({ ...base, [arrivalQuery]: synthetic }), 'gwangju', 'songjeong', landmarks), -1, `${synthetic}는 실제 장소가 아니다`);
  }
  assert.equal(arrivalIndex(new URLSearchParams({ ...base, [arrivalQuery]: 'songjeong-park' }), 'gwangju', 'songjeong', landmarks), 4);
});

test('arrivalIndex는 도시·구역·모드 불일치와 잘못된 입력에서 -1을 돌려준다', () => {
  const landmarks = [null, { id: 'songjeong-park', title: '송정공원', point: [10, 20] }];
  const valid = new URLSearchParams({ city: 'gwangju', region: 'songjeong', view: '3d', [arrivalQuery]: 'songjeong-park' });

  assert.equal(arrivalIndex(valid, 'seoul', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(valid, 'gwangju', 'gyeongan', landmarks), -1);
  assert.equal(arrivalIndex(new URLSearchParams({ region: 'songjeong', view: '3d', [arrivalQuery]: 'songjeong-park' }), 'gwangju', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(new URLSearchParams({ city: 'gwangju', view: '3d', [arrivalQuery]: 'songjeong-park' }), 'gwangju', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(new URLSearchParams({ city: 'gwangju', region: 'songjeong', view: '2d', [arrivalQuery]: 'songjeong-park' }), 'gwangju', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(new URLSearchParams({ city: 'gwangju', region: 'songjeong', view: 'board', [arrivalQuery]: 'songjeong-park' }), 'gwangju', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(new URLSearchParams({ city: 'gwangju', region: 'songjeong', view: '3d', battle: '1', [arrivalQuery]: 'songjeong-park' }), 'gwangju', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(new URLSearchParams({ city: 'gwangju', region: 'songjeong', view: '3d', operation: 'op-1', [arrivalQuery]: 'songjeong-park' }), 'gwangju', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex('?city=gwangju&region=songjeong&pick=songjeong-park', 'gwangju', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(valid, '', 'songjeong', landmarks), -1);
  assert.equal(arrivalIndex(valid, 'gwangju', null, landmarks), -1);
  assert.equal(arrivalIndex(valid, 'gwangju', 'songjeong', null), -1);
});

test('휴대폰에서 2D를 새로 열 때 보던 자리와 장소를 한 번만 잇는다', () => {
  const place = { id: 'osm-relation-16474080', point: [-18.05, -29.87] }, landmarks = [place];
  const renderer = { tiled: true, looking: () => [100, 200] }, map = {
    view: () => ({ renderer, data: { places: { landmarks } } }),
    coords: at => { assert.deepEqual(at, [100, 200]); return [37.55123, 126.98822]; },
  };
  const address = new URLSearchParams(flatAddress(new URLSearchParams('clock=22:00'), map, 'seoul', 'namsan', 0));
  assert.equal(address.get('at'), '37.551230,126.988220');
  assert.equal(address.get('clock'), '22:00');
  const calls = [], explore = { titles: { region: { id: 'namsan' } }, select: index => calls.push(index) };
  const flat = { view: () => [100, 200], restore: at => calls.push(at) };
  assert.ok(selectArrival(address, 'seoul', explore, flat, landmarks, '2d'));
  assert.equal(selectArrival(address, 'seoul', explore, flat, landmarks, '2d'), false);
  assert.deepEqual(calls, [0, [100, 200]]);
  assert.equal(address.has(arrivalQuery), false);
});
