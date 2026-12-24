// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import * as THREE from 'three';

/** 지금까지 만든 셰이더의 마지막 번호. */
export function lastProgram(renderer) {
  let last = -1;
  for (const { id } of renderer.info.programs) if (id > last) last = id;
  return last;
}

/** `after`보다 나중에 만든 셰이더가 모두 엮일 때까지 기다린다. three.js의 compileAsync는 재질에 마지막으로 붙은 하나만 기다려서, 같은 재질을 다른 도형으로 엮은 앞의 것은 그릴 때 멈춘다. */
export function programsReady(renderer, after, stopped = () => false) {
  return new Promise((resolve, reject) => {
    (function check() {
      try {
        if (stopped() || renderer.info.programs.every(program => program.id <= after || program.isReady())) resolve();
        else setTimeout(check, 10);
      } catch (error) { reject(error); }
    })();
  });
}

/** 거리에 들 때 모형을 만드는 소품은 그때까지 도형이 비어 있다. 빈 도형으로 준비하면 쓰지 않는 셰이더가 나온다. 재질 이름마다 실제 모형의 첫 삼각형만 떼어 대신 그린다. `shapes`는 이름과 모형을 만드는 함수의 쌍이다. */
export function standIns(shapes) {
  const kept = new Map(shapes.map(([name, make]) => {
    const model = make(), geometry = new THREE.BufferGeometry();
    for (const [key, { array, itemSize, normalized }] of Object.entries(model.attributes)) geometry.setAttribute(key, new THREE.BufferAttribute(array.slice(0, 3 * itemSize), itemSize, normalized));
    geometry.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    geometry.boundingSphere = new THREE.Sphere();
    model.dispose();
    return [name, geometry];
  }));
  return {
    /** 모형을 아직 만들지 않은 소품이면 대신 그릴 도형을 준다. */
    of: mesh => mesh.userData.make && !mesh.geometry.attributes.position ? kept.get(mesh.material.name) : undefined,
    dispose() { for (const geometry of kept.values()) geometry.dispose(); kept.clear(); },
  };
}
