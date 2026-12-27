// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 화면에 처음 나올 묶음의 모형을 미리 만든다.
import { build, drawnMaterials } from './models.js';

/** 전투의 카메라가 전차에서 물러나는 거리에, 다음 조각이 준비될 때까지 달리는 거리를 더한 값이다. */
const away = 64;

/** `moved` 는 다음 갱신에서 묶음을 다시 채우게 한다. */
export function crowdWarming(crowds, moved) {
  /** 이 자리 둘레에서 한 번이라도 그릴 묶음의 모형을 만든다. 거리 단계는 아직 정하지 않는다. */
  function* around(x, z, spare) {
    for (const { mesh, matrices, total, first: { metres: to } } of crowds) {
      if (!mesh.userData.make) continue;
      let made;
      for (let i = 0; i < total && !made; i++) {
        if (!matrices[i * 16 + 15] || Math.hypot(matrices[i * 16 + 12] - x, matrices[i * 16 + 14] - z) >= to + spare + (mesh.userData.wide ?? 0)) continue;
        build(mesh);
        // 하강 중에는 빈 형상과 같이 보이지 않아야 한다. 첫 갱신에서 실제 수를 채운다.
        mesh.count = 0;
        moved();
        made = mesh;
      }
      yield made;
    }
  }
  function* prepareBattle(x, z) {
    yield* around(x, z, away);
    // 첫 자리에서 보이지 않는 재질도 묶음 하나는 만들어 로딩 화면 뒤에서 셰이더를 준비한다.
    for (let i = crowds.length - 1; i >= 0; i--) {
      const { mesh } = crowds[i];
      if (!mesh.userData.make || drawnMaterials.has(mesh.material)) continue;
      build(mesh);
      mesh.count = 0;
      yield mesh;
    }
  }
  // 탐색으로 돌아간 첫 그림에서 고를 묶음을 미리 만든다. 빈 형상은 셰이더가 달라 준비해도 쓰지 못한다.
  function* prepareExplore(x, z) { for (const mesh of around(x, z, 0)) if (mesh) yield mesh; }
  return { prepareBattle, prepareExplore };
}
