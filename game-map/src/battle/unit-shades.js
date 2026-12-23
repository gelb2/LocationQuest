// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';

const noVertices = new Float32Array(0), noIndices = new Uint32Array(0);
function dropVertices() { this.array = noVertices; }
function dropIndices() { this.array = noIndices; }

/** 움직이는 유닛의 그림자를 드로우콜 한 번에 그린다. 차체·포탑·포신 덩어리의 도형은 로딩 때 한 버퍼에 넣고, 프레임마다 보이는 덩어리의 행렬만 적는다.
 * 도형을 다 넣고 `seal` 을 부른 뒤부터 그린다. 그래픽에 한 번 올리면 페이지의 사본은 버린다. 크기는 전차와 32기종의 도형 149가지(정점 284,814, 인덱스 583,662)에 맞췄다.
 * 자리가 모자라 넣지 못한 덩어리는 원래 층에 남아 하나씩 그려진다. */
export function unitShades(units, { slots = 512, kinds = 160, vertices = 288000, indices = 590000 } = {}) {
  const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const mesh = new THREE.BatchedMesh(slots, vertices, indices, material), scene = new THREE.Scene();
  mesh.name = 'Unit shades';
  mesh.frustumCulled = mesh.perObjectFrustumCulled = mesh.sortObjects = false;
  mesh.boundingSphere = new THREE.Sphere();
  mesh.matrixWorldAutoUpdate = scene.matrixWorldAutoUpdate = false;
  mesh.layers.enableAll();
  scene.children = [mesh];
  const entries = [], ids = new Map(), sphere = new THREE.Sphere(), frustum = new THREE.Frustum(), view = new THREE.Matrix4();
  let shown = 0, left = 0, sealed = false;
  function idOf(geometry) {
    if (ids.has(geometry)) return ids.get(geometry);
    const { position } = geometry.attributes;
    let id;
    if (ids.size < kinds && geometry.index && position.count <= mesh.unusedVertexCount && geometry.index.count <= mesh.unusedIndexCount) {
      geometry.boundingSphere ?? geometry.computeBoundingSphere();
      id = mesh.addGeometry(geometry);
      if (!mesh.instanceCount) for (let i = 0; i < slots; i++) mesh.setVisibleAt(mesh.addInstance(id), false);
    }
    ids.set(geometry, id);
    return id;
  }
  /** 전투 장면까지 이어져 있고 모두 보이는가. */
  function seen(object) {
    for (; object; object = object.parent) { if (object === units) return true; if (!object.visible) return false; }
    return false;
  }
  return {
    scene, mesh,
    /** `root` 아래의 그림자 도형을 맡고 맡은 메쉬를 돌려준다. 로딩 때만 부른다. */
    enroll(root) {
      const taken = [];
      root.traverse(object => {
        if (!object.isMesh || !object.userData.shadowOnly) return;
        const id = idOf(object.geometry);
        if (id === undefined) { left++; return; }
        object.layers.disableAll();
        entries.push({ object, id, sphere: object.geometry.boundingSphere });
        taken.push(object);
      });
      return taken;
    },
    /** 도형을 다 넣었다. */
    seal() {
      if (sealed) return;
      sealed = true;
      const { attributes: { position }, index } = mesh.geometry;
      position?.onUpload(dropVertices);
      index?.onUpload(dropIndices);
    },
    /** 보이는 덩어리의 행렬을 적고 그 수를 준다. */
    sync(camera) {
      if (!sealed || !entries.length) return 0;
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let n = 0;
      for (let i = 0; i < entries.length && n < slots; i++) {
        const { object, id, sphere: bound } = entries[i];
        if (!seen(object) || !frustum.intersectsSphere(sphere.copy(bound).applyMatrix4(object.matrixWorld))) continue;
        if (mesh.getGeometryIdAt(n) !== id) mesh.setGeometryIdAt(n, id);
        mesh.setMatrixAt(n, object.matrixWorld);
        mesh.setVisibleAt(n++, true);
      }
      for (let i = n; i < shown; i++) mesh.setVisibleAt(i, false);
      return shown = n;
    },
    counts: () => ({ kinds: ids.size, parts: entries.length, shown, left, vertices: vertices - mesh.unusedVertexCount, indices: indices - mesh.unusedIndexCount }),
    dispose() { mesh.dispose(); material.dispose(); entries.length = 0; ids.clear(); },
  };
}
