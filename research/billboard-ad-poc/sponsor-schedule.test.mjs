import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inventory, selectGround, summarizeGround } from './sponsor-inventory.mjs';
import { preview } from './sponsor-schedule.mjs';

const file = new URL('./sponsor-example.json', import.meta.url);
const list = JSON.parse(readFileSync(file, 'utf8'));
const stock = new Map(['seoul', 'gwangju'].map(city => [city, inventory(city)]));
const on = (campaigns, date = '2027-01-03') => preview(campaigns, date, city => stock.get(city));
const at = (rows, city, mode, slot) => rows.find(row => row.city === city && row.mode === mode && row.slot === slot);

test('서울의 자리 파일에서 전광판과 인쇄판을 찾고 두 도시의 하늘 규격을 대조한다', () => {
  assert.deepEqual(stock.get('seoul').map(({ ref, status, format, size }) => [ref, status, format, size]), [
    ['sky:transport+duster', 'supported', 'banner', [39.6, 13.2]],
    ['-19_0/wall-screen/0', 'supported', 'screen', [11.5, 6.5]],
    ['-10_6/roof-board/1', 'supported', 'board', [16, 8]],
  ]);
  assert.deepEqual(stock.get('gwangju').map(slot => slot.status), ['supported', 'unsupported', 'unsupported']);
});

test('서울 자리 전수의 감싼 판을 원천 하나로 세고 다른 유효 자리를 지정한다', () => {
  const totals = summarizeGround();
  assert.equal(totals.faces - totals.ads, 36);
  assert.equal(totals.groups.reduce((sum, group) => sum + group.wrappedFaces, 0), 46);
  assert.ok(totals.groups.some(group => group.kind === 'shelter' && group.format === 'shelter'));
  const site = selectGround('-19_0/wall-screen/1');
  assert.equal(site.format, 'screen');
  const request = { ...list[1], slot: site.ref };
  const rows = preview([request], '2027-01-03', city => city === 'seoul' ? [site] : []);
  assert.deepEqual(rows.map(row => row.result), ['sponsor', 'demo']);
  assert.throws(() => selectGround('-19_0/not-a-site/0'), /--inventory/);
});

test('후보 기간과 모드를 구분하고 미지원 자리는 계약 소재를 고르지 않는다', () => {
  const requested = { ...list[1], id: 'gwangju-wall', city: 'gwangju' };
  const rows = on([...list, requested]);
  assert.equal(rows.length, 12);
  assert.equal(at(rows, 'seoul', 'explore', 'plane-banner').asset, 'mock-city-fair-banner');
  assert.equal(at(rows, 'seoul', 'battle', 'plane-banner').result, 'sponsor');
  const wall = at(rows, 'seoul', 'explore', 'digital-screen');
  assert.equal(wall.asset, 'mock-book-fair-screen');
  assert.equal(wall.candidates[0].days, 4);
  assert.equal(at(rows, 'seoul', 'battle', 'digital-screen').asset, stock.get('seoul')[1].demo);
  assert.equal(at(rows, 'seoul', 'explore', 'printed-board').asset, stock.get('seoul')[2].demo);
  assert.equal(at(rows, 'seoul', 'battle', 'printed-board').asset, 'mock-museum-board');
  assert.equal(at(rows, 'gwangju', 'explore', 'digital-screen').result, 'unsupported');
  assert.equal(at(rows, 'gwangju', 'battle', 'printed-board').result, 'unsupported');
});

test('시작일을 포함하고 종료일을 제외하며 맞닿은 기간을 이어 붙인다', () => {
  const first = list[0];
  const next = { ...first, id: 'next-banner', starts: first.ends, ends: '2027-01-12', creative: { ...first.creative, id: 'mock-next-banner' } };
  const banner = rows => at(rows, first.city, 'explore', first.slot);
  assert.equal(banner(on([first, next], '2026-12-31')).result, 'demo');
  assert.equal(banner(on([first, next], first.starts)).asset, first.creative.id);
  assert.equal(banner(on([first, next], '2027-01-07')).asset, first.creative.id);
  const boundary = banner(on([first, next], first.ends));
  assert.equal(boundary.asset, next.creative.id);
  assert.equal(boundary.candidates[0].status, 'expired');
  assert.equal(banner(on([first, next], next.ends)).result, 'demo');
});

test('겹친 승인 기간에는 해당 모드만 데모로 돌아간다', () => {
  const extra = { ...list[0], id: 'extra-banner', starts: '2027-01-03', ends: '2027-01-04', modes: ['battle'] };
  const rows = on([...list, extra]);
  const rejected = at(rows, 'seoul', 'battle', 'plane-banner');
  assert.equal(rejected.result, 'overlap');
  assert.equal(rejected.asset, stock.get('seoul')[0].demo);
  assert.equal(at(rows, 'seoul', 'explore', 'plane-banner').result, 'sponsor');
  assert.equal(at(on([...list, extra], '2027-01-04'), 'seoul', 'battle', 'plane-banner').result, 'sponsor');
});

test('광주에서 승인 상태를 바꿔 다시 읽으면 새 소재를 선택하거나 데모로 돌아간다', () => {
  const banner = campaigns => at(on(campaigns), 'gwangju', 'battle', 'plane-banner');
  const revoked = list[3];
  assert.equal(banner(list).asset, stock.get('gwangju')[0].demo);
  assert.equal(banner(list).candidates[0].status, 'revoked');
  assert.equal(banner([{ ...revoked, approval: 'pending' }]).result, 'demo');
  assert.equal(banner([{ ...revoked, approval: 'approved' }]).asset, revoked.creative.id);
  assert.equal(banner(list).result, 'demo');
});

test('맞지 않는 소재와 바뀐 자리를 선택하지 않는다', () => {
  const wrong = { ...list[0], creative: { ...list[0].creative, width: 2049 } };
  assert.equal(at(on([wrong]), 'seoul', 'explore', 'plane-banner').result, 'format-mismatch');
  const changed = city => inventory(city, { tiles: {} });
  const rows = preview(list, '2027-01-03', changed);
  assert.equal(at(rows, 'seoul', 'explore', 'digital-screen').result, 'changed');
  assert.equal(at(rows, 'seoul', 'explore', 'digital-screen').asset, undefined);
});

test('앱에 쓰기 전에 잘못된 날짜, 기간, 중복 ID를 잡는다', () => {
  assert.throws(() => on(list, '2027-02-30'), /YYYY-MM-DD/);
  assert.throws(() => on([{ ...list[0], ends: list[0].starts }]), /종료일/);
  assert.throws(() => on([list[0], list[0]]), /캠페인 ID/);
});
