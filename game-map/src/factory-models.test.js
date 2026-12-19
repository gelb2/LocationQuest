// 정본: [3D 에셋 생성·적층·조립](../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { buildLibrary, partsModel } from './world-real/factory/index.js';
import { models } from './world-real/factory/models/index.js';

const lib = buildLibrary({ size: 16 }), folder = new URL('../tools/factory/models/json/', import.meta.url), outlines = [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]];
for (const file of readdirSync(folder)) test(`전용 모형 ${file}은 한도 안의 올바른 메시를 낸다`, () => {
  const json = JSON.parse(readFileSync(new URL(file, folder))), near = partsModel(json, { outlines, lib }), far = partsModel(json, { outlines, lib, fine: false });
  assert.ok(near.triangles <= 60000, `삼각형 ${near.triangles}`);
  assert.ok(far.triangles <= near.triangles / 5, `먼 모형 삼각형 ${far.triangles}`);
  for (const made of [near, far]) for (const geometry of [made.wall, made.parts]) {
    const at = geometry.attributes.position.array, index = geometry.index.array, slot = geometry.attributes.slot?.array;
    assert.ok(at.every(Number.isFinite) && (!slot || slot.every(Number.isFinite)));
    let flat = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => index[i + k] * 3), u = [0, 1, 2].map(k => at[b + k] - at[a + k]), v = [0, 1, 2].map(k => at[c + k] - at[a + k]);
      if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-7) flat++;
    }
    assert.equal(flat, 0, '넓이가 0인 삼각형');
  }
  // 놓는 자리와 방향: 꼭짓점의 평균을 옮긴 값이 회전·이동과 맞는다.
  const { at, turn, id, args } = json.ops[0], mean = geometry => { const p = geometry.attributes.position.array, sum = [0, 0]; for (let i = 0; i < p.length; i += 3) { sum[0] += p[i]; sum[1] += p[i + 2]; } return sum.map(v => v / p.length * 3); };
  const [x, z] = mean(models[id](lib, { fine: false, args }).parts), [mx, mz] = mean(far.parts), c = Math.cos(turn), s = Math.sin(turn);
  assert.ok(Math.hypot(mx - at[0] - x * c - z * s, mz - at[2] + x * s - z * c) < .01);
});
  near.wall.computeBoundingSphere(); still.wall.computeBoundingSphere();
  const { x, z } = still.wall.boundingSphere.center, c = Math.cos(turn), s = Math.sin(turn), moved = far.wall; moved.computeBoundingSphere();
  assert.ok(Math.hypot(moved.boundingSphere.center.x - at[0] - x * c - z * s, moved.boundingSphere.center.z - at[2] + x * s - z * c) < 4);
});
