import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode, listed, listedJson, plain, wholeTitle } from './page.mjs';

const list = 'https://example.org/board/list';

test('표로 된 게시판에서 번호, 제목, 둘레의 글을 읽는다', () => {
  const html = `<table><tr><td>12</td><td><a href="view?nttNo=101&amp;page=1">겨울 전시</a></td><td>2026.12.01</td></tr>
    <tr><td>11</td><td><a href="view?nttNo=100">송년 음악회</a></td><td>2026.11.20</td></tr></table><a href="/login">로그인</a>`;
  assert.deepEqual(listed(html, { list, link: 'nttNo=(\\d+)' }), [
    { id: '101', address: 'https://example.org/board/view?nttNo=101&page=1', title: '겨울 전시', text: '12 겨울 전시 2026.12.01' },
    { id: '100', address: 'https://example.org/board/view?nttNo=100', title: '송년 음악회', text: '11 송년 음악회 2026.11.20' }]);
});

test('누르면 함수를 부르는 목록은 번호로 상세 주소를 만든다', () => {
  const html = `<ul><li><a href="#none" onClick="fnView('77')"><img alt="A < B > C"></a><div class="tit">공연 하나</div><a onclick="fnView('77')">자세히보기</a></li></ul>`;
  const [row] = listed(html, { list, link: "fnView\\('(\\d+)'", address: '/view?id={id}' });
  assert.equal(row.address, 'https://example.org/view?id=77');
  assert.equal(row.title, '공연 하나');
});

test('화면 자료로 실은 목록을 읽고 제목의 꺾쇠를 지우지 않는다', () => {
  const html = '<script>data: {"Pager":{"a":[1]},"Performances":[{"Title":"뮤지컬 <레베카>","PlayPeriod":"2026.11.24(화) ~ 2027.03.14(일)","VenueName":"대극장","LinkUrl":"/p/2555"}],"x":1}</script>';
  const [row] = listedJson(html, { list, json: { list: 'Performances', title: 'Title', period: 'PlayPeriod', place: 'VenueName', address: 'LinkUrl' } });
  assert.equal(row.title, '뮤지컬 <레베카>');
  assert.equal(row.id, '2555');
  assert.match(row.text, /기간: 2026\.11\.24.*장소: 대극장/u);
});

test('CP949로 보낸 글과 잘린 제목을 읽는다', () => {
  assert.equal(decode(new Uint8Array([0xC0, 0xFC, 0xBD, 0xC3])), '전시');
  assert.equal(wholeTitle('<h3>손모아 단편의 조각들 릴레이 전시</h3>', '손모아 단편의 조각들...'), '손모아 단편의 조각들 릴레이 전시');
  assert.equal(plain('<p>가<br>나 &lt;다&gt;</p><script>x</script>'), '가\n나 <다>');
});
