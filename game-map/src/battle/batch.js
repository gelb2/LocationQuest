// 파편·탄피·탄·충격파처럼 같은 모양이 되풀이되는 것을 (모양, 재질)마다 InstancedMesh 하나로 그린다.
// 로딩 때 묶음을 등록한다. 전투에서는 원래 물체의 행렬과 색만 GPU로 보낸다.
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { castManyLayer, unitLayer } from '../shared/unit-layers.js';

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

// 낱개 메쉬와 인스턴스가 한 재질을 나눠 쓰면 three 가 번갈아 그릴 때마다 셰이더 설정을 다시 셈한다.
// 묶음은 원래 재질을 비추는 자기 재질로 그린다. 색과 그림은 원래 재질의 지금 값을 그대로 읽는다.
const grouped = new WeakMap();
function groupedOf(material) {
  let own = grouped.get(material);
  if (own) return own;
  own = Object.create(material, { _listeners: { value: {}, writable: true } });
  grouped.set(material, own);
  material.addEventListener('dispose', () => own.dispose());
  return own;
}

// 멈춘 잔해의 큰 묶음은 이만큼만 제 자리를 갖고, 넘치는 몫은 공용 여분 묶음을 빌려 그린다.
const pageSize = 256;

/** `userData.still` 인 물체(잔해, 다 쓰러진 전신주)는 한 번만 적고, 더하거나 뺄 때만 다시 적는다. `userData.color` 는 인스턴스 색이다. */
export function makeBatches(parent) {
  let sealed = false, away = false, spares, shadows;
  const known = new WeakMap(), sets = new Map(), roots = new Map(), shared = new Set();
  function build({ geometry, material, cast, tones, tint }, size) {
    const shape = tones ? Object.assign(new T.BufferGeometry(), { index: geometry.index, attributes: { ...geometry.attributes }, boundingSphere: geometry.boundingSphere }) : geometry;
    const mesh = new T.InstancedMesh(shape, tones ? toned(material) : groupedOf(material), size);
    if (tones) shape.setAttribute('tone', new T.InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(T.DynamicDrawUsage));
    if (tint) mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(size * 3), 3);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.name = 'Battle batch';
    mesh.frustumCulled = false;
    mesh.boundingSphere = new T.Sphere();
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
    if (!sets.has(key)) { const set = { geometry, material, cast, tones, still, tint, n: 0, peak: 0, dirty: true, ground: still ? new Set() : null, limit: size, lent: null, lends: 0 }; const paged = still && !tones && !tint && size > 2 * pageSize; if (paged) set.lent = new Array(Math.ceil(size / pageSize) - 1).fill(null); set.mesh = build(set, paged ? pageSize : size); sets.set(key, set); }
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
    if (entry.still) for (const { set } of entry.parts) set.dirty = set.lost = true;
    return roots.delete(root);
  }
  // 준비한 크기를 넘으면 가장 먼저 적은 그림을 덮는다. 판정 데이터는 원본에 남는다.
  /** 큰 묶음의 `index` 번째 자리를 가진 메쉬. 여분이 모두 나갔으면 제 묶음의 앞자리를 덮는다. */
  function pageOf(set, index) {
    const page = Math.floor(index / pageSize) - 1;
    if (page < 0) return set.mesh;
    if (set.lent[page]) return set.lent[page];
    if (!spares || spares.active === spares.items.length) return set.mesh;
    const mesh = spares.dequeue(), { geometry, material, cast } = set;
    mesh.geometry = geometry; mesh.material = groupedOf(material);
    mesh.receiveShadow = !material.transparent;
    if (cast) mesh.layers.enable(castManyLayer); else mesh.layers.disable(castManyLayer);
    set.lends++;
    return set.lent[page] = mesh;
  }
  function giveBack(set, from) {
    for (let page = from; set.lends && page < set.lent.length; page++) {
      const mesh = set.lent[page];
      if (!mesh) continue;
      mesh.visible = false; mesh.count = 0;
      spares.release(mesh);
      set.lent[page] = null;
      set.lends--;
    }
  }
  function write(set, mesh) {
    const { tones, tint } = set, at = set.n++ % set.limit, to = set.lent ? pageOf(set, at) : set.mesh, index = set.lent ? at % pageSize : at;
    mesh.matrixWorld.toArray(to.instanceMatrix.array, index * 16);
    if (tones) { const { color, opacity } = mesh.material, { array } = to.geometry.attributes.tone, at = index * 4; array[at] = color.r; array[at + 1] = color.g; array[at + 2] = color.b; array[at + 3] = opacity; }
    if (tint) to.instanceColor.array.set(mesh.userData.color, index * 3);
  }
  /** 멈춘 묶음의 물체 `n`개를 모두 감싸는 공을 적는다. 화면이나 그림자 카메라 밖이면 three 가 그 묶음을 건너뛴다. */
  function enclose(mesh, n) {
    const { array } = mesh.instanceMatrix, ball = mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere);
    const reach = ball.center.length() + ball.radius;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, scale = 0;
    for (let i = 0, end = n * 16; i < end; i += 16) {
      const x = array[i + 12], y = array[i + 13], z = array[i + 14];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
      for (let axis = i; axis < i + 12; axis += 4) scale = Math.max(scale, array[axis] ** 2 + array[axis + 1] ** 2 + array[axis + 2] ** 2);
    }
    const sphere = mesh.boundingSphere;
    sphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    sphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + reach * Math.sqrt(scale);
    mesh.frustumCulled = true;
  }
  function upload(attribute, n) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, n * attribute.itemSize);
    attribute.needsUpdate = true;
  }
  function send(set) {
    const { mesh, tones, tint, ground, lent, limit } = set;
    if (ground?.size) for (const slot of ground) {
      const at = set.n++ % limit;
      if (lent) pageOf(set, at).instanceMatrix.array.set(slot.matrix, at % pageSize * 16);
      else mesh.instanceMatrix.array.set(slot.matrix, at * 16);
    }
    set.peak = Math.max(set.peak, set.n);
    const total = Math.min(set.n, limit), n = Math.min(total, mesh.instanceMatrix.count);
    if (lent) {
      const pages = Math.ceil(total / pageSize) - 1;
      giveBack(set, Math.max(0, pages));
      for (let page = 0; page < pages; page++) if (lent[page]) {
        lent[page].count = Math.min(pageSize, total - (page + 1) * pageSize);
        lent[page].visible = true;
        upload(lent[page].instanceMatrix, lent[page].count);
        enclose(lent[page], lent[page].count);
        if (set.cast) shadows?.rest(lent[page]);
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (set.still && set.cast) { if (set.lost) { set.lost = false; shadows?.owe(); } if (n) shadows?.rest(mesh); }
    if (!n) return;
    upload(mesh.instanceMatrix, n);
    if (set.still) enclose(mesh, n);
    if (tones) upload(mesh.geometry.attributes.tone, n);
    if (tint) upload(mesh.instanceColor, n);
  }

  // 건물이 사라져도 남는 판정 좌표와 표시용 행렬의 수명을 분리한다.
  function rubblePool(capacity) {
    function detach(slot) {
      if (!slot.owner) return;
      slot.owner.scraps[slot.index] = null;
      slot.set.ground.delete(slot);
      slot.set.dirty = slot.set.lost = true;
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
      /** 비어 있는 자리의 수. */
      spare: () => capacity - pool.active,
    };
  }
  const made = {
    beginPreparation() { sealed = false; },
    /** 멈춘 묶음의 그림자를 맡길 곳(shadow.js). */
    shadeWith(value) { shadows = value; },
    finishPreparation() { sealed = true; },
    inventory() { return { sealed, groups: sets.size, registered: roots.size, overflow: made.overflows() }; },
    /** 투명하지만 불투명도가 모두 같은 재질. 여러 개가 재질 하나를 나눠 쓴다. */
    share(material) { shared.add(material); },
    /** 로딩 때 자리를 잡아 둔다. */
    reserve(geometry, material, size, cast = false, tint = false, stillSize = size) {
      setFor(geometry, material, cast, false, tint, size);
      if (!material.transparent) setFor(geometry, material, cast, true, tint, stillSize);
    },
    /** 큰 묶음들이 함께 쓸 여분 묶음을 로딩 때 만든다. */
    preparePages(size) {
      const first = [...sets.values()].find(set => set.lent);
      if (!first || spares) return;
      spares = new ReusePool(size, () => build(first, pageSize));
    },
    pageCounts: () => spares?.counts(),
    rubblePool,
    overflows: () => [...sets.values()].filter(s => s.peak > s.limit)
      .map(s => ({ material: s.material.name, size: s.limit, peak: s.peak, still: s.still })),
    /** 원형의 소유자가 자기 루트를 모두 반납한 뒤 부른다. 원래 도형과 재질은 호출자가 정리한다. `drawn` 은 도형이나 재질이다. */
    releaseGeometry(drawn) {
      const uses = set => set.geometry === drawn || set.material === drawn;
      for (const { parts } of roots.values()) for (const part of parts) if (uses(part.set)) return false;
      for (const set of sets.values()) if (uses(set) && set.ground?.size) return false;
      known.delete(drawn);
      for (const [key, set] of sets) {
        if (!uses(set)) continue;
        sets.delete(key);
        known.get(set.geometry)?.delete(set.material);
        if (set.lent) giveBack(set, 0);
        set.mesh.removeFromParent();
        set.mesh.dispose();
        if (set.tones) { set.mesh.geometry.dispose(); set.mesh.material.dispose(); }
      }
      return true;
    },
    /** 재질의 소유자가 그 재질로 그리던 것을 모두 거둔 뒤 부른다. 재질은 호출자가 해제한다. */
    releaseMaterial(material) {
      if (!made.releaseGeometry(material)) return false;
      // 쉬는 여분 묶음도 마지막에 빌려 준 재질을 붙든다.
      const other = sets.values().next().value;
      if (spares && other) for (const mesh of spares.items) if (mesh.material === grouped.get(material)) mesh.material = groupedOf(other.material);
      return true;
    },
    add: enroll, remove: leave,
    has: root => roots.has(root),
    /** 움직임이 끝나 `still` 이 된 것을 옮겨 적는다. */
    settle() { for (const { root, still } of roots.values()) if (!still && root.userData.still) { roots.delete(root); enroll(root); } },
    /** 멈춘 묶음에서 부품 하나만 뺀다(잔해를 다시 밀 때). */
    peel(root, mesh) { const parts = roots.get(root)?.parts, at = parts?.findIndex(part => part.mesh === mesh) ?? -1; if (at >= 0) { parts[at].set.dirty = parts[at].set.lost = true; parts.splice(at, 1); } },
    removeStill(test) { for (const root of roots.keys()) if (test(root)) leave(root); },
    /** 탐색에서는 날던 탄과 파편을 그리지 않는다. 멈춘 잔해는 그대로 둔다. */
    leave(on) { away = on; },
    sync() {
      for (const set of sets.values()) if (!set.still || set.dirty) set.n = 0;
      for (const { root, parts, still } of roots.values()) {
        if (still) { for (const { mesh, set } of parts) if (set.dirty) write(set, mesh); continue; }
        if (away || !root.visible) continue;
        root.updateMatrixWorld();
        for (const { mesh, set } of parts) write(set, mesh);
      }
      for (const set of sets.values()) if (!set.still) send(set); else if (set.dirty) { send(set); set.dirty = false; }
    },
    meshes: () => [...sets.values()].map(set => set.mesh).concat(spares?.items ?? []),
    /** 셰이더를 준비하려고 켠 묶음을 모두 끄고, 그 전에 놓은 잔해는 다음 `sync` 에서 다시 적게 한다. */
    rewrite() {
      for (const mesh of made.meshes()) { mesh.visible = false; mesh.count = 0; }
      for (const set of sets.values()) set.dirty = true;
    },
    count: () => [...sets.values()].filter(set => set.n).length,
  };
  return made;
}
