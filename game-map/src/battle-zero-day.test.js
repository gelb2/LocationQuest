// 정본: [네 언어](../../design/BATTLE-CANON.md#네-언어)
import './shared/copy/language.fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { editions, zeroDay } from './battle/argos/zero-day.js';
import { speak } from './shared/copy/index.js';

const marks = line => [line.match(/^#* ?/)[0], line.startsWith('*'), line.endsWith('*'), line.split('**').length, line.trim() === '', line === '---'].join('|');

test('제로데이 한국어 원고는 사용자가 쓴 그대로다', () => {
  const file = readFileSync(new URL('./battle/argos/zero-day.json', import.meta.url));
  assert.equal(createHash('sha256').update(file).digest('hex'), '62a01b95a106900f4f299874e3cf17b7664b4289819d17f76fc5d77d2745f143');
});

for (const tongue of ['en', 'ja', 'de']) test(`제로데이 ${tongue} 판은 원고의 장과 줄에 하나씩 맞고 한글이 남지 않는다`, () => {
  assert.equal(editions[tongue].length, editions.ko.length);
  for (const [i, { title, text }] of editions[tongue].entries()) {
    const lines = text.split('\n'), original = editions.ko[i].text.split('\n');
    assert.deepEqual(lines.map(marks), original.map(marks), title);
    assert.ok(text.includes(`### ${title}`), title);
    assert.doesNotMatch(title + text, /[ㄱ-ㅎㅏ-ㅣ가-힣]/, title);
  }
});

test('제로데이는 고른 언어의 판을 편다', async () => {
  const before = globalThis.document, send = globalThis.dispatchEvent;
  globalThis.document = { querySelectorAll: () => [] }; globalThis.dispatchEvent = () => true;
  try {
    assert.equal(zeroDay(), editions.ko);
    for (const tongue of ['en', 'ja', 'de', 'ko']) { await speak(tongue); assert.equal(zeroDay(), editions[tongue]); }
  } finally { globalThis.document = before; globalThis.dispatchEvent = send; }
});
