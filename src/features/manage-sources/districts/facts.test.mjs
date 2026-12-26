import assert from 'node:assert/strict';
import { test } from 'node:test';
import { factsOf, freeOf, kindOf, labelled, periodOf, titleOf } from './facts.mjs';

test('적힌 모양이 달라도 같은 기간으로 읽는다', () => {
  const same = { start: '2026-12-05', end: '2026-12-31' };
  for (const text of ['2026-12-05 ~ 2026-12-31', '2026.12.5.(토) ~ 12.31.(목)', '2026. 12. 5.(토)~2026. 12. 31.(목)', '2026-12-05(Sat) ~ 2026-12-31(Thu)', '2026년 12월 5일(토) ~ 12월 31일(목)', '2026.12.05(토) 10:00 ~ 31(목) 18:00'])
    assert.deepEqual(periodOf(text), same, text);
  assert.deepEqual(periodOf('2026. 11. 27.(금) 19:30'), { start: '2026-11-27', end: '2026-11-27' });
  assert.deepEqual(periodOf('2027.01.15(금) ~ 15(금) 금요일 19:30'), { start: '2027-01-15', end: '2027-01-15' });
  assert.deepEqual(periodOf('2026-12-23 18:30 ~ 2026-12-23 20:30'), { start: '2026-12-23', end: '2026-12-23' });
  assert.deepEqual(periodOf('2026.12.30 ~ 1.3'), { start: '2026-12-30', end: '2027-01-03' });
  assert.deepEqual(periodOf('2026. 12. 3.(목) 19:30~21:30'), { start: '2026-12-03', end: '2026-12-03' });
});

test('확인할 수 없는 날짜는 이유와 함께 버린다', () => {
  assert.equal(periodOf('06.10 ~ 06.14').reason, '날짜 없음');
  assert.equal(periodOf('2026.12.05(금)').reason, '요일이 날짜와 다름');
  assert.equal(periodOf('2026.02.30').reason, '달력에 없는 날짜');
  assert.equal(periodOf('2026.12.31 ~ 2026.12.01').reason, '끝나는 날이 앞섬');
});

test('연도가 빠진 날짜는 요일이 맞는 해가 하나일 때만 읽는다', () => {
  assert.deepEqual(periodOf('06.10(수) ~ 06.14(일)', 2026), { start: '2026-06-10', end: '2026-06-14', guessed: true });
  assert.deepEqual(periodOf('11.27.(금) 19:30', 2026), { start: '2026-11-27', end: '2026-11-27', guessed: true });
  assert.deepEqual(periodOf("'26.10.31.(토) 16시", 2026), { start: '2026-10-31', end: '2026-10-31' });
  assert.equal(periodOf('6.9.(목)', 2026).reason, '날짜 없음');
});

test('접수 기간을 행사 기간으로 읽지 않는다', () => {
  const said = labelled('접수기간 2026-12-01 ~ 2026-12-10 공연일시 2026-12-20(일) 15:00 장 소 : 마포아트센터 관람료 전석 무료 문의 02-123-4567');
  assert.equal(said.period, '2026-12-20(일) 15:00');
  assert.equal(said.place, '마포아트센터');
  assert.equal(said.fee, '전석 무료');
});

test('상세 글에서 사실을 읽는다', () => {
  assert.deepEqual(factsOf('2026 부활 연말 콘서트 기 간 2026.12.31 ~ 2026.12.31 시 간 (목) 19:30 장 소 아트홀맥 가 격 R석 143,000원 S석 121,000원 구 분 대관공연'),
    { start: '2026-12-31', end: '2026-12-31', place: '아트홀맥', fee: 'R석 143,000원 S석 121,000원', free: false, hours: '19:30' });
});

test('적히지 않은 요금은 무료로 치지 않는다', () => {
  assert.equal(freeOf(undefined), undefined);
  assert.equal(freeOf('무료'), true);
  assert.equal(freeOf('10,000원(임산부 무료)'), false);
  assert.equal(freeOf('현장 문의'), undefined);
});

test('방문객이 갈 수 없는 글을 거른다', () => {
  assert.equal(kindOf('2027년 평생학습 프로그램 1기 수강생 모집 안내'), null);
  assert.equal(kindOf('2027 서대문 안산 해맞이 행사 안내'), 'festival');
  assert.equal(kindOf('[대관전시] 다섯 빛깔의 사계', 'exhibition'), 'exhibition');
  assert.equal(titleOf('종료 18 12월 국악창작뮤지컬 녹녹'), '국악창작뮤지컬 녹녹');
  assert.equal(titleOf('2027 서대문 안산 해맞이 행사 안내'), '2027 서대문 안산 해맞이');
});

test('글머리표 뒤의 다른 항목을 장소에 붙이지 않고 오후 시각을 읽는다', () => {
  assert.deepEqual(factsOf('-일 시: 2026.12.29.(화) 오후7시30분 -장 소: 서울시립대학교 음악관 UOS 아트홀 -공연진: 합창단(지휘자) *특별출연: 앙상블 -입장료: 전석 무료 (선착순 입장 300석)'),
    { start: '2026-12-29', end: '2026-12-29', place: '서울시립대학교 음악관 UOS 아트홀', fee: '전석 무료 (선착순 입장 300석)', free: true, hours: '19:30' });
});
