// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';

/** 쓰고 있는 지도의 깊이에 새 칸만 덧붙인다. 깊이는 가까운 값만 남으므로 나중에 그려도 처음부터 함께 그린 것과 같다.
 * three.js 의 그림자 패스는 타깃을 건 뒤 지우고, 그다음 물체를 고를 시야를 묻는다. 지울 때는 넓이가 0인 가위를 켜 두어 앞의 깊이를 남기고, 시야를 묻는 때에 가위를 끈다.
 * 카메라, 깊이 재질, `bias` 는 해의 그림자의 것을 그대로 쓴다. `draw` 는 three.js 의 그림자 패스다. */
export function shadowAppender(renderer, scene, sun, draw) {
  const { shadowMap, state } = renderer, { shadow } = sun, root = new THREE.Group(), { children } = root;
  const own = Object.create(shadow, {
    map: { value: null, writable: true }, needsUpdate: { value: false, writable: true },
    updateMatrices: { value() {} },
    getFrustum: { value() { state.setScissorTest(false); return shadow.getFrustum(); } },
  }), lamps = [{ shadow: own }], scissor = new THREE.Vector4();
  /** 장면에 서 있는가. 떼어 낸 조각과 꺼 둔 조각의 메시는 그리지 않는다. */
  function stands(mesh) {
    for (let each = mesh.parent; each; each = each.parent) { if (!each.visible) return false; if (each === scene) return true; }
    return false;
  }
  /** `onto` 에 `eye` 의 마지막 눈이 새로 들인 칸을 그린다. 메시의 부모는 바꾸지 않고 목록만 넘긴다. 그릴 메시가 있었으면 참이다.
   * 실패하면 더한 눈을 물린다. 그리다 만 칸이 깊이에 남았을 수 있어 다음 장에 지도를 통째로 다시 그리게 한다. */
  return (onto, eye, camera) => {
    const { room } = eye, { autoUpdate } = shadowMap, { scissorTest } = onto;
    let count = 0, done = false;
    for (let i = 0; i < eye.meshes.length; i++) if (stands(eye.meshes[i])) children[count++] = eye.meshes[i];
    children.length = count;
    eye.room = Infinity;
    if (!count) return false;
    own.map = onto;
    scissor.copy(onto.scissor);
    onto.scissor.set(0, 0, 0, 0); onto.scissorTest = true;
    eye.adding = true;
    // `needsUpdate` 는 지도를 통째로 그리라는 부탁이라 켜지 않는다.
    shadowMap.autoUpdate = true;
    try { draw.call(shadowMap, lamps, root, camera); done = true; }
    finally {
      shadowMap.autoUpdate = autoUpdate;
      eye.adding = false;
      onto.scissor.copy(scissor); onto.scissorTest = scissorTest;
      own.map = null; children.length = 0;
      if (!done) { eye.count--; eye.room = room; shadowMap.needsUpdate = true; }
    }
    return true;
  };
}
