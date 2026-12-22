// 파편·탄피·탄·충격파처럼 같은 모양이 되풀이되는 것을 (모양, 재질)마다 InstancedMesh 하나로 그린다.
// 로딩 때 묶음을 등록한다. 전투에서는 원래 물체의 행렬과 색만 GPU로 보낸다.
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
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
  let sealed = false;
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
    return mesh;
  }
  function setFor(geometry, material, cast, still, tint, size = 64) {
    const tones = Boolean(material.isMeshBasicMaterial && material.transparent && !shared.has(material));
    const way = (cast ? 1 : 0) + (still ? 2 : 0) + (tint ? 4 : 0), quick = known.get(geometry)?.get(material)?.[way];
    if (quick) return quick;
    const key = geometry.uuid + (tones ? '|t' + material.side + material.blending : '|' + material.uuid) + '|' + way;
    if (!sets.has(key) && sealed) throw new Error('로딩에 빠진 전투 묶음 ' + material.name);
    if (!sets.has(key)) { const set = { geometry, material, cast, tones, still, tint, n: 0, peak: 0, dirty: true, ground: still ? new Set() : null }; set.mesh = build(set, size); sets.set(key, set); }
    // 탄피 하나마다 열쇠 글자를 만들지 않게 모양과 재질로 바로 찾는다.
    if (!known.has(geometry)) known.set(geometry, new WeakMap());
    const ways = known.get(geometry);
    if (!ways.has(material)) ways.set(material, []);
    return ways.get(material)[way] = sets.get(key);
  }
  function enroll(root) {
    if (sealed) throw new Error('전투 중에는 묶음에 물체를 추가할 수 없습니다.');
    const still = Boolean(root.userData.still), parts = [];
    root.updateMatrixWorld();
    root.traverse(mesh => { if (mesh.isMesh) parts.push({ mesh, set: setFor(mesh.geometry, mesh.material, mesh.castShadow, still, Boolean(mesh.userData.color)) }); });
    if (still) for (const { set } of parts) set.dirty = true;
    roots.set(root, { root, parts, still });
  }
  function leave(root) {
    const entry = roots.get(root);
    if (!entry) return false;
    if (entry.still) for (const { set } of entry.parts) set.dirty = true;
    return roots.delete(root);
  }
  // 준비한 크기를 넘으면 가장 먼저 적은 그림을 덮는다. 판정 데이터는 원본에 남는다.
  function write(set, mesh) {
    const { mesh: to, tones, tint } = set, index = set.n++ % to.instanceMatrix.count;
    mesh.matrixWorld.toArray(to.instanceMatrix.array, index * 16);
    if (tones) { const { color, opacity } = mesh.material, { array } = to.geometry.attributes.tone, at = index * 4; array[at] = color.r; array[at + 1] = color.g; array[at + 2] = color.b; array[at + 3] = opacity; }
    if (tint) to.instanceColor.array.set(mesh.userData.color, index * 3);
  }
  function upload(attribute, n) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, n * attribute.itemSize);
    attribute.needsUpdate = true;
  }
  function send(set) {
    const { mesh, tones, tint, ground } = set, capacity = mesh.instanceMatrix.count;
    if (ground?.size) for (const slot of ground) mesh.instanceMatrix.array.set(slot.matrix, (set.n++ % capacity) * 16);
    set.peak = Math.max(set.peak, set.n);
    const n = Math.min(set.n, capacity);
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    upload(mesh.instanceMatrix, n);
    if (tones) upload(mesh.geometry.attributes.tone, n);
    if (tint) upload(mesh.instanceColor, n);
  }

  // 건물이 사라져도 남는 판정 좌표와 표시용 행렬의 수명을 분리한다.
  function rubblePool(capacity) {
    function detach(slot) {
      if (!slot.owner) return;
      slot.owner.scraps[slot.index] = null;
      slot.set.ground.delete(slot);
      slot.set.dirty = true;
      slot.owner = slot.set = null;
    }
    const matrices = new Float32Array(capacity * 16);
    const pool = new ReusePool(capacity, i => ({
      matrix: matrices.subarray(i * 16, i * 16 + 16), owner: null, index: -1, set: null,
    }), detach);
    function erase(owner, index) {
      const slot = owner.scraps[index];
      if (slot) { detach(slot); pool.release(slot); }
      // false는 궤도로 밀어낸 자리, null은 표시용 행렬만 회수한 자리다.
      owner.scraps[index] = false;
    }
    return {
      put(owner, geometry, material, transform, hue) {
        const set = setFor(geometry, material, true, true, false), slot = pool.dequeue();
        transform.updateMatrix();
        transform.matrix.toArray(slot.matrix);
        slot.owner = owner;
        slot.index = owner.scraps.length;
        slot.set = set;
        const { position, scale } = transform;
        owner.points.push(position.x, position.y, position.z, Math.max(scale.x, scale.z), hue);
        owner.scraps.push(slot);
        set.ground.add(slot);
        set.dirty = true;
      },
      erase,
      clear(owner) {
        for (let i = 0; i < owner.scraps.length; i++) erase(owner, i);
        owner.scraps.length = owner.points.length = 0;
      },
      dispose() { for (const slot of pool.items) detach(slot); pool.clear(); },
      counts: () => pool.counts(),
    };
  }
  const made = {
    beginPreparation() { sealed = false; },
    finishPreparation() { sealed = true; },
    inventory() { return { sealed, groups: sets.size, registered: roots.size, overflow: made.overflows() }; },
    /** 투명하지만 불투명도가 모두 같은 재질. 여러 개가 재질 하나를 나눠 쓴다. */
    share(material) { shared.add(material); },
    /** 로딩 때 자리를 잡아 둔다. */
    reserve(geometry, material, size, cast = false, tint = false, stillSize = size) {
      setFor(geometry, material, cast, false, tint, size);
      if (!material.transparent) setFor(geometry, material, cast, true, tint, stillSize);
    },
    rubblePool,
    overflows: () => [...sets.values()].filter(s => s.peak > s.mesh.instanceMatrix.count)
      .map(s => ({ material: s.material.name, size: s.mesh.instanceMatrix.count, peak: s.peak, still: s.still })),
    /** 원형의 소유자가 자기 루트를 모두 반납한 뒤 부른다. 원래 도형과 재질은 호출자가 정리한다. */
    releaseGeometry(geometry) {
      for (const { parts } of roots.values()) for (const part of parts) if (part.set.geometry === geometry) return false;
      for (const set of sets.values()) if (set.geometry === geometry && set.ground?.size) return false;
      known.delete(geometry);
      for (const [key, set] of sets) {
        if (set.geometry !== geometry) continue;
        sets.delete(key);
        set.mesh.removeFromParent();
        set.mesh.dispose();
        if (set.tones) { set.mesh.geometry.dispose(); set.mesh.material.dispose(); }
      }
      return true;
    },
    add: enroll, remove: leave,
    has: root => roots.has(root),
    /** 움직임이 끝나 `still` 이 된 것을 옮겨 적는다. */
    settle() { for (const { root, still } of roots.values()) if (!still && root.userData.still) { roots.delete(root); enroll(root); } },
    /** 멈춘 묶음에서 부품 하나만 뺀다(잔해를 다시 밀 때). */
    peel(root, mesh) { const parts = roots.get(root)?.parts, at = parts?.findIndex(part => part.mesh === mesh) ?? -1; if (at >= 0) { parts[at].set.dirty = true; parts.splice(at, 1); } },
    removeStill(test) { for (const root of roots.keys()) if (test(root)) leave(root); },
    sync() {
      for (const set of sets.values()) if (!set.still || set.dirty) set.n = 0;
      for (const { root, parts, still } of roots.values()) {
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
