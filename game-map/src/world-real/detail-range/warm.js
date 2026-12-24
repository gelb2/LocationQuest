// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 화면에 처음 나올 묶음의 모형을 미리 만든다.
import { nearLevel } from '../lod.js';
import { build, drawnMaterials } from './models.js';
import { detailReach as reach } from './names.js';

/** `moved` 는 다음 갱신에서 묶음을 다시 채우게 한다. */
export function crowdWarming(crowds, moved) {
  // 첫 전투 그림에서 fill이 고를 묶음만 미리 만든다. 거리 단계의 시계는 갱신하지 않는다.
  function* prepareBattle(x, z) {
    for (const { mesh, matrices, lods, near, limit, total } of crowds) {
      if (!mesh.userData.make || !lods) continue;
      let made;
      for (let i = 0; i < total; i++) {
        if (!matrices[i * 16 + 15]) continue;
        const away = Math.hypot(matrices[i * 16 + 12] - x, matrices[i * 16 + 14] - z);
        const lod = lods[i];
        if (near !== nearLevel(lod.near, away, lod.edge) || !near && away >= limit) continue;
        build(mesh);
        // 하강 중에는 빈 형상과 같이 보이지 않아야 한다. 첫 갱신에서 실제 수를 채운다.
        mesh.count = 0;
        moved();
        made = mesh;
        break;
      }
      yield made;
    }
    // 첫 자리에서 보이지 않는 재질도 묶음 하나는 만들어 로딩 화면 뒤에서 셰이더를 준비한다.
    for (let i = crowds.length - 1; i >= 0; i--) {
      const { mesh, lods } = crowds[i];
      if (!mesh.userData.make || !lods || drawnMaterials.has(mesh.material)) continue;
      build(mesh);
      mesh.count = 0;
      yield mesh;
    }
  }

  // 탐색으로 돌아간 첫 그림에서 fill이 고를 묶음을 미리 만든다. 빈 형상은 셰이더가 달라 준비해도 쓰지 못한다.
  function* prepareExplore(x, z) {
    for (const { mesh, matrices, total } of crowds) {
      if (!mesh.userData.make) continue;
      const [from, to] = mesh.userData.range ?? [0, reach], end = to > 1000 ? to : Math.min(to, reach);
      for (let i = 0; i < total; i++) {
        if (!matrices[i * 16 + 15]) continue;
        const away = Math.hypot(matrices[i * 16 + 12] - x, matrices[i * 16 + 14] - z);
        if (away < from || away >= end) continue;
        build(mesh);
        yield mesh;
        break;
      }
    }
  }
  return { prepareBattle, prepareExplore };
}
