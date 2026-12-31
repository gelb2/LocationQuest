import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roman } from './roman.mjs';
import { openStore } from './store.mjs';
import { askGemini, defaultModel, orders, redactApiKey, resolveModel, translate, wrong } from './tongues.mjs';

const FAKE_KEY = ['AIza', 'SyTestFakeKey1234567890abcdefghijk'].join('');

function geminiResponse(said, { finishReason = 'STOP', inputTokens = 120, outputTokens = 80, status = 200, headers = {} } = {}) {
  const body = JSON.stringify({
    candidates: [{ finishReason, content: { parts: [{ text: typeof said === 'string' ? said : JSON.stringify(said) }] } }],
    usageMetadata: { promptTokenCount: inputTokens, candidatesTokenCount: outputTokens },
  });
  return new Response(body, { status, headers: { 'content-type': 'application/json', ...headers } });
}

test('일본어 인명과 도로 접미사는 가타카나로 지시하고 그 예시에는 한글을 넣지 않는다', () => {
  const prompt = orders(['en', 'ja', 'de']);
  const japaneseRule = prompt.split('\n').find(line => line.includes('Korean personal names')) ?? '';
  assert.match(japaneseRule, /In Japanese, ALWAYS write Korean personal names in katakana even inside museum or venue names/u);
  assert.match(japaneseRule, /write street suffixes in katakana \(ギル, ロ\)/u);
  assert.match(japaneseRule, /never guess kanji for Korean personal names/u);
  assert.doesNotMatch(japaneseRule, /\p{Script=Hangul}/u);
  assert.match(prompt, /Never leave Hangul in the output/u);
});

test('Gemini 기본 모델은 gemini-3.5-flash-lite다', () => {
  assert.equal(defaultModel, 'gemini-3.5-flash-lite');
});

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

test('시장 이름의 소리를 로마자 표기법과 대조한다', () => {
  assert.deepEqual(['중곡', '신림', '청량리', '공릉', '독립문', '종로', '별내', '한아름', '돌곶이', '왕십리', '답십리', '압구정', '뚝도'].map(roman), ['junggok', 'sillim', 'cheongnyangni', 'gongneung', 'dongnimmun', 'jongno', 'byeollae', 'hanareum', 'dolgoji', 'wangsimni', 'dapsimni', 'apgujeong', 'ttukdo']);
  assert.deepEqual([wrong('중곡제일시장', 'Jungok Jeil Market', 'en'), wrong('중곡제일시장', 'Junggok Jeil Market', 'en'), wrong('돌곶이시장', 'Dolgoji-Markt', 'de'), wrong('목2동시장', 'Mok 2-dong Market', 'en')], ['시장 이름의 소리가 다름', '', '', '']);
});

test('Gemini HTTPS 요청은 x-goog-api-key 헤더만 쓰고 responseSchema·thinkingConfig·redirect:error를 설정한다', async () => {
  const seen = [];
  const fetcher = async (url, init) => {
    seen.push({ url, init, payload: JSON.parse(init.body) });
    const items = JSON.parse(JSON.parse(init.body).contents[0].parts[0].text);
    const wanted = JSON.parse(init.body).generationConfig.responseSchema.items.required;
    return geminiResponse(items.map(() => Object.fromEntries(wanted.map(t => [t, t === 'ja' ? '展示' : 'Show']))));
  };

  const memory = {};
  const res = await translate(['봄 전시'], ['en', 'ja', 'de'], memory, { apiKey: FAKE_KEY, model: 'gemini-2.5-flash', fetcher, sleep: async () => {} });
  assert.equal(res.texts, 1);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
  assert.equal(seen[0].url.includes('key='), false);
  assert.equal(seen[0].url.includes(FAKE_KEY), false);
  assert.equal(seen[0].init.headers['x-goog-api-key'], FAKE_KEY);
  assert.equal(seen[0].init.redirect, 'error');
  assert.equal(seen[0].payload.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(seen[0].payload.generationConfig.responseSchema.items.required, ['en', 'ja', 'de']);
  assert.deepEqual(seen[0].payload.generationConfig.thinkingConfig, { thinkingBudget: 0 });

  // gemini-2.0 모델에는 thinkingConfig를 넣지 않는다.
  await askGemini('["Exhibition"]', 'sys', { wanted: ['de'], model: 'gemini-2.0-flash', apiKey: FAKE_KEY, fetcher, sleep: async () => {} });
  assert.equal('thinkingConfig' in seen[1].payload.generationConfig, false);
  assert.deepEqual(seen[1].payload.generationConfig.responseSchema.items.required, ['de']);
});

test('허용 패턴을 벗어난 Gemini 모델 이름은 거절한다', () => {
  assert.equal(resolveModel('gemini-2.5-flash'), 'gemini-2.5-flash');
  assert.throws(() => resolveModel('gpt-4o'), /허용되지 않은/u);
  assert.throws(() => resolveModel('gemini-2.5-flash?key=abc'), /허용되지 않은/u);
  assert.throws(() => resolveModel('../other'), /허용되지 않은/u);
});

test('일시 오류(429·503)는 Retry-After를 존중해 최대 2회 재시도하고 성공한다', async () => {
  const waits = [];
  let attempt = 0;
  const fetcher = async () => {
    attempt++;
    if (attempt === 1) return new Response('rate limit', { status: 429, headers: { 'retry-after': '45' } });
    if (attempt === 2) return new Response('unavailable', { status: 503 });
    return geminiResponse([{ en: 'Show', de: 'Schau' }]);
  };
  const result = await askGemini('["전시"]', 'sys', {
    wanted: ['en', 'de'],
    apiKey: FAKE_KEY,
    fetcher,
    sleep: async ms => { waits.push(ms); },
  });
  assert.equal(attempt, 3);
  assert.deepEqual(waits, [30_000, 6_000]);
  assert.deepEqual(result.said, [{ en: 'Show', de: 'Schau' }]);
});

test('401·403은 재시도 없이 즉시 실패하고 남은 묶음 호출을 중단하며 API 키를 가린다', async () => {
  const texts = Array.from({ length: 120 }, (_, i) => `전시 ${i}`);
  const logs = [];
  let calls = 0;
  const store = openStore(':memory:');
  try {
    const fetcher = async () => {
      calls++;
      return new Response(`API key not valid: ${FAKE_KEY}`, { status: 403 });
    };
    const memory = {};
    const out = await translate(texts, ['en'], memory, {
      apiKey: FAKE_KEY,
      fetcher,
      aiCalls: store.aiCalls,
      day: '2026-12-30',
      tell: line => logs.push(line),
      sleep: async () => {},
    });
    assert.ok(calls <= 3, `403 즉시 중단이어야 함 (${calls}회)`);
    assert.ok(out.failed >= 1);
    assert.equal(out.texts, 0);
    for (const line of logs) assert.equal(line.includes(FAKE_KEY), false);
    const rows = store.all('SELECT status, http_status, error FROM ai_calls');
    assert.ok(rows.length >= 1);
    assert.equal(rows[0].status, 'auth_error');
    assert.equal(rows[0].http_status, 403);
    assert.equal(rows[0].error.includes(FAKE_KEY), false);
    assert.match(rows[0].error, /\[REDACTED\]/u);
    assert.equal(redactApiKey(`err ${FAKE_KEY}`, '').includes('AIza'), false);
    // ai_calls 덧붙이기 전용 트리거 확인
    assert.throws(() => store.db.exec("UPDATE ai_calls SET status = 'ok'"), /덧붙이기만/u);
    assert.throws(() => store.db.exec('DELETE FROM ai_calls'), /덧붙이기만/u);
  } finally {
    store.close();
  }
});

test('MAX_TOKENS·SAFETY·길이 불일치는 재시도하지 않고 ai_calls에 기록한다', async () => {
  const store = openStore(':memory:');
  try {
    let calls = 0;
    const res1 = await translate(['전시 A'], ['en'], {}, {
      apiKey: FAKE_KEY,
      aiCalls: store.aiCalls,
      day: '2026-12-30',
      fetcher: async () => { calls++; return geminiResponse([{ en: 'A' }], { finishReason: 'MAX_TOKENS', inputTokens: 50, outputTokens: 4096 }); },
      sleep: async () => {},
    });
    assert.equal(calls, 1);
    assert.equal(res1.failed, 1);

    const res2 = await translate(['전시 B', '전시 C'], ['en'], {}, {
      apiKey: FAKE_KEY,
      aiCalls: store.aiCalls,
      day: '2026-12-30',
      fetcher: async () => { calls++; return geminiResponse([{ en: 'Only one' }]); },
      sleep: async () => {},
    });
    assert.equal(calls, 2);
    assert.equal(res2.failed, 1);

    const rows = store.all('SELECT finish_reason, status FROM ai_calls ORDER BY id');
    assert.equal(rows.length, 2);
    assert.equal(rows[0].finish_reason, 'MAX_TOKENS');
    assert.equal(rows[1].status, 'error');
  } finally {
    store.close();
  }
});

test('일일 호출·토큰 상한과 GEMINI_API_KEY 미설정 시 원문을 유지하고 안전하게 건너뛴다', async () => {
  const store = openStore(':memory:');
  try {
    const texts = Array.from({ length: 120 }, (_, i) => `행사 ${i}`);
    let calls = 0;
    const fetcher = async (_url, init) => {
      calls++;
      const list = JSON.parse(JSON.parse(init.body).contents[0].parts[0].text);
      return geminiResponse(list.map(text => ({ en: `Event ${/\d+/u.exec(text)?.[0] ?? ''}` })), { inputTokens: 400, outputTokens: 200 });
    };
    const memory = {};
    const capped = await translate(texts, ['en'], memory, {
      apiKey: FAKE_KEY,
      fetcher,
      aiCalls: store.aiCalls,
      day: '2026-12-30',
      maxDailyCalls: 2,
      maxDailyTokens: 100_000,
      sleep: async () => {},
    });
    assert.equal(calls, 2);
    assert.equal(capped.capped, true);
    assert.equal(capped.texts, 80);
    assert.equal(capped.left, 40);
    assert.equal(store.aiCalls.dailyUsage('2026-12-30').calls, 2);
    assert.equal(store.aiCalls.dailyUsage('2026-12-30').totalTokens, 1200);

    // 토큰 상한 초과 시 추가 호출 없음
    const tokenCapped = await translate(texts, ['en'], memory, {
      apiKey: FAKE_KEY,
      fetcher,
      aiCalls: store.aiCalls,
      day: '2026-12-30',
      maxDailyCalls: 10,
      maxDailyTokens: 1000,
      sleep: async () => {},
    });
    assert.equal(calls, 2);
    assert.equal(tokenCapped.capped, true);

    // API 키 없음
    const skipped = await translate(['새 행사'], ['en'], {}, { apiKey: '', fetcher: async () => { throw new Error('호출되면 안 됨'); } });
    assert.equal(skipped.skipped, 'missing_api_key');
    assert.equal(skipped.calls, 0);
    assert.equal(skipped.left, 1);
  } finally {
    store.close();
  }
});
