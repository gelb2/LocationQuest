// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runPart } from './run.mjs';

const small = {
  keep: ['-12_-1'],
  load: { foes: 3, wrecks: 4, escorts: 4, houses: 4 },
  lapSeconds: 3,
  aways: [9, 90],
  turns: [0],
};

test('작은 전투도 그리는 판의 화소 크기로 렌더 타깃을 맞춘다', async () => {
  for (const [device, size] of [['phone', [1440, 663]], ['desktop', [1920, 1080]]]) {
    const { view } = await runPart({ device, part: 'lap', more: small });
    assert.deepEqual(view.pictureSize, size, device);
  }
});
