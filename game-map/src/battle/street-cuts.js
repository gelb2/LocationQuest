// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 조각에 합쳐진 것에서 부딪친 부분만 덜어 낸다: 심은 나무와 시설의 인스턴스, 전선, 난간과 담장의 삼각형.
import * as THREE from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { readable } from '../gpu-arrays.js';

const thin = new Set(['Viaduct rails', 'Street signs', 'Street walls']), noOp = () => {}, cell = 4;

export function streetCuts() {
  const buffers = new ReusePool(2, () => ({ matrix: new Float32Array(16), color: new Float32Array(3), tint: new THREE.Color(), receive: null }));
  function take(source, method, test, bounds, receive = noOp) {
    if (!source) return;
    const buffer = buffers.dequeue();
    buffer.receive = receive;
    try { source[method](test, bounds, buffer); }
    finally { buffer.receive = null; buffers.release(buffer); }
  }
  /** 나중에 누를 수 있게 난간의 정점 배열을 남긴다. */
  const know = mesh => { if (mesh.geometry?.attributes.position && thin.has(mesh.name)) mesh.geometry.userData.kept = true; };
  /** 전신주가 쓰러지면 그 전신주에 걸린 전선을 걷는다. */
  function cutWires(tile, hit, group = tile.group) {
    group.traverse(({ geometry }) => {
      for (const run of geometry?.userData.runs ?? []) {
        if (run.cut || !run.ends.some(([a, b]) => hit(a, b))) continue;
        run.cut = true;
        const at = geometry.attributes.position;
        if (!at.array) continue;
        at.array.fill(0, run.start * 3, (run.start + run.count) * 3);
        at.addUpdateRange(run.start * 3, run.count * 3);
        at.needsUpdate = true;
      }
    });
  }
  /** 육교의 난간·담장·표지판의 삼각형 가운데 궤도에 닿은 것을 땅에 눌러 붙인다. */
  const grids = new WeakMap(), seen = new Set();
  function flatten(tile, x, z, reach, hit, y, group = tile.group) {
    seen.clear();
    group.traverse(mesh => {
      const { geometry } = mesh, at = geometry?.attributes.position;
      if (!thin.has(mesh.name) || !readable(at) || seen.has(at) || !geometry.userData.kept) return;
      seen.add(at);
      let grid = grids.get(at);
      if (!grid) {
        grids.set(at, grid = new Map());
        for (let i = 0; i < at.count; i += 3) { const key = Math.floor(at.array[i * 3] / cell) * 4096 + Math.floor(at.array[i * 3 + 2] / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(i); }
      }
      const n = Math.ceil(reach / cell);
      for (let u = -n; u <= n; u++) for (let v = -n; v <= n; v++) {
        const key = (Math.floor(x / cell) + u) * 4096 + Math.floor(z / cell) + v, list = grid.get(key);
        if (!list?.length) continue;
        let left = 0;
        for (const i of list) {
          const px = at.array[i * 3], pz = at.array[i * 3 + 2];
          const land = tile.roadAt(px, pz), raised = y - land > 3, high = at.array[i * 3 + 1] - (raised ? y : land);
          // 상판 위의 전차는 상판에 선 것만, 땅 위의 전차는 땅에 선 것만 누른다.
          if (!hit(px, pz) || y !== undefined && (high < -1 || high > 8)) { list[left++] = i; continue; }
          for (let k = 0; k < 3; k++) { const a = (i + k) * 3, floor = raised ? y : tile.roadAt(at.array[a], at.array[a + 2]); at.array[a + 1] = floor + .03 + Math.min(.12, Math.max(0, at.array[a + 1] - floor) * .08); }
          at.addUpdateRange(i * 3, 9);
          at.onBlank?.(i * 3, 9, true);
        }
        if (left !== list.length) { list.length = left; at.needsUpdate = true; }
      }
    });
    seen.clear();
  }
  return { take, know, cutWires, flatten, counts: () => buffers.counts() };
}
