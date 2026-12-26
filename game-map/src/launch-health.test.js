// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { battleReadyAt, brokenShader } from '../../verification/launch-health.mjs';

test('셰이더가 엮이지 않은 말은 오류로도 주의로도 잡는다', () => {
  assert.ok(brokenShader('Error: 지도 3D 재질을 컴파일할 수 없습니다.'));
  assert.ok(brokenShader('[.WebGL-0x1]GL_INVALID_OPERATION: useProgram: program not valid'));
  assert.ok(!brokenShader('THREE.Clock is deprecated'));
});

test('막이 걷히기 전에 끝난 전투 준비만 센다', t => {
  t.after(() => performance.clearMarks('전투 첫 그림 준비'));
  assert.equal(battleReadyAt(), 0, '준비하다 멈추면 표시가 없다');
  performance.mark('전투 첫 그림 준비', { startTime: 900 });
  assert.equal(battleReadyAt(500), 0, '막이 걷힌 뒤에 끝났다');
  assert.equal(battleReadyAt(1000), 900);
});
