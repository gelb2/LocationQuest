// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 서울 지도 원래의 세계 좌표에서 먼 벽의 삼각형을 검사한다. 거리 판정에 쓰는 면만 뒤로 보낸다.
import assert from 'node:assert/strict';
import { Frustum } from 'three';

function indexOf(mesh, area) {
  assert.ok(mesh.intersectsFrustum(area));
  const g = mesh.geometry;
  return g.index.array.slice(0, g.drawRange.count);
}

export function distance(mesh, area) {
  assert.ok(mesh, '같은 재질의 벽을 함께 그리는 메쉬');
  const near = indexOf(mesh, area), farArea = new Frustum().copy(area);
  farArea.planes[5].constant += 10000;
  const far = indexOf(mesh, farArea);
  assert.equal(near.length % 12, 0);
  assert.equal(far.length, near.length * .75);
  assert.deepEqual(indexOf(mesh, area), near, '다시 다가가면 원래 삼각형을 돌려준다');
  const attributes = mesh.geometry.attributes;
  const { position, uv, rim } = attributes;
  let gap = 0, pattern = 0, edge = 0;
  for (let i = 0, j = 0; i < near.length; i += 12, j += 9) {
    // 원래 네 삼각형과 먼 세 삼각형은 윗선 세 점과 양쪽 아래 점이 같다.
    const left = near[i], mid = near[i + 5], right = near[i + 11];
    assert.deepEqual([...far.subarray(j, j + 9)], [left, near[i + 1], near[i + 2], left, near[i + 2], right, right, near[i + 2], near[i + 8]]);
    // 빠진 점은 두 아래 점을 잇는 선분에 놓여야 한다. 선분 위에 투영한 자리에서 창·모서리도 선형 보간한다.
    const dx = position.getX(right) - position.getX(left), dz = position.getZ(right) - position.getZ(left);
    const mx = position.getX(mid) - position.getX(left), mz = position.getZ(mid) - position.getZ(left);
    const ratio = (mx * dx + mz * dz) / (dx * dx + dz * dz);
    assert.ok(ratio > 0 && ratio < 1);
    const error = (attr, c) => {
      const read = n => attr.array[n * attr.itemSize + c];
      return Math.abs(read(mid) - read(left) - ratio * (read(right) - read(left)));
    };
    gap = Math.max(gap, Math.hypot(error(position, 0), error(position, 1), error(position, 2)));
    pattern = Math.max(pattern, error(uv, 0), error(uv, 1));
    edge = Math.max(edge, error(rim, 0), error(rim, 1), error(rim, 2));
    for (const key of ['normal', 'skin', 'tint', 'trim', 'coverOwner']) {
      const a = attributes[key];
      for (let c = 0; c < a.itemSize; c++) assert.equal(error(a, c), 0, key);
    }
  }
  assert.ok(gap < .001 && edge < .001 && pattern < .0001, '벽 하단과 모서리 1mm, UV 0.0001 이내');
  return [near.length / 12, near.length / 3, far.length / 3, gap * 1000, edge * 1000, pattern];
}
