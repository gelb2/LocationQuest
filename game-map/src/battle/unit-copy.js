// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
import { Vector3 } from 'three';
import { lodSeconds, patchMaterial, rules, screenDither, unitStage, unitRoom } from '../world-real/lod.js';

export const levelsOf = new WeakMap();
const detailOf = new WeakMap();
export const gunDetail = mesh => detailOf.get(mesh);

/** 사본 하나와, 처음 모습으로 되돌리는 함수. */
export function copyOf(unit, layer) {
  const twin = new Map(), clones = [];
  const copy = root => {
    const made = root.clone(true), from = [], to = [];
    root.traverse(object => from.push(object)); made.traverse(object => to.push(object));
    from.forEach((object, i) => { twin.set(object, to[i]); clones.push({ like: object, object: to[i] }); });
    return made;
  };
  copy(unit.root);
  if (unit.shadowMesh) copy(unit.shadowMesh);
  const of = value => value?.isObject3D ? twin.get(value) : Array.isArray(value) ? value.map(of) : value;
  const made = Object.fromEntries(Object.entries(unit).map(([key, value]) => [key, of(value)]));
  made.fillMat = made.fill.material = unit.fillMat.clone();
  const gear = clones.filter(({ object }) => object.userData.rolls).map(({ object }) => object), spins = gear.map(mesh => mesh.instanceColor);
  // 바퀴는 모두 같은 각도로 돈다. 원본은 바퀴마다 같은 값을 더한다.
  if (unit.wheels) made.wheels = gear.length ? [{ rotation: { x: 0 } }] : [];
  made.root.userData.unit = true;
  if (made.turretGrp) made.turretGrp.userData.unit = true;
  if (made.shadowMesh) made.shadowMesh.userData.unit = true;
  layer(made.root);
  if (made.shadowMesh) layer(made.shadowMesh);
  const stepped = clones.filter(({ like }) => levelsOf.has(like)).map(({ object, like }) => {
    const other = object.clone(false);
    other.visible = other.castShadow = false;
    other.userData.lodOutgoing = true;
    object.parent.add(other);
    const part = { object, other, levels: levelsOf.get(like), material: object.material };
    detailOf.set(object, part);
    return part;
  }), shoes = made.trackShoeMesh;
  const blend = { value: 0 }, paints = new Map(), lists = new Map();
  const from = new Vector3(), lead = stepped.find(({ object }) => object.userData.charred)?.object ?? stepped[0]?.object;
  /** 부서지면 재질이 [어두운 강철, 그을린 장갑]이 된다. */
  const burnt = () => Array.isArray(lead?.material);
  let level = 0, prior = 0, since, settled = -Infinity, closed = false, slack = 0, measured = 0, carded = false, fresh = true;
  function preparePaint(source, outgoing) {
    if (Array.isArray(source)) {
      if (!lists.has(source)) lists.set(source, [false, true].map(out => source.map(material => preparePaint(material, out))));
      return lists.get(source)[Number(outgoing)];
    }
    let pair = paints.get(source);
    if (!pair) {
      pair = [false, true].map(out => {
        const material = source.clone();
        material.onBeforeCompile = source.onBeforeCompile;
        material.customProgramCacheKey = () => source.customProgramCacheKey();
        patchMaterial(material, out ? 'lod-out' : 'lod-in', shader => {
          shader.uniforms.unitBlend = blend;
          shader.fragmentShader = 'uniform float unitBlend;\n' + screenDither + '\n' + shader.fragmentShader.replace('#include <alphatest_fragment>',
            '#include <alphatest_fragment>\nif (screenDither() ' + (out ? '<' : '>=') + ' unitBlend) discard;');
        });
        return material;
      });
      paints.set(source, pair);
    }
    return pair[Number(outgoing)];
  }
  for (const { material } of stepped) preparePaint(material, false);
  function fadePaint(source, outgoing) {
    return (Array.isArray(source) ? lists : paints).get(source)[Number(outgoing)];
  }
  function finish() {
    for (const part of stepped) {
      const { object, other, levels, material } = part;
      if (object.material === part.incoming) object.material = material;
      other.visible = false;
      object.visible = Boolean(levels[level]);
      if (levels[level]) object.geometry = levels[level];
    }
    if (shoes) shoes.visible = level === 0;
    since = undefined;
  }
  function* meshes(tier, full, fading = '', depth) {
    for (const { object } of clones) {
      if (!object.isMesh || object.userData.isHitProxy || !full && !object.isInstancedMesh) continue;
      if (depth ? !object.userData.shadowOnly && !object.castShadow : object.userData.shadowOnly) continue;
      const detail = detailOf.get(object);
      if (tier && !detail) continue;
      if (fading && !detail) continue;
      const geometry = detail ? detail.levels[tier] : object.geometry;
      if (!geometry) continue;
      const outgoing = fading === 'out', mesh = outgoing ? detail.other : object;
      const material = depth ? depth(object) : fading ? preparePaint(object.material, outgoing) : object.material;
      if (outgoing && mesh.isInstancedMesh) mesh.instanceColor = object.instanceColor;
      if (Array.isArray(material)) {
        for (const group of geometry.groups) if (group.count >= 3) yield { object: mesh, geometry, material: material[group.materialIndex], start: group.start };
      } else if (material.visible && geometry.drawRange.count >= 3) {
        yield { object: mesh, geometry, material, start: geometry.drawRange.start };
      }
    }
  }
  const self = {
    made, meshes,
    /** 그림판이 준비된 사본은 가장 먼 단계(3)에서 모형을 끄고, 그림판이 대신 선다(unit-cards.js). */
    get carded() { return carded; },
    set carded(on) { carded = on; slack = 0; },
    /** 원형의 물체에 맞는 이 사본의 물체. */
    twinOf: like => twin.get(like),
    /** 단계를 바꾸는 동안 앞 단계를 그리는 물체. */
    otherOf: object => detailOf.get(object)?.other,
    /** 지금 단계와 앞 단계, 바꾸는 정도(바꾸지 않을 때는 -1). 묶어 그리는 쪽이 읽는다(unit-draw.js). */
    get level() { return level; },
    get prior() { return prior; },
    get blend() { return since === undefined ? -1 : blend.value; },
    /** 이번 장에 모형도 그림판도 그리지 않는지. 화면 밖이거나 건물에 가렸다. 묶어 그리는 쪽이 적는다(unit-draw.js). */
    hidden: false,
    /** 단계를 바꾸는 동안 두 단계가 점을 나눠 그리는지. 바꾸는 도중에 부서지면 두 단계를 모두 그대로 그린다. 모형이 없는 단계로 가면 앞 단계만 점을 버리며 사라진다. */
    splits(object) { const part = detailOf.get(object); return !part?.levels[level] || object.material === part.incoming; },
    /** 멈춘 잔해의 단계는 보는 자리가 경계까지 남은 거리만큼 움직이기 전에는 바뀌지 않는다. 그때까지 다시 보지 않아도 되는지 답한다. 재는 도구가 단계 고르기(`see`)를 바꿔 끼운 동안에는 매 장 다시 잰다. */
    waits: (eye, scale) => slack > 0 && self.see === plain && scale === measured && from.distanceToSquared(eye) < slack * slack,
    /** 보는 자리가 `away` 떨어져 있을 때 남은 거리를 적는다. `reach` 는 1m 떨어졌을 때의 화소다. */
    wait(eye, scale, reach, away) {
      from.copy(eye); measured = scale;
      const rule = burnt() ? rules.wreck : rules.enemy;
      slack = since === undefined && self.see === plain ? unitRoom(rule, level, reach, away, carded) : 0;
    },
    /** 다시 움직였다. 적어 둔 거리를 버린다. */
    stir() { slack = 0; },
    // 잔해에는 그을린 장갑과 강철을 쓰며, 바퀴에서는 회전용 인스턴스 색을 뺀다.
    *wreckFades(submitted, sources) {
      for (let tier = 0; tier < 3; tier++) for (const entry of meshes(tier, true)) {
        const { object, material, geometry } = entry, detail = detailOf.get(object);
        if (!detail) continue;
        sources.add(object.material);
        const key = [material.id, Boolean(object.isInstancedMesh), Boolean(object.instanceColor),
          Boolean(geometry.attributes.tangent), geometry.attributes.color?.itemSize].join();
        if (submitted.has(key)) continue;
        submitted.add(key);
        if (object.isInstancedMesh) detail.other.instanceColor = object.instanceColor;
        yield { ...entry, material: preparePaint(material, false) };
        yield { ...entry, object: detail.other, material: preparePaint(material, true) };
      }
    },
    prepareWreck(sources) { for (const source of sources) preparePaint(source, false); },
    dispose() {
      if (closed) return;
      closed = true;
      for (const pair of paints.values()) for (const material of pair) material.dispose();
      paints.clear();
      lists.clear();
      made.fillMat.dispose();
      gear.forEach((mesh, i) => { mesh.instanceColor = spins[i]; });
      for (const { object, other } of stepped) if (other.isInstancedMesh) {
        if (other.instanceColor === object.instanceColor) other.instanceColor = null;
        other.dispose();
      }
      for (const { object } of clones) if (object.isInstancedMesh) object.dispose();
    },
    /** `pixels` 는 유닛의 길이가 그림에서 차지하는 화소, `away` 는 카메라에서 잰 거리(m)다. */
    see(pixels, time, away) {
      if (since !== undefined) {
        blend.value = Math.min(1, (time - since) / lodSeconds);
        if (blend.value < 1) return;
        finish();
        settled = time;
      }
      if (time - settled < 1.25) return;
      const rule = burnt() ? rules.wreck : rules.enemy, next = unitStage(rule, level, pixels, away, carded), first = fresh;
      fresh = false;
      if (next === level) return;
      // 새로 나온 유닛은 아직 그린 적이 없어 섞을 앞 모형이 없다. 첫 장부터 제 단계로 그린다.
      if (first) { level = prior = next; finish(); return; }
      prior = level;
      level = next;
      since = time;
      blend.value = 0;
      for (const part of stepped) {
        const { object, other, levels } = part;
        const source = part.material = object.material;
        other.visible = Boolean(levels[prior]);
        if (other.visible) {
          other.geometry = levels[prior];
          other.material = fadePaint(source, true);
          if (object.isInstancedMesh) other.instanceColor = object.instanceColor;
        }
        object.visible = Boolean(levels[level]);
        if (object.visible) {
          object.geometry = levels[level];
          object.material = part.incoming = fadePaint(source, false);
        }
      }
    },
    roll() { if (!gear.length) return; const angle = made.wheels[0].rotation.x; gear.forEach(mesh => { if (mesh.instanceColor && mesh.instanceColor.array[0] !== angle) { mesh.instanceColor.array[0] = angle; mesh.instanceColor.needsUpdate = true; } }); },
    renew() {
      made.root.still = made.root.grouped = false;
      for (const { like, object } of clones) {
        object.position.copy(like.position);
        if (object.rotation.order !== like.rotation.order) object.rotation.order = like.rotation.order;
        object.quaternion.copy(like.quaternion);
        object.scale.copy(like.scale);
        object.visible = like.visible;
        object.matrixWorldAutoUpdate = like.matrixWorldAutoUpdate;
        if (like.isMesh) object.material = like === unit.fill ? made.fillMat : like.material;
      }
      for (const { object, levels } of stepped) object.geometry = levels[0];
      level = prior = 0;
      fresh = true;
      blend.value = 0;
      settled = -Infinity;
      finish();
      gear.forEach((mesh, i) => {
        mesh.instanceColor = spins[i];
        if (spins[i] && spins[i].array[0] !== 0) {
          spins[i].array[0] = 0;
          spins[i].needsUpdate = true;
        }
      });
      for (const { object, other } of stepped) {
        if (object.isInstancedMesh) other.instanceColor = object.instanceColor;
        other.material = object.material;
      }
      made.fillMat.color.copy(unit.fillMat.color);
      if (made.wheels?.length) made.wheels[0].rotation.x = 0;
      if (shoes) {
        shoes.instanceMatrix.array.set(unit.trackShoeMesh.instanceMatrix.array);
        shoes.instanceMatrix.needsUpdate = true;
      }
      made.root.updateMatrixWorld(true);
      made.shadowMesh?.updateMatrixWorld(true);
    },
  };
  const plain = self.see;
  return self;
}

/** 반납 순서와 가용 수는 그대로 두고, 사본 하나씩 다음 출격에 대비한다. */
export function recycleCopies(kinds, owner, enemies, wrecks, debris) {
  const waiting = new Set();
  const issued = new WeakSet();
  let taken = 0, returned = 0, reused = 0, peak = 0;
  function prepare(copy) {
    copy.renew();
    if (copy.made.stationed) copy.made.state.waveLevel = undefined;
    if (copy.made.stationed) {
      copy.made.root.visible = false;
      if (copy.made.shadowMesh) copy.made.shadowMesh.visible = false;
    }
    waiting.delete(copy);
  }
  function retained({ root, turretGrp, shadowMesh, stationed }) {
    if ((!stationed && (root.parent || shadowMesh?.parent)) || enemies.some(e => e.root === root) || wrecks.some(w => w.root === root)) return true;
    if (turretGrp?.parent) {
      let parent = turretGrp.parent;
      while (parent && parent !== root) parent = parent.parent;
      if (!parent) return true;
    }
    return debris.some(piece => piece.mesh === root || turretGrp && piece.mesh === turretGrp || shadowMesh && piece.mesh === shadowMesh);
  }
  return {
    // 숫자만 내보낸다. 검사가 끝난 뒤에도 사본이나 분리된 부품을 붙잡지 않는다.
    inventory() {
      let free = 0, held = 0;
      for (const kind of kinds.values()) free += kind.free.length;
      for (const wreck of wrecks) if (owner.has(wreck.root)) held++;
      return { kinds: kinds.size, free, active: owner.size, resetting: waiting.size, wrecks: held, taken, returned, reused, peak };
    },
    collect() {
      for (const [root, copy] of owner) {
        if (retained(copy.made)) continue;
        root.visible = false;
        if (copy.made.shadowMesh) copy.made.shadowMesh.visible = false;
        owner.delete(root);
        const kind = kinds.get(copy.made.spec.id);
        kind.pool?.release(copy);
        kind.free.push(copy);
        waiting.add(copy);
        returned++;
      }
    },
    prepareOne() {
      if (waiting.size) prepare(waiting.values().next().value);
    },
    take(spec) {
      const kind = kinds.get(spec.id);
      const free = kind?.free;
      const copy = free?.at(-1);
      if (!copy) return;
      // 같은 프레임에 다시 꺼낼 수 있다. 초기화 실패 때는 반납 목록에 남겨 둔다.
      if (waiting.has(copy)) prepare(copy);
      if (kind.pool && kind.pool.dequeue() !== copy) throw new Error('적 반환 순서가 일치하지 않습니다.');
      free.pop();
      owner.set(copy.made.root, copy);
      taken++;
      if (issued.has(copy)) reused++;
      else issued.add(copy);
      peak = Math.max(peak, owner.size);
      return copy.made;
    },
    // 잠시 화면을 바꿀 때는 소유자를 유지한다. 지도를 닫을 때만 이 전투가 남긴 물체를 걷는다.
    clear() {
      waiting.clear();
      const parts = new Set(owner.keys());
      for (const { made } of owner.values()) {
        if (made.turretGrp) parts.add(made.turretGrp);
        if (made.shadowMesh) parts.add(made.shadowMesh);
      }
      for (const list of [enemies, wrecks]) {
        for (let i = list.length - 1; i >= 0; i--) if (owner.has(list[i].root)) list.splice(i, 1);
      }
      for (let i = debris.length - 1; i >= 0; i--) if (parts.has(debris[i].mesh)) debris.splice(i, 1);
      for (const object of parts) object.removeFromParent();
      owner.clear();
    },
  };
}
