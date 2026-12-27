// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 묶음 하나에서 지금 거리에 드는 것만 앞자리에 채운다.
import { touch } from '../picture-size.js';
import { build } from './models.js';
import { detailReach as reach } from './names.js';

const posts = new Set(['Utility poles', 'Street posts', 'Street lamps', 'Signal light', 'Street boxes', 'Car paint']);

export function crowdFiller({ queue, sightline, carRadius }) {
  return function fill(crowd, eye, all, fighting) {
    const { mesh, matrices, colors, total, coverage, near, limit, lods } = crowd;
    // From above, the simple model is enough even for objects close to the centre.
    const [from, to] = mesh.userData.range ?? [0, reach];
    const placed = mesh.instanceMatrix.array;
    mesh.frustumCulled = Boolean(fighting && crowd.steady);
    let count = 0;
    for (let i = 0; i < total && !(all && to < 200); i++) {
      if (matrices[i * 16 + 15] === 0) continue;
      const away = Math.hypot(matrices[i * 16 + 12] - eye.x, matrices[i * 16 + 14] - eye.z);
      const dither = fighting && lods, blend = dither ? lods[i].fade : 0;
      if (dither ? (near ? blend <= 0 : blend >= 1 || away >= limit)
        // 1km 넘게 보이는 명소는 위에서 본 지도의 어디에나 선다.
        : all ? to <= 1000 && away >= reach
          : away < from || away >= (to > 1000 ? to : Math.min(to, reach))
          || (!fighting && sightline.on && posts.has(mesh.name) && sightline.blocks(matrices[i * 16 + 12], matrices[i * 16 + 14], mesh.name === 'Car paint' ? carRadius : 0))) continue;
      if (coverage) coverage.array[count] = dither ? (near ? 1 + blend : -1 - blend) : 0;
      for (let k = 0; k < 16; k++) placed[count * 16 + k] = matrices[i * 16 + k];
      if (colors) for (let k = 0; k < 3; k++) mesh.instanceColor.array[count * 3 + k] = colors[i * 3 + k];
      count++;
    }
    if (count && fighting && mesh.userData.make) {
      queue.late(mesh);
      count = 0;
      crowd.stale = true;
    }
    crowd.drawn = count;
    // Keep slots while the tank crosses the range band. Empty slots are clipped beyond the map.
    if (fighting && !touch) {
      const ceiling = Math.min(total, Math.ceil(count / 8) * 8);
      mesh.count = Math.max(crowd.slots ?? 0, ceiling);
      crowd.slots = mesh.count;
      for (let i = count; i < mesh.count; i++) placed[i * 16 + 12] = 1e7;
    } else {
      crowd.slots = 0;
      mesh.count = count;
    }
    if (count) build(mesh);
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) mesh.instanceColor.needsUpdate = true;
    if (coverage) coverage.needsUpdate = true;
  };
}
