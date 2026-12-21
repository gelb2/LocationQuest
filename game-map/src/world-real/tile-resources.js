// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
function texturesOf(material) {
  return [
    ...Object.values(material), ...(material.userData.extraTextures ?? []),
    ...Object.values(material.uniforms ?? {}).map(uniform => uniform?.value),
  ].filter(value => value?.isTexture && !value.isRenderTargetTexture);
}

/** 공용 재질은 조각을 바꿔도 남긴다. 변주마다 같은 재질을 쓰는 나무와 건물도 포함한다. */
export function tileResources(resources, kit, library) {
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

  function release(group) {
    const local = new Set(), shapes = new Set(), pictures = new Set();
    group.traverse(object => {
      if (object.isInstancedMesh) object.dispose();
      if (object.geometry && !object.geometry.userData.pooled) shapes.add(object.geometry);
      for (const material of [object.material, object.customDepthMaterial].flat()) {
        if (material && !materials.has(material)) local.add(material);
      }
    });
    for (const geometry of shapes) geometry.dispose();
    for (const material of local) {
      for (const texture of texturesOf(material)) if (!sharedTextures.has(texture)) pictures.add(texture);
      material.dispose();
    }
    for (const texture of pictures) texture.dispose();
  }
  return { own, shareTwin, sharedTextures, release };
}
