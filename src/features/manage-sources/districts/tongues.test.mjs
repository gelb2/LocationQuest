import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translate, wrong } from './tongues.mjs';

test('옮긴 글을 규칙으로 거른다', () => {
  assert.equal(wrong('제2회 12월 음악회', 'The 2nd December Concert', 'en'), '');
  assert.equal(wrong('제2회 12월 음악회', '第2回 12月音楽会', 'ja'), '');
  assert.equal(wrong('새활용플라자 1층 로비', 'Saehwaryong Plaza, Foyer im Erdgeschoss', 'de'), '');
  assert.equal(wrong('2027 신년음악회', 'New Year Concert', 'en'), '숫자가 다름');
  assert.equal(wrong('제2회 음악회', 'The 3rd Concert', 'en'), '숫자가 다름');
  assert.equal(wrong('음악회', 'Concert 음악회', 'de'), '한글이 남음');
  assert.equal(wrong('음악회', '', 'de'), '비었음');
  assert.equal(wrong('음악회', 'A concert '.repeat(9), 'en'), '너무 김');
});

test('이미 옮긴 글은 다시 묻지 않고, 틀린 답은 남기지 않으며 세 번까지만 묻는다', async () => {
  const memory = {}, asked = [];
  const askApp = async prompt => { const list = JSON.parse(prompt); asked.push(list); return { said: list.map(text => ({ en: text === '전시 둘' ? '전시' : 'Show', de: 'Schau' })) }; };
  const first = await translate(['전시 하나', '전시 둘', '전시 하나'], ['en', 'de'], memory, { askApp });
  assert.deepEqual([first.texts, first.left, first.bad], [1, 1, { '한글이 남음': 1 }]);
  await translate(['전시 하나', '전시 둘'], ['en', 'de'], memory, { askApp });
  assert.deepEqual(asked, [['전시 하나', '전시 둘'], ['전시 둘']]);
  assert.deepEqual(Object.values(memory).map(({ en, de, missed }) => [en, de, missed]), [['Show', 'Schau', undefined], [undefined, 'Schau', 2]]);
  await translate(['전시 둘'], ['en', 'de'], memory, { askApp });
  assert.equal((await translate(['전시 둘'], ['en', 'de'], memory, { askApp })).left, 0);
  assert.equal(asked.length, 3);
  const down = await translate(['새 전시'], ['en', 'de'], memory, { askApp: async () => { throw new Error('꺼짐'); } });
  assert.deepEqual([down.failed, down.left], [1, 1]);
});

test('전통시장 이름은 소리대로 적고 시장이라는 말을 붙인 꼴만 받는다', () => {
  assert.deepEqual([wrong('망원시장', 'Mangwon Market', 'en'), wrong('망원시장', '望遠市場', 'ja'), wrong('망원시장', 'Mangwon-Markt', 'de'), wrong('대림시장 감자국거리', 'Daerim Gamjaguk Street', 'en')], ['', '', '', '']);
  assert.equal(wrong('목동깨비시장 (목3동시장)', 'Goblin Bazaar (Mok 3-dong)', 'en'), '시장 이름의 꼴이 다름');
});
