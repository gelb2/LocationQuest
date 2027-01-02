// 정본: [청량리 구역 건물 · 명소 잇기](../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import test from 'node:test';
import assert from 'node:assert/strict';
import { alike, judge } from '../tools/factory/landmarks/linking.mjs';
import { clipTo, corrections, within } from '../tools/factory/run/corrections.mjs';

const ring = [[-10, -10], [10, -10], [10, 10], [-10, 10], [-10, -10]], kinds = [['hospital', /병원|의료원/u], ['school', /학교/u], ['civic', /주민센터|동사무소/u], ['university', /대학/u]];
const kindOf = name => kinds.find(([, rule]) => rule.test(name))?.[0];
const house = (seen, use, floors = 5) => ({ key: 'gis_buildings/1', lon: 127, lat: 37.5, facts: { name: { seen } }, building: { ring, point: [0, 0], use, floors } });
const item = (name, more) => ({ name, lon: 127, lat: 37.5, keys: ['gis_buildings/1'], ...more });

test('이름이 같은 건물에는 잇고 다른 건물과 안에 든 시설은 잇지 않는다', () => {
  const ok = (name, x, more) => judge(item(name, more), x, kindOf(name), kindOf);
  assert.ok(ok('경희의료원 본관', house([['v', '경희대학교'], ['o', '경희의료원 본관, 서관']], '의료시설', 16)).ok);
  assert.equal(ok('경희의료원 본관', house([['v', '영대국밥']], '제1종근린생활시설', 2)).ok, false);
  assert.equal(ok('묵천초등학교', house([['v', '서울묵현초등학교']], '교육연구시설')).ok, false);
  assert.equal(ok('갤러리 무모', house([['v', '러빈그라운드'], ['o', '갤러리 무모']], '업무시설')).ok, false);
  assert.ok(ok('공공청사 (휘경동)', house([['n', '휘경제2동주민센터']], '제1종근린생활시설')).ok === false, '종류를 말하지 않는 이름은 종류 함수가 정한다');
  assert.equal(ok('엔유모텔', house([['v', 'A+호텔']], '숙박시설')).ok, false);
  assert.equal(ok('이름 없는 빌딩', house([], '단독주택', 3)).ok, false);
  assert.equal(judge(item('태릉입구역'), house([['v', '태릉입구역']], '의료시설', 6), 'station', () => 'station').ok, false);
  assert.equal(ok('높은 병원', house([], '의료시설', 4), { floors: 16 }).ok, false);
  assert.ok(alike('서울양남초등학교', '양남초등학교') && !alike('묵동초등학교', '목동초등학교'));
});
test('길과 번호가 붙은 시장 출입구는 건물에 잇지 않고, 지하철 출입구는 잇는다', () => {
  for (const name of ['가로수길', '샤로수길', '남대문시장 1번 출입구']) assert.equal(judge(item(name), house([['v', name]], '제1종근린생활시설'), undefined, kindOf).why, '건물이 아니다', name);
  assert.equal(judge(item('태릉입구역 1번 출입구'), house([['v', '태릉입구역 1번 출입구']], '운수시설', 1), 'station', () => 'station').why, '출입구');
});
test('해체를 마친 구역의 블록은 조각 안으로 잘리고 안팎이 갈린다', () => {
  assert.deepEqual(clipTo([[-20, -5], [20, -5], [20, 5], [-20, 5]], 10).at(0), clipTo([[-20, -5], [20, -5], [20, 5], [-20, 5]], 10).at(-1));
  assert.ok(clipTo([[-20, -5], [20, -5], [20, 5], [-20, 5]], 10).every(([x, z]) => Math.abs(x) <= 10 && Math.abs(z) <= 10));
  for (const zone of corrections().demolished) { assert.match(zone.cleared, /^\d{4}-\d\d-\d\d$/); assert.ok(zone.sources.length); for (const block of zone.blocks) assert.ok(within(block, [0, 1].map(k => block.reduce((sum, p) => sum + p[k], 0) / block.length))); }
});
