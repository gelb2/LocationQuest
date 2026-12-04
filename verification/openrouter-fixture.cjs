// The disposable Next server loads this after the loopback egress guard.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { appendFileSync } = require('node:fs');
const originalFetch = globalThis.fetch;

globalThis.fetch = async function (url, options) {
  if (typeof url !== 'string' || !url.startsWith('https://openrouter.ai/')) {
    return originalFetch.apply(this, arguments);
  }
  assert.equal(options.redirect, 'error');
  assert.equal(options.cache, 'no-store');
  assert(options.signal instanceof AbortSignal);

  const log = process.env.LOCATIONQUEST_TEST_GUIDE_LOG;
  if (url === 'https://openrouter.ai/api/v1/auth/keys') {
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, undefined);
    const { code, code_verifier, code_challenge_method } = JSON.parse(options.body);
    assert.equal(code_challenge_method, 'S256');
    const [kind, challenge] = code.split('.');
    assert.match(kind, /^fixture-[a-z-]+$/u);
    assert.equal(createHash('sha256').update(code_verifier).digest('base64url'), challenge);
    appendFileSync(log, 'exchange\n');
    return Response.json({ key: 'sk-or-v1-' + kind });
  }
  const key = options.headers.Authorization;
  assert.match(key, /^Bearer sk-or-v1-fixture-/u);
  if (url === 'https://openrouter.ai/api/v1/key') {
    appendFileSync(log, 'key\n');
    if (key.endsWith('-invalid')) return Response.json({}, { status: 401 });
    return Response.json({ data: {
      limit: key.endsWith('-unlimited') ? null : 0.10,
      expires_at: key.endsWith('-long') ? null : new Date(Date.now() + 3_500_000).toISOString(),
      limit_remaining: key.endsWith('-spent') ? 0 : 0.09,
      is_management_key: key.endsWith('-admin'),
      is_provisioning_key: false,
    } });
  }
  assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(options.method, 'POST');
  const request = JSON.parse(options.body);
  assert.deepEqual(Object.keys(request).sort(), ['max_completion_tokens', 'messages', 'model', 'provider', 'stream']);
  assert.equal(request.model, 'fixture/model');
  assert.equal(request.max_completion_tokens, 240);
  assert.equal(request.stream, false);
  assert.deepEqual(request.provider, { data_collection: 'deny', allow_fallbacks: false, require_parameters: true });
  assert.equal(request.messages.length, 2);
  assert.equal(request.messages[0].role, 'system');
  assert.deepEqual(request.messages[1], { role: 'user', content: '공원 입구 표지판 전체를 찍으세요.' });
  appendFileSync(log, 'chat\n');
  if (key.endsWith('-busy')) return Response.json({ error: { message: key } }, { status: 429 });
  if (key.endsWith('-empty')) return Response.json({ choices: [] });
  return Response.json({ choices: [{ message: { content: '공원 입구에서 표지판 전체가 나오도록 찍으세요.' } }] });
};
