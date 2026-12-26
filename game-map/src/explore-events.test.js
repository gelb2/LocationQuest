// 정본: [지도의 서울 행사](../../design/UI-CANON.md#지도의-서울-행사)
import assert from 'node:assert/strict';
import test from 'node:test';
import { clearSpot, placeBeside } from './explore/events/beside.js';
import { feeText, koreanDay, nearby, readEvents, spanText } from './explore/events/list.js';

const point = (latitude, longitude) => [(longitude - 127) * 88000, (37.5 - latitude) * 111000];
const event = (id, at, start = '2026-12-01', end = '2026-12-31') => ({ id, at, start, end, title: { ko: id }, link: 'https://example.test/' });

test('보고 있는 자리에서 3km 안의 행사를 가까운 차례로 준다', () => {
  const list = nearby([event('먼 곳', [37.6, 127]), event('조금 먼 곳', [37.51, 127]), event('바로 옆', [37.501, 127])], [0, 0], point, '2026-12-26');
  assert.deepEqual(list.map(({ event: { id } }) => id), ['바로 옆', '조금 먼 곳']);
});

test('끝난 행사와 한 달 뒤에 시작하는 행사는 빼고, 끝나는 날은 싣는다', () => {
  const at = [37.5, 127], ids = nearby([event('끝남', at, '2026-12-01', '2026-12-25'), event('오늘 끝', at, '2026-12-01', '2026-12-26'), event('다음 달', at, '2027-01-20', '2027-01-21'), event('봄', at, '2027-03-01', '2027-03-02')], [0, 0], point, '2026-12-26').map(({ event: { id } }) => id);
  assert.deepEqual(ids, ['오늘 끝', '다음 달']);
});

test('한 번에 열두 개까지 싣는다', () => {
  assert.equal(nearby(Array.from({ length: 30 }, (_, i) => event('행사' + i, [37.5, 127])), [0, 0], point, '2026-12-26').length, 12);
});

test('한국 날짜로 오늘을 센다', () => {
  assert.equal(koreanDay(new Date('2026-12-25T15:00:00Z')), '2026-12-26');
  assert.equal(koreanDay(new Date('2026-12-25T14:59:00Z')), '2026-12-25');
});

test('기간과 요금을 고른 언어로 적는다', () => {
  assert.match(spanText({ start: '2026-12-20', end: '2027-01-02' }, 'en'), /20 Dec 2026.*2 Jan 2027/u);
  assert.match(spanText({ start: '2026-12-20', end: '2026-12-20' }, 'ja'), /2026年12月20日/u);
  const say = text => text;
  assert.deepEqual([feeText([], say), feeText(null, say), feeText(undefined, say), feeText([5000, 5000], say), feeText([5000, 12000], say)], ['무료', '유료', '', '₩5,000', '₩5,000 – ₩12,000']);
});

test('목록을 받지 못하면 비운다', async () => {
  assert.deepEqual(await readEvents(async () => { throw new Error('끊김'); }), []);
  assert.deepEqual(await readEvents(async () => new Response('', { status: 404 })), []);
  assert.equal((await readEvents(async () => Response.json({ events: [event('있음', [37.5, 127]), { title: {} }] }))).length, 1);
});

test('고른 표식이 746×420 화면에서 목록 오른쪽 빈 곳에 선다', async () => {
  const screen = { left: 0, right: 746, top: 0, bottom: 420 }, panel = { left: 8, right: 368, top: 8, bottom: 412, width: 360 }, metre = .85;
  const offset = [540, 650, 600], flat = Math.hypot(540, 600), tilt = 650 / Math.hypot(...offset), pin = [100, 200];
  let state = { close: false, target: [100, 11, 200], offset, zoom: 2.35 }, lift = 0;
  // 직교 카메라가 땅의 한 점을 그리는 자리.
  const seen = () => { const dx = pin[0] - state.target[0], dz = pin[1] - state.target[2]; return [373 + (dx * 600 - dz * 540) / flat * metre, 210 + (dx * 540 + dz * 600) / flat * tilt * metre - 8 - lift]; };
  const settled = (more = {}) => placeBeside({ view: () => state, restore: next => { state = next; }, seen, wanted: () => clearSpot(screen, panel), drawn: async () => {}, pause: async () => { lift = 40; }, signal: new AbortController().signal, ...more });
  await settled();
  const [x, y] = seen();
  assert.ok(Math.abs(x - 557) < 6 && Math.abs(y - 210) < 6, `${x}, ${y}`);
  state = { ...state, target: [100, 11, 200] };
  await settled({ drawn: async () => { state = { ...state, target: [130, 11, 200] }; } });
  assert.deepEqual(state.target, [130, 11, 200], '사람이 옮긴 지도는 되돌리지 않는다');
  assert.deepEqual(clearSpot(screen, { ...panel, right: 746, width: 738 }), [373, 210]);
  assert.deepEqual(clearSpot(screen, undefined), [373, 210]);
});
