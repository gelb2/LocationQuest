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

/** 로딩에서 엮은 셰이더를 지도를 닫을 때까지 붙든다. three.js는 셰이더를 쓰던 마지막 재질을 지울 때 셰이더도 지운다. 조각이 닫혔다가 다시 오면 전투 중에 또 엮는다.
 * 그림도 색도 없는 재질 하나가 모든 셰이더를 쓰는 것으로 세어, 닫힌 조각의 재질과 그림, 배열은 붙들지 않는다. 셰이더 종류마다 한 번만 센다. */
export function programHold(renderer) {
  const keeper = new THREE.MeshBasicMaterial({ name: 'Program hold' }), blank = new THREE.Mesh(new THREE.BufferGeometry(), keeper), { info } = renderer;
  let known = 0;
  return {
    /** 지금까지 엮은 셰이더 가운데 아직 붙들지 않은 것을 붙든다. */
    hold(camera, scene) {
      const kept = () => renderer.properties?.get(keeper).programs;
      // 한 번 엮어야 three.js가 이 재질을 지울 때 셰이더도 함께 놓는다.
      if (!kept()) renderer.compile(blank, camera, scene);
      const held = kept();
      if (held) for (const program of info.programs) if (!held.has(program.cacheKey)) { program.usedTimes++; held.set(program.cacheKey, program); }
      known = info.programs.length;
    },
    /** 로딩에 없던 셰이더가 전투 중에 엮였으면 그것도 붙든다. 붙든 셰이더는 지워지지 않으므로 수만 견주면 된다. */
    keep(camera, scene) { if (known && info.programs.length !== known) this.hold(camera, scene); },
    dispose() { keeper.dispose(); blank.geometry.dispose(); },
  };
}

/** 같은 셰이더를 쓰는 물체는 이 이름이 같다. 원에 걸치는지(`ringed`, stage-paint.js)와 돌려 쓰는 조각인지(`cutSlot`, cover-split.js)에 따라 함께 엮는 재질이 달라 이름도 가른다. */
export function shaderKind(mesh) {
  const { attributes, userData: { cutSlot } } = mesh.geometry, materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return [materials.map(material => material.id).join('+'), mesh.type, Boolean(mesh.isInstancedMesh), Boolean(mesh.instanceColor),
    mesh.castShadow, mesh.receiveShadow, Object.keys(attributes).sort().join('+'), attributes.color?.itemSize, Boolean(mesh.userData.ringed), Boolean(cutSlot)].join('/');
}

/** 거리에 들 때 만들 모형이 아직 없는 소품. 이대로 엮으면 위치와 법선이 없는 셰이더가 나오고, 모형이 서면 쓰지 않는다. */
export const unmade = object => Boolean(object.userData.make) && !object.geometry?.attributes.position;

/** `run`이 `mesh`의 그림자를 그릴 때 이 물체에 맞는 셰이더를 고르게 한다. three.js는 그림자용 재질 하나를 모든 물체가 나눠 쓰고, 그리는 면이나 그림이 달라져도 앞 물체의 셰이더를 그대로 쓴다. 그러면 로딩에서 빠진 조합이 전투에서 그리는 차례가 바뀔 때 엮인다. */
export function withOwnShadow(mesh, run) {
  const { onBeforeShadow } = mesh;
  mesh.onBeforeShadow = (...given) => { given[5].needsUpdate = true; onBeforeShadow.apply(mesh, given); };
  try { return run(); } finally { mesh.onBeforeShadow = onBeforeShadow; }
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
    of: mesh => unmade(mesh) ? kept.get(mesh.material.name) : undefined,
    dispose() { for (const geometry of kept.values()) geometry.dispose(); kept.clear(); },
  };
}
