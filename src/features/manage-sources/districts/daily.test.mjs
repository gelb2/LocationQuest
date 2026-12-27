import assert from 'node:assert/strict';
import test from 'node:test';
import { mostTexts, translateDay } from './daily.mjs';
import { build } from './pages.mjs';

const event = id => ({ id: 'seoul-' + id, district: 'jongno', kind: 'exhibition', title: '봄 전시 ' + '가나다라마바사아자차카타파하'[id % 14] + id, place: '종로 전시관', start: '2026-12-01', end: '2027-01-31', address: 'https://example.test/' + id, at: [37.57, 126.98], by: '서울특별시 문화행사 정보', free: true });
const answer = async asked => ({ said: JSON.parse(asked).map(text => { const no = /\d+/u.exec(text)?.[0] ?? ''; return { en: 'Spring show ' + no, ja: '春の展示' + no, de: 'Schau ' + no }; }) });
const page = (events, memory, tongue = 'en') => build({ events, places: [], memory, day: '2026-12-26', received: '2026-12-26', origin: 'https://example.test' }).get(`/${tongue}/seoul/jongno.html`);

test('하루 한도에 닿으면 더 부르지 않고, 남은 행사는 한국어로 보이며 다음 날 옮긴다', async () => {
  const events = Array.from({ length: mostTexts + 30 }, (_, id) => event(id)), memory = {};
  let calls = 0;
  const askApp = asked => { calls++; return answer(asked); };
  const first = await translateDay({ events, places: [], memory, askApp });
  assert.equal(first.texts, mostTexts); assert.ok(calls <= 5, `${calls}번 불렀다`); assert.equal(first.left, 31);
  const last = events.at(-1).title;
  assert.match(page(events, memory), new RegExp(`rel="nofollow noopener">${last}</a>`, 'u'));
  const next = await translateDay({ events, places: [], memory, askApp });
  assert.equal(next.texts, 31); assert.equal(next.left, 0);
  assert.doesNotMatch(page(events, memory), new RegExp(`rel="nofollow noopener">${last}</a>`, 'u'));
  await translateDay({ events, places: [], memory, askApp: () => { throw new Error('다시 물었다'); } });
});

test('로그인이 풀리면 한국어로 보이고, 돌아온 날 옮긴다', async () => {
  const events = [event(1)], memory = {};
  const broken = await translateDay({ events, places: [], memory, tell() {}, askApp: async () => { throw new Error('Not logged in'); } });
  assert.equal(broken.failed, 1); assert.deepEqual(memory, {});
  for (const tongue of ['en', 'ja', 'de']) assert.match(page(events, memory, tongue), /봄 전시/u);
  const back = await translateDay({ events, places: [], memory, askApp: answer });
  assert.equal(back.failed, 0); assert.match(page(events, memory), /Spring show 1<\/a>/u);
});
