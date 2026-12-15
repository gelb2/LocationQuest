// 정본: [남산 운동장](../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-운동장)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { fieldGeometry, namsanFields } from './world-real/namsan-fields.js';

test('남산 남서쪽 운동장 다섯 곳만 원본 경계를 쓴다', () => {
  const root = new URL('../public/cities/seoul/tiles/-13_1/', import.meta.url);
  const file = readdirSync(root).find(name => name.startsWith('surface-'));
  const { green } = JSON.parse(gunzipSync(readFileSync(new URL(file, root)))).data;
  const fields = namsanFields(green);
  assert.deepEqual(fields.map(item => item.id).sort(), [364000308, 364000309, 364000310, 364000312, 985859844].map(id => `osm/way/${id}:0`));
  assert.ok(fields.every(item => green.includes(item)));
});

test('운동장은 경사면 높이를 보존하고 버퍼의 이전 타일은 제외한다', () => {
  const ground = new THREE.BufferGeometry();
  const vertices = [0, 1, 0, 0, 3, 10, 10, 2, 0, 20, 0, 0, 30, 0, 10, 20, 0, 10];
  ground.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  ground.setIndex([0, 1, 2, 3, 4, 5, 2, 1, 0]);
  ground.setDrawRange(0, 6);
  const result = fieldGeometry(ground, 0, 0, 10);
  assert.deepEqual([...result.attributes.position.array], vertices.slice(0, 9));
  assert.deepEqual([...result.attributes.uv.array], [0, 1, 0, 0, 1, 1]);
});
