// 정본: [DuskSortie 모형과 비행](../../../SKY-ADS-CANON.md#dusksortie-모형과-비행)
// game-map/tools/ads/sky-models.mjs가 DuskSortie 원본 코드로 구운 모형 파일을 읽는다.
// 파일: [머리 길이 u32][머리 JSON][버퍼들]. 위치는 m(float32), 법선은 int8, 색은 uint8, 색인은 uint16/uint32.

/** 바이트에서 머리와 모형별 거리 단계(near·far)의 배열을 꺼낸다. THREE 없이 돈다. */
export function readSkyModels(buffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const start = 4 + length + ((4 - ((4 + length) % 4)) % 4);
  const models = {};
  for (const [name, model] of Object.entries(header.models)) {
    models[name] = { ...model, lods: model.lods.map(lod => ({
      ...lod,
      position: new Float32Array(buffer, start + lod.position, lod.vertices * 3),
      normal: new Int8Array(buffer, start + lod.normal, lod.vertices * 3),
      color: new Uint8Array(buffer, start + lod.color, lod.vertices * 3),
      index: lod.index === null ? null : new (lod.indexType === 32 ? Uint32Array : Uint16Array)(buffer, start + lod.index, lod.indexCount),
    })) };
  }
  return { header, models };
}

/** 한 모형을 THREE 메쉬로: 가까이는 근거리 모형, 600m 밖은 원거리 모형. 정점 색 재질 하나를 같이 쓴다. */
export function skyMesh(THREE, model, material) {
  const lod = new THREE.LOD();
  lod.name = 'Sky ad ' + model.name;
  model.lods.forEach((level, at) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(level.position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(level.normal, 3, true));
    geometry.setAttribute('color', new THREE.BufferAttribute(level.color, 3, true));
    if (level.index) geometry.setIndex(new THREE.BufferAttribute(level.index, 1));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = lod.name + (level.detail === 'near' ? ' 근거리' : ' 원거리');
    lod.addLevel(mesh, at === 0 ? 0 : 600);
  });
  return lod;
}
