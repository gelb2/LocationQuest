// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md) · [원본 품질 보존]
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, DataUtils, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import { drain } from './world-real/steps.js';
import { packGroupSteps } from './world-real/part-spans.js';

test('Building part walls(Parts wall) 큰 UV(|uv| ~ 140)가 packGroupSteps에서 0.125 이상 뭉개지지 않는다', () => {
  // 실제 서울 타일 -9_-10(u=-139.873) · -10_7(v=134.625)에서 확인된 반복 타일링 UV 범위.
  // facadeMaterial은 RepeatWrapping facadeColor/facadeData와 grimeMap(fMetres = vTile * facadeTileSize)을 직접 샘플링하므로
  // Float16 양자화 시 최대 0.125(12.5% 타일 이동, ~64 texels @ 512px) 및 dFdx(vTile) 법선 왜곡이 발생한다.
  const geometry = new BoxGeometry(2, 2, 2).toNonIndexed();
  const count = geometry.attributes.position.count;
  const srcUv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    srcUv[i * 2] = i % 2 ? -139.87346 : 130.23511;
    srcUv[i * 2 + 1] = i % 3 ? 134.62497 : -114.18429;
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(srcUv.slice(), 2));

  const group = new Group();
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ name: 'Building part walls' }));
  mesh.name = 'Parts wall uv-precision';
  group.add(mesh);

  drain(packGroupSteps(group));
  const packedUv = group.children[0].geometry.attributes.uv;
  let maxErr = 0;
  for (let i = 0; i < count * 2; i++) {
    const got = packedUv.getComponent(Math.floor(i / 2), i % 2);
    const decoded = packedUv.isFloat16BufferAttribute ? DataUtils.fromHalfFloat(got) : got;
    maxErr = Math.max(maxErr, Math.abs(decoded - srcUv[i]));
  }
  assert.ok(maxErr < 0.005, `Building part walls UV 오차가 너무 큼: ${maxErr}`);
});
