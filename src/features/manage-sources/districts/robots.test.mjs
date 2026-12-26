import assert from 'node:assert/strict';
import { test } from 'node:test';
import { permission } from './robots.mjs';

const site = 'https://gu.example';
const may = (text, path) => permission(text, site + path).allowed;

test('규칙이 없으면 받고, 모두 막으면 받지 않는다', () => {
  assert.equal(may('', '/list.do'), true);
  assert.equal(may('User-agent: *\nDisallow: /', '/list.do'), false);
  assert.equal(may('Disallow: /', '/list.do'), false);
  assert.equal(may('User-Agent : *\nDisallow : /', '/list.do'), false);
});

test('더 길게 맞는 규칙을 따르고, 길이가 같으면 허용을 따른다', () => {
  const text = 'User-agent: *\nDisallow: /\nAllow: /portal/bbs/B0000001\nAllow: /$';
  assert.equal(may(text, '/portal/bbs/B0000001/list.do?menuNo=1'), true);
  assert.equal(may(text, '/portal/bbs/B0000211/list.do'), false);
  assert.equal(may(text, '/'), true);
  assert.equal(may(text, '/portal'), false);
  assert.equal(may('User-agent: *\nDisallow: /a\nAllow: /a', '/a/b'), true);
});

test('별표와 물음표가 든 규칙을 글자 그대로 읽는다', () => {
  const text = 'User-agent:*\nAllow:/site/*.do\nDisallow:/site/*/ex/bbs/List.do?*cbIdx=12*';
  assert.equal(may(text, '/site/seocho/ex/bbs/List.do?cbIdx=59'), true);
  assert.equal(may(text, '/site/seocho/ex/bbs/List.do?cbIdx=12'), false);
});

test('검색 회사 이름으로만 적은 규칙은 우리 것이 아니다', () => {
  assert.equal(may('User-agent: Googlebot\nDisallow: /', '/list.do'), true);
});

test('AI 읽기를 막은 곳은 받지 않는다', () => {
  assert.equal(may('User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\nUser-agent: *\nAllow: /', '/list.do'), false);
});

test('누리집이 청한 간격을 읽는다', () => {
  assert.equal(permission('User-agent: *\nCrawl-delay: 10\nDisallow: /admin', site + '/a').delay, 10);
});
