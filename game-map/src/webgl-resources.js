export function sceneLifetime() {
  const disposers = [];
  let closed = false;
  return {
    defer(dispose) {
      if (closed) dispose();
      else disposers.push(dispose);
    },
    close() {
      if (closed) return;
      closed = true;
      const errors = [];
      while (disposers.length) {
        try {
          disposers.pop()();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length) throw new AggregateError(errors, '3D 지도 자원을 해제할 수 없습니다.');
    },
  };
}

export function sceneResources(scene) {
  const ownedMaterials = new Set();
  const externalMaterials = new Set();
  function useMaterials(materials) {
    for (const material of materials.flat()) ownedMaterials.add(material);
  }
  return {
    useMaterials,
    externalMaterial(material) {
      externalMaterials.add(material);
    },
    release() {
      const geometries = new Set(), textures = new Set(), skeletons = new Set();
      scene.traverse(object => {
        if (object.skeleton) skeletons.add(object.skeleton);
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) useMaterials([object.material]);
        if (object.isInstancedMesh) object.dispose();
      });
      for (const material of ownedMaterials) {
        if (externalMaterials.has(material)) continue;
        for (const texture of material.userData.extraTextures ?? []) textures.add(texture);
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
        material.dispose();
      }
      for (const texture of textures) texture.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const skeleton of skeletons) skeleton.dispose();
      ownedMaterials.clear();
      externalMaterials.clear();
    },
  };
}
