// 파편·탄피·탄·충격파처럼 같은 모양이 되풀이되는 것을 (모양, 재질)마다 InstancedMesh 하나로 그린다.
// 원본 코드는 물체를 만들어 장면에 넣고 빼는 것만 하고, 여기서 프레임마다 행렬을 옮겨 적는다. 새 지오메트리·재질은 GPU 에 가지 않는다.
import * as T from 'three';
import { castManyLayer, unitLayer } from './host.js';

/** 투명도가 저마다 다른 물체(충격파, 폭격 표시)의 재질. 색과 불투명도를 인스턴스마다 읽는다. */
function toned(like) {
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: like.side, blending: like.blending, forceSinglePass: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec4 tone;\nvarying vec4 toneAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\ttoneAt = tone;');
    shader.fragmentShader = 'varying vec4 toneAt;\n' + shader.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = toneAt;');
  };
  material.customProgramCacheKey = () => 'battle-toned';
  return material;
}

/** `userData.still` 인 물체(잔해, 다 쓰러진 전신주)는 한 번만 적고, 더하거나 뺄 때만 다시 적는다. `userData.color` 는 인스턴스 색이다. */
export function makeBatches(parent) {
  const known = new WeakMap(), sets = new Map(), roots = new Map(), shared = new Set();
  function build({ geometry, material, cast, tones, tint }, size) {
    const shape = tones ? Object.assign(new T.BufferGeometry(), { index: geometry.index, attributes: { ...geometry.attributes }, boundingSphere: geometry.boundingSphere }) : geometry;
    const mesh = new T.InstancedMesh(shape, tones ? toned(material) : material, size);
    if (tones) shape.setAttribute('tone', new T.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(T.DynamicDrawUsage));
    if (tint) mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(size * 3), 3);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.name = 'Battle batch';
    mesh.frustumCulled = false;
    mesh.receiveShadow = !material.transparent;
    if (material.transparent) mesh.renderOrder = 1;
    // 인스턴스마다 자리를 적으므로 메쉬 자신은 움직이지 않는다.
    mesh.updateMatrixWorld = () => {};
    mesh.layers.set(unitLayer);
    if (cast) mesh.layers.enable(castManyLayer);
    parent.draw(mesh);
    made.drawn?.(mesh);
    return mesh;
  }
  function setFor(geometry, material, cast, still, tint, size = 64) {
    const tones = Boolean(material.isMeshBasicMaterial && material.transparent && !shared.has(material));
    const way = (cast ? 1 : 0) + (still ? 2 : 0) + (tint ? 4 : 0), quick = known.get(geometry)?.get(material)?.[way];
    if (quick) return quick;
    const key = geometry.uuid + (tones ? '|t' + material.side + material.blending : '|' + material.uuid) + '|' + way;
    if (!sets.has(key)) { const set = { geometry, material, cast, tones, still, tint, n: 0, dirty: true }; set.mesh = build(set, size); sets.set(key, set); }
    // 탄피 하나마다 열쇠 글자를 만들지 않게 모양과 재질로 바로 찾는다.
    if (!known.has(geometry)) known.set(geometry, new WeakMap());
    const ways = known.get(geometry);
    if (!ways.has(material)) ways.set(material, []);
    return ways.get(material)[way] = sets.get(key);
  }
  function room(set) {
    if (set.n < set.mesh.instanceMatrix.count) return;
    const old = set.mesh, grown = build(set, old.instanceMatrix.count * 2);
    grown.instanceMatrix.array.set(old.instanceMatrix.array);
    if (set.tones) grown.geometry.attributes.tone.array.set(old.geometry.attributes.tone.array);
    if (set.tint) grown.instanceColor.array.set(old.instanceColor.array);
    old.removeFromParent();
    old.dispose();
    set.mesh = grown;
  }
  function enroll(root) {
    const still = Boolean(root.userData.still), parts = [];
    root.updateMatrixWorld();
    root.traverse(mesh => { if (mesh.isMesh) parts.push({ mesh, set: setFor(mesh.geometry, mesh.material, mesh.castShadow, still, Boolean(mesh.userData.color)) }); });
    if (still) for (const { set } of parts) set.dirty = true;
    roots.set(root, { parts, still });
  }
  function leave(root) {
    const entry = roots.get(root);
    if (!entry) return false;
    if (entry.still) for (const { set } of entry.parts) set.dirty = true;
    return roots.delete(root);
  }
  function write(set, mesh) {
    room(set);
    const { mesh: to, tones, tint } = set;
    mesh.matrixWorld.toArray(to.instanceMatrix.array, set.n * 16);
    if (tones) { const { color, opacity } = mesh.material, { array } = to.geometry.attributes.tone, at = set.n * 4; array[at] = color.r; array[at + 1] = color.g; array[at + 2] = color.b; array[at + 3] = opacity; }
    if (tint) to.instanceColor.array.set(mesh.userData.color, set.n * 3);
    set.n++;
  }
  function send({ mesh, n, tones, tint }) {
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    for (const attribute of [mesh.instanceMatrix, tones && mesh.geometry.attributes.tone, tint && mesh.instanceColor]) if (attribute) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, n * attribute.itemSize); attribute.needsUpdate = true; }
  }
  const made = {
    /** 새 묶음이 생길 때 부른다. 처음 그리기 전에 셰이더를 엮는다. */
    drawn: undefined,
    /** 투명하지만 불투명도가 모두 같은 재질. 여러 개가 재질 하나를 나눠 쓴다. */
    share(material) { shared.add(material); },
    /** 로딩 때 자리를 잡아 둔다. */
    reserve(geometry, material, size, cast = false, tint = false) { for (const still of material.transparent ? [false] : [false, true]) setFor(geometry, material, cast, still, tint, size); },
    add: enroll, remove: leave,
    has: root => roots.has(root),
    /** 움직임이 끝나 `still` 이 된 것을 옮겨 적는다. */
    settle() { for (const [root, { still }] of [...roots]) if (!still && root.userData.still) { roots.delete(root); enroll(root); } },
    /** 멈춘 묶음에서 부품 하나만 뺀다(잔해를 다시 밀 때). */
    peel(root, mesh) { const parts = roots.get(root)?.parts, at = parts?.findIndex(part => part.mesh === mesh) ?? -1; if (at >= 0) { parts[at].set.dirty = true; parts.splice(at, 1); } },
    removeStill(test) { for (const root of [...roots.keys()]) if (test(root)) leave(root); },
    sync() {
      for (const set of sets.values()) if (!set.still || set.dirty) set.n = 0;
      for (const [root, { parts, still }] of roots) {
        if (still) { for (const { mesh, set } of parts) if (set.dirty) write(set, mesh); continue; }
        if (!root.visible) continue;
        root.updateMatrixWorld();
        for (const { mesh, set } of parts) write(set, mesh);
      }
      for (const set of sets.values()) if (!set.still) send(set); else if (set.dirty) { send(set); set.dirty = false; }
    },
    meshes: () => [...sets.values()].map(set => set.mesh),
    count: () => [...sets.values()].filter(set => set.n).length,
  };
  return made;
}
