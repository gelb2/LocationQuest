// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 묶음의 모형을 처음 쓸 때 만든다. 한꺼번에 만들면 멈추므로 줄을 세워 하나씩 만든다.

// 한 번이라도 실제 형상을 받은 재질. 전투 도중에 처음 쓰면 셰이더를 엮느라 16ms가 걸린다.
export const drawnMaterials = new WeakSet();

/** 묶음의 빈 형상을 실제 형상으로 바꾼다. */
export function build(mesh) {
  const { make } = mesh.userData;
  if (!make) return;
  const placeholder = mesh.geometry, geometry = make(), { solids } = geometry.userData;
  if (solids) mesh.userData.far.impostor.push(...solids);
  const coverage = placeholder.attributes.lodDither;
  if (coverage) {
    geometry.setAttribute('lodDither', coverage);
    placeholder.deleteAttribute('lodDither');
  }
  geometry.boundingSphere ?? geometry.computeBoundingSphere();
  mesh.geometry = geometry;
  drawnMaterials.add(mesh.material);
  mesh.userData.make = undefined;
  placeholder.dispose();
}

/** 만들 차례를 기다리는 묶음들. */
export function modelQueue() {
  let coming = [];
  return {
    /** 전투 중에 처음 쓰는 묶음을 줄 끝에 세운다. */
    late(mesh) { if (!coming.some(each => each.mesh === mesh)) coming.push({ mesh, late: true }); },
    /** 줄을 `list` 로 바꾼다. */
    replace(list) { coming = list; },
    /** 하나를 만든다. 늦게 세운 것까지 다 만들었으면 참. */
    next() {
      if (!coming.length) return false;
      const { mesh, late } = coming.shift();
      build(mesh);
      return Boolean(late && !coming.length);
    },
  };
}
