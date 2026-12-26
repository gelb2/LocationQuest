// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
function texturesOf(material) {
  return [
    ...Object.values(material), ...(material.userData.extraTextures ?? []),
    ...Object.values(material.uniforms ?? {}).map(uniform => uniform?.value),
  ].filter(value => value?.isTexture && !value.isRenderTargetTexture);
}

/** 공용 재질은 조각을 바꿔도 남긴다. 변주마다 같은 재질을 쓰는 나무와 건물도 포함한다. `now` 는 나눠 비우는 걸음의 시간(ms)을 재는 시계다. */
export function tileResources(resources, kit, library, now = () => performance.now()) {
  const materials = new Set(), sharedTextures = new WeakSet();
  function own(material) {
    if (materials.has(material)) return;
    materials.add(material);
    resources.useMaterials([material]);
    for (const texture of texturesOf(material)) sharedTextures.add(texture);
  }
  // 전투에서 인스턴스용으로 나눈 재질도 원래 재질과 같은 때에 돌려준다.
  function shareTwin(source, twin) {
    if (materials.has(source)) own(twin);
  }
  const pictures = [...Object.values(kit.pictures), ...Object.values(kit.twigs)];
  for (const material of [...kit.barks, ...kit.leaves]) own(material);
  if (library) {
    own(library.material);
    own(library.glass);
    pictures.push(library.colorArray, library.dataArray, library.grime);
  }
  // 철마다 바뀌는 그림과 셰이더 안에서만 읽는 배열은 종료 때 재질 목록에 없을 수 있다.
  resources.useTextures(pictures);
  for (const texture of pictures) sharedTextures.add(texture);

  // 부모에서 떼어 낸 묶음만 순회한다. 한 프레임에 자식 수천 개를 한꺼번에 펼치지 않는다. 장면에 붙지 못한 묶음은 배열로 함께 받는다.
  function* releaseSteps(groups) {
    const local = new Set(), shapes = new Set(), pictures = new Set();
    const errors = [];
    function drop(item) {
      try { item.dispose(); } catch (error) { errors.push(error); }
    }
    function* visit(object) {
      // 빌려 쓴 자리(간판 재질, 도로 글자 칸)를 돌려준다.
      const { release } = object.userData;
      if (release) { delete object.userData.release; release(); }
      if (object.isInstancedMesh) drop(object);
      if (object.geometry && !object.geometry.userData.pooled) shapes.add(object.geometry);
      for (const material of [object.material, object.customDepthMaterial].flat()) {
        if (material && !materials.has(material)) local.add(material);
      }
      yield;
      for (const child of object.children) yield* visit(child);
    }
    for (const group of [groups].flat()) yield* visit(group);
    for (const geometry of shapes) { drop(geometry); yield; }
    for (const material of local) {
      for (const texture of texturesOf(material)) if (!sharedTextures.has(texture)) pictures.add(texture);
      drop(material);
      yield;
    }
    for (const texture of pictures) { drop(texture); yield; }
    if (errors.length) throw new AggregateError(errors, '지도 조각 자원을 해제할 수 없습니다.');
  }
  function finish(steps) {
    while (!steps.next().done) { /* 새 조각에 자리가 필요하거나 지도를 닫을 때 */ }
  }
  // 착지와 전투에서는 한 조각씩 나눠 비운다. 같은 주소를 다시 열 때는 먼저 이전 세대를 닫는다.
  let job;
  const retire = {
    get busy() { return Boolean(job); },
    start(id, groups) {
      if (job) retire.finish();
      job = { id, steps: releaseSteps(groups) };
    },
    advance() {
      if (!job) return;
      const until = now() + 1.25;
      try {
        for (let n = 0; n < 64; n++) {
          if (job.steps.next().done) { job = undefined; break; }
          if (now() >= until) break;
        }
      } catch (error) { job = undefined; throw error; }
    },
    finish(id) {
      if (!job || id !== undefined && id !== job.id) return;
      const { steps } = job;
      job = undefined;
      finish(steps);
    },
  };
  return { own, shareTwin, sharedTextures, release: groups => finish(releaseSteps(groups)), retire };
}
