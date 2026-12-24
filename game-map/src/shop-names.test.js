// 정본: [지형 데이터와 렌더러 인계](../../design/TERRAIN-DATA-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { missedShop } from './world-real/ground-floor.js';

const signs = text => ({ signs: [{ text }] });
test('상가 자료에 빠진 가게만 건물 설정의 간판에서 찾고, 건물 이름과 이미 있는 상호는 쓰지 않는다', () => {
  assert.equal(missedShop({ settings: signs("Fat Albert's"), shops: [[1, '드링스온']] }), "Fat Albert's");
  assert.equal(missedShop({ settings: signs('미래빌딩'), shops: [[1, '골목길주']] }), undefined);
  assert.equal(missedShop({ settings: signs('잭스 바'), shops: [[1, '잭스바이태원점']] }), undefined);
  assert.equal(missedShop({ settings: signs('주한에티오피아연방민주공화국대사관'), shops: [[1, '뮤']] }), undefined);
  assert.equal(missedShop({ settings: signs('KDB산업은행강남지점') }), undefined);
  assert.equal(missedShop({ shops: [[1, '뮤']] }), undefined);
});
