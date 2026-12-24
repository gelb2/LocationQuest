// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
import * as THREE from 'three';

/**
 * 로딩에서 셰이더를 미리 엮는다. 지도는 화면이 아니라 필름의 그림에 그리므로 그 대상을 걸어 두고 엮어야 그릴 때와 같은 셰이더가 나온다.
 * 장면의 빛과 하늘 반사 그림도 셰이더를 가르므로 map.js가 빛을 먼저 맞춘 뒤 부른다.
 */
export async function weaveFor(renderer, target, object, scene) {
  if (!renderer.compileAsync) return;
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  let weaving;
  try { weaving = renderer.compileAsync(object, new THREE.PerspectiveCamera(57, 1, .8, 9500), scene); } finally { renderer.setRenderTarget(before); }
  await weaving;
}
