import assert from 'node:assert/strict';
import test from 'node:test';
import { callClaude } from './claude.mjs';

test('기본 실행은 슬롯을 잡거나 Claude를 실행하기 전에 멈춘다', async () => {
  const old = process.env.LQ_FACTORY_ALLOW_CLAUDE;
  try {
    delete process.env.LQ_FACTORY_ALLOW_CLAUDE;
    await assert.rejects(callClaude({}), { kind: 'disabled' });
  } finally {
    if (old !== undefined) process.env.LQ_FACTORY_ALLOW_CLAUDE = old;
  }
});
