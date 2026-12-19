// 파편·탄피·탄·충격파처럼 같은 모양이 되풀이되는 것을 (모양, 재질)마다 InstancedMesh 하나로 그린다.
// 원본 코드는 물체를 만들어 장면에 넣고 빼는 것만 하고, 여기서 프레임마다 행렬을 옮겨 적는다. 새 지오메트리·재질은 GPU 에 가지 않는다.
import * as T from 'three';
import { castLayer, unitLayer } from './host.js';

/** 투명도가 저마다 다른 물체(충격파, 폭격 표시)의 재질. 색과 불투명도를 인스턴스마다 읽는다. */
function toned(like) {
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: like.side, blending: like.blending });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 tone;\nvarying vec4 toneAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttoneAt = tone;');
    shader.fragmentShader = 'varying vec4 toneAt;\n' + shader.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = toneAt;');
  };
  material.customProgramCacheKey = () => 'battle-toned';
  return material;
}

export function makeBatches(parent) {
  const sets = new Map(), roots = new Map(), shared = new Set();
  function build(geometry, material, cast, size, tones) {
    const shape = tones ? Object.assign(new T.BufferGeometry(), { index: geometry.index, attributes: { ...geometry.attributes }, boundingSphere: geometry.boundingSphere }) : geometry;
    const mesh = new T.InstancedMesh(shape, tones ? toned(material) : material, size);
    if (tones) shape.setAttribute('tone', new T.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(T.DynamicDrawUsage));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.name = 'Battle batch';
    mesh.frustumCulled = false;
    mesh.receiveShadow = !material.transparent;
    if (material.transparent) mesh.renderOrder = 1;
    mesh.layers.set(unitLayer);
    if (cast) mesh.layers.enable(castLayer);
    parent.draw(mesh);
    return mesh;
  }
  const keyOf = (geometry, material, cast, tones) => geometry.uuid + (tones ? '|t' + material.side + material.blending : '|' + material.uuid) + (cast ? '|c' : '');
  function setFor({ geometry, material, castShadow }, size = 64) {
    const tones = material.isMeshBasicMaterial && material.transparent && !shared.has(material), key = keyOf(geometry, material, castShadow, tones);
    if (!sets.has(key)) sets.set(key, { mesh: build(geometry, material, castShadow, size, tones), geometry, material, cast: castShadow, tones, n: 0 });
    return sets.get(key);
  }
  function room(set) {
    if (set.n < set.mesh.instanceMatrix.count) return;
    const old = set.mesh, grown = build(set.geometry, set.material, set.cast, old.instanceMatrix.count * 2, set.tones);
    grown.instanceMatrix.array.set(old.instanceMatrix.array);
    if (set.tones) grown.geometry.attributes.tone.array.set(old.geometry.attributes.tone.array);
    old.removeFromParent();
    old.dispose();
    set.mesh = grown;
  }
  const meshesOf = root => { const found = []; root.traverse(object => { if (object.isMesh) found.push(object); }); return found; };
  return {
    /** 투명하지만 불투명도가 모두 같은 재질. 여러 개가 재질 하나를 나눠 쓴다. */
    share(material) { shared.add(material); },
    /** 로딩 때 자리를 잡아 둔다. */
    reserve(geometry, material, size, castShadow = false) { setFor({ geometry, material, castShadow }, size); },
    add(root) { roots.set(root, meshesOf(root).map(mesh => ({ mesh, set: setFor(mesh) }))); },
    remove(root) { return roots.delete(root); },
    has: root => roots.has(root),
    sync() {
      for (const set of sets.values()) set.n = 0;
      for (const [root, parts] of roots) {
        if (!root.visible) continue;
        root.updateMatrixWorld();
        for (const { mesh, set } of parts) {
          room(set);
          mesh.matrixWorld.toArray(set.mesh.instanceMatrix.array, set.n * 16);
          if (set.tones) { const { color, opacity } = mesh.material, { array } = set.mesh.geometry.attributes.tone, at = set.n * 4; array[at] = color.r; array[at + 1] = color.g; array[at + 2] = color.b; array[at + 3] = opacity; }
          set.n++;
        }
      }
      for (const { mesh, n, tones } of sets.values()) {
        mesh.count = n;
        mesh.visible = n > 0;
        if (!n) continue;
        for (const [attribute, size] of [[mesh.instanceMatrix, 16], ...(tones ? [[mesh.geometry.attributes.tone, 4]] : [])]) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, n * size); attribute.needsUpdate = true; }
      }
    },
    /** 셰이더를 미리 엮도록 모두 한 번 보이게 한다. */
    show(on) { for (const { mesh } of sets.values()) { mesh.visible = on; mesh.count = on ? 1 : 0; } },
    count: () => [...sets.values()].filter(set => set.n).length,
  };
}
