import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Node runs this test without Next.js module aliases or the server-only package.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === 'server-only') return { url: 'data:text/javascript,export%20{}', shortCircuit: true };
    if (name === '@/shared/server/host.mjs') return next(new URL('../../../shared/server/host.mjs', import.meta.url).href, context);
    if (name === './sources.json') return { ...next(name, context), importAttributes: { type: 'json' } };
    return next(name, context);
  },
});
const previousHost = process.env.LQ_HOST;
process.env.LQ_HOST = 'cloudflare';
const { districtStatus } = await import('./status.server.ts').finally(() => {
  hooks.deregister();
  if (previousHost === undefined) delete process.env.LQ_HOST;
  else process.env.LQ_HOST = previousHost;
});

const legacy = {
  ran: '2026-12-29T19:30:00Z', received: '2026-12-30', asked: 2, events: 3, places: 4,
  translated: { calls: 0, texts: 0, left: 0 }, districts: { jongno: 3 },
  sources: { 'jongno-fac': { open: 3, fresh: '2026-12-29', checked: '2026-12-30', failed: 'HTTP 404' } },
  problems: ['jongno-fac: HTTP 404', '검색 정보: 제목 없음'],
};

function useStatusFile(t, record) {
  const key = Symbol.for('__cloudflare-context__');
  globalThis[key] = { env: { MAPS: { async get(path) {
    assert.equal(path, 'districts/status.json');
    return new Response(JSON.stringify(record));
  } } } };
  t.after(() => { delete globalThis[key]; });
}

test('번역 사용량과 출처별 실패를 읽는다', async t => {
  const ai = { day: '2026-12-30', calls: 2, inputTokens: 240, outputTokens: 30, totalTokens: 270, costUsd: 0.00025, model: 'gemini-3.5-flash-lite' };
  useStatusFile(t, {
    ...legacy, ai,
    sources: {
      ...legacy.sources,
      'OA-15486': { name: '서울시 문화행사 정보', checked: '2026-12-30', failed: '목록이 비었음', open: 0 },
      hangang: { name: '서울특별시 미래한강본부', problems: ['상세 HTTP 500'], open: 2 },
    },
    problems: [...legacy.problems, 'OA-15486: 목록이 비었음', '한강 행사 상세 HTTP 500'],
  });
  const status = await districtStatus();
  assert.deepEqual(status.ai, ai);
  assert.deepEqual(status.sourceFailures.map(({ id, name, messages }) => [id, name, messages]), [
    ['jongno-fac', '종로문화재단', ['HTTP 404']],
    ['OA-15486', '서울시 문화행사 정보', ['목록이 비었음']],
    ['hangang', '서울특별시 미래한강본부', ['상세 HTTP 500']],
  ]);
  assert.deepEqual(status.problems, ['검색 정보: 제목 없음']);
});

test('이전 상태 파일에 ai가 없어도 자치구와 실패 기록을 읽는다', async t => {
  useStatusFile(t, legacy);
  const status = await districtStatus();
  assert.equal(status.ai, null);
  assert.equal(status.rows.find(row => row.id === 'jongno').events, 3);
  assert.deepEqual(status.sourceFailures, [{
    id: 'jongno-fac', name: '종로문화재단', fresh: '2026-12-29', checked: '2026-12-30', messages: ['HTTP 404'],
  }]);
});
