// 정본: [가려진 면을 칠하지 않는다](../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 물 칸이 있는 조각의 땅은 메시 둘이 도형 하나를 나눠 쓴다. 조각이 떠나면 둘 다 떼고 도형은 한 번만 지운다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { groundIn } from './world-real/shell-geometry.js';
import { at, openWorld } from '../../verification/tile-world/world.mjs';

const module = new URL('./world-real/tile-world.js', import.meta.url).href;

test('물 칸이 있는 조각이 떠나면 두 메시를 떼고 도형은 한 번 지운다', async () => {
  const laid = [];
  const map = await openWorld(module, { battle: true, land: {
    shapes: id => ({ shells: [], cars: [], groundSpans: { count: 0, start: [], sizes: [], boxes: [], wet: new Uint8Array(0), hasWet: id !== '6_6' },
      ground: { position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6), color: new Float32Array(9), index: new Uint16Array(3) } }),
    groundIn(slot, arrays, spans) {
      const mesh = groundIn(slot, arrays, spans), one = { meshes: [mesh, slot.groundWetMesh].filter(Boolean), wet: spans.hasWet, gone: 0 };
      mesh.geometry.addEventListener('dispose', () => { one.gone++; one.left = one.meshes.every(each => !each.parent); });
      laid.push(one);
      return mesh;
    },
  } });
  const drive = async (x, frames) => { for (let i = 0; i < frames; i++) { const target = at(x, 6); map.look(target); await map.frame(target); await map.answerAll(); } };
  await drive(6, 60);
  const first = [...laid];
  assert.ok(first.some(({ wet }) => wet) && first.some(({ wet }) => !wet));
  for (const { meshes, wet, gone } of first) {
    assert.deepEqual([meshes.length, gone], [wet ? 2 : 1, 0]);
    assert.ok(meshes[0].parent && meshes.every(({ parent }) => parent === meshes[0].parent), '두 메시가 같은 묶음에 붙는다');
  }
  await drive(12, 200);
  const away = first.filter(({ gone }) => gone);
  assert.ok(away.some(({ wet }) => wet), '멀어진 조각이 자리를 내준다');
  assert.ok(away.every(({ gone, left }) => gone === 1 && left), '떼고 나서 한 번 지운다');
  await map.close({ note: false });
  assert.ok(laid.every(({ gone }) => gone === 1), '지도를 닫을 때도 도형마다 한 번이다');
  assert.deepEqual([...new Set(map.take().filter(line => line.startsWith('오류')))], []);
});
