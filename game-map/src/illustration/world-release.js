// 정본: [지도 조작](../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 장면이 쓴 GPU 자료를 버린다.

/** `kept` 는 장면의 재질에 이어지지 않아 따로 버릴 그림. */
export function releaseScene(scene, kept) {
  const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
  scene.traverse(node=>{
    if(node.isInstancedMesh)node.dispose();
    if(node.geometry)geometries.add(node.geometry);
    if(node.skeleton)skeletons.add(node.skeleton);
    if(node.material)(Array.isArray(node.material)?node.material:[node.material]).forEach(item=>materials.add(item));
  });
  geometries.forEach(g=>g.dispose());skeletons.forEach(s=>s.dispose());
  materials.forEach(m=>{for(const value of Object.values(m))if(value?.isTexture)textures.add(value);m.dispose();});
  for(const texture of kept)textures.add(texture);
  textures.forEach(t=>t.dispose());
}
