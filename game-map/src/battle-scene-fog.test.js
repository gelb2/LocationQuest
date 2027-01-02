// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.location ??= { search: '?battle' };
globalThis.document ??= { createElement: () => ({ getContext: () => ({}), style: {} }), getElementById: () => null, querySelector: () => null };
const { scene } = await import('./battle/scene.js'), { Color } = await import('./render/three.js');

test('전투 장면의 안개는 three 의 Fog 이고 16진수 색을 전투의 선형 값으로 읽는다', () => {
  assert.equal(scene.fog.isFog, true);
  assert.ok(scene.fog.color instanceof Color);
  assert.equal(scene.fog.color.clone().setHex(0x6f8398).r, 0x6f / 255);
});
