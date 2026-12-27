// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 종류마다의 인스턴스 메시와 그 버퍼. 고른 것을 적고, 점묘를 나아가게 하고, 경계 구를 채운 것에서 구한다.
import * as THREE from 'three';
import { fadeSeconds } from '../shared/draw-rules.js';
import { detailLayer } from './detail-range/names.js';
import { touch } from './picture-size.js';
import { orderThin } from './thin-parts.js';

/** 가림 번호를 얹는 묶음에서 색 번호가 쓰는 칸 수. 가림 번호 65,535까지 32비트 실수에 그대로 담긴다. */
export const coverStep = 128;
/** 데스크톱 전투가 개수를 맞추는 단위. 이 두 배까지 줄어든 것은 그대로 둔다. */
const step = 64, unscaled = [1, 1, 1], centred = [0, 0, 0];

/** 앞의 `length` 칸만 그래픽 카드로 보낸다. */
export function sendRange(attribute, length) {
  attribute.clearUpdateRanges();
  if (length) attribute.addUpdateRange(0, length);
  attribute.needsUpdate = true;
}

/** `begun` 은 바뀐 때의 번호마다 적어 둔 시각(초)이다. `list` 의 한 물건은 칸 `propStride` 개다(prop-cells.js). */
export function propSets({ group, material, tints, covered, casters, capacity, begun }) {
  const sets = {}, sorts = [], fades = [];
  let steady = false, grown = 0;
  /** 묶음 하나의 메시와 자리. 자리가 모자라면 두 배로 다시 잡는다. 지도의 자리는 서울에서 가장 많은 수라 전투 중에는 다시 잡지 않는다(verification/street-boxes). */
  function made(set, room) {
    if (set.mesh) grown++;
    const old = set.mesh, held = old && set.count, { geometry } = set, before = { ...geometry.attributes };
    const mesh = set.mesh = new THREE.InstancedMesh(geometry, material, room);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(room), 1));
    if (covered) geometry.setAttribute('coverOwner', new THREE.InstancedBufferAttribute(new Uint16Array(room), 1));
    if (old) {
      mesh.instanceMatrix.array.set(old.instanceMatrix.array.subarray(0, held * 16));
      mesh.instanceColor.array.set(old.instanceColor.array.subarray(0, held * 3));
      for (const each of ['lodDither', 'coverOwner']) if (before[each]) geometry.attributes[each].array.set(before[each].array.subarray(0, held));
      old.removeFromParent();
      old.dispose();
    }
    mesh.count = 0;
    mesh.visible = false;
    mesh.boundingSphere = new THREE.Sphere();
    mesh.castShadow = casters.has(set.kind);
    mesh.receiveShadow = true;
    mesh.layers.set(detailLayer);
    orderThin(mesh);
    mesh.name = set.name;
    // 로딩에서는 담긴 것이 없어도 하나를 그려 화면·그림자 셰이더를 준비한다. 빈 칸의 행렬은 0 이라 화면에 남지 않는다.
    mesh.userData.reserved = true;
    group.add(mesh);
  }

  function put(set, list, at, solid, dither) {
    if (set.count >= set.mesh.instanceMatrix.count) made(set, Math.max(256, set.count * 2));
    const { mesh, geometry } = set, slot = set.count++, m = mesh.instanceMatrix.array, o = slot * 16, ox = Math.cos(list[at + 3]), oz = Math.sin(list[at + 3]), sx = list[at + 4], sy = list[at + 5];
    const [w, h, d] = solid ? solid.size : unscaled, [cx, cy, cz] = solid ? solid.middle : centred;
    // x runs against the wall's own direction so that x, y and the outward z turn the right way round.
    m[o] = oz * sx * w; m[o + 1] = 0; m[o + 2] = -ox * sx * w; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = sy * h; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = ox * d; m[o + 9] = 0; m[o + 10] = oz * d; m[o + 11] = 0;
    m[o + 12] = list[at] + oz * sx * cx + ox * cz; m[o + 13] = list[at + 1] + sy * cy; m[o + 14] = list[at + 2] - ox * sx * cx + oz * cz; m[o + 15] = 1;
    const value = list[at + 6], { r, g, b } = tints[covered ? value % coverStep : value], rgb = mesh.instanceColor.array, [red, green, blue] = solid ? solid.tone : unscaled;
    if (covered) geometry.attributes.coverOwner.array[slot] = value / coverStep;
    rgb[slot * 3] = r * red; rgb[slot * 3 + 1] = g * green; rgb[slot * 3 + 2] = b * blue;
    geometry.attributes.lodDither.array[slot] = dither;
    return slot;
  }
  function stretch({ low, high }, x, y, z, radius) {
    if (x - radius < low[0]) low[0] = x - radius;
    if (y - radius < low[1]) low[1] = y - radius;
    if (z - radius < low[2]) low[2] = z - radius;
    if (x + radius > high[0]) high[0] = x + radius;
    if (y + radius > high[1]) high[1] = y + radius;
    if (z + radius > high[2]) high[2] = z + radius;
  }
  /** 적은 만큼만 그리고 보낸다. 데스크톱 전투는 개수가 자주 바뀌지 않게 64개 단위로 두고 남는 자리를 지도 밖에 둔다. */
  function settle(set) {
    const { mesh, geometry, count } = set, m = mesh.instanceMatrix.array;
    let slots = count;
    if (steady && !touch && count) {
      slots = Math.min(mesh.instanceMatrix.count, Math.ceil(count / step) * step);
      if (mesh.count > slots && mesh.count - slots <= step * 2) slots = mesh.count;
      for (let i = count; i < slots; i++) m[i * 16 + 12] = 1e7;
    }
    mesh.count = slots;
    mesh.visible = slots > 0;
    sendRange(mesh.instanceMatrix, slots * 16);
    sendRange(mesh.instanceColor, slots * 3);
    sendRange(geometry.attributes.lodDither, slots);
    if (covered) sendRange(geometry.attributes.coverOwner, slots);
  }

  return {
    sets,
    /** 자리를 다시 잡은 횟수. */
    get grown() { return grown; },
    open(kind, name, geometry) {
      const set = sets[kind] = { kind, name, geometry, count: 0, kept: 0, leave: [], low: [0, 0, 0], high: [0, 0, 0] };
      sorts.push(set);
      made(set, capacity[kind] ?? 256);
    },
    clear() {
      fades.length = 0;
      for (const set of sorts) { set.count = 0; set.leave.length = 0; set.low.fill(Infinity); set.high.fill(-Infinity); }
    },
    /** 물건 하나를 그린다. `form` 은 상자로 그릴 때의 크기와 색(prop-cells.js의 formOf)이고, `x, y, z, radius` 는 경계의 공, `since` 는 나타나기 시작한 때의 번호(0이면 이미 서 있다)다. */
    show(kind, list, at, form, x, y, z, radius, since, time) {
      const set = sets[kind], slot = put(set, list, at, form, since ? 1 + Math.min(.999, (time - begun[since]) / fadeSeconds) : 0);
      stretch(set, x, y, z, radius);
      if (since) fades.push(set, slot, since, 1);
    },
    /** 사라지는 중인 물건. 다 사라지면 떼어 내기 쉽게 묶음의 끝에 모은다. */
    leave(kind, list, at, form, x, y, z, radius, since) {
      const set = sets[kind];
      set.leave.push(list, at, form, since);
      stretch(set, x, y, z, radius);
    },
    /** 다 골랐다. `battle` 이면 데스크톱의 개수를 맞춘다. */
    finish(time, battle) {
      steady = battle;
      for (const set of sorts) {
        const { leave, low, high } = set;
        set.kept = set.count;
        for (let i = 0; i < leave.length; i += 4) fades.push(set, put(set, leave[i], leave[i + 1], leave[i + 2], -1 - Math.min(.999, (time - begun[leave[i + 3]]) / fadeSeconds)), leave[i + 3], -1);
        settle(set);
        if (!set.count) continue;
        const { boundingSphere } = set.mesh;
        boundingSphere.center.set((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2);
        boundingSphere.radius = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2;
      }
    },
    /** 점묘를 한 장만큼 나아가게 한다. 다 바뀌면 사라진 것을 묶음의 끝에서 떼어 낸다. */
    fade(time) {
      if (!fades.length) return;
      let busy = false;
      for (let i = 0; i < fades.length; i += 4) {
        const part = (time - begun[fades[i + 2]]) / fadeSeconds, { array } = fades[i].geometry.attributes.lodDither;
        if (part < 1) busy = true;
        array[fades[i + 1]] = part < 1 ? fades[i + 3] * (1 + Math.max(0, part)) : fades[i + 3] > 0 ? 0 : -2;
      }
      if (busy) { for (const { mesh, geometry } of sorts) if (mesh.count) sendRange(geometry.attributes.lodDither, mesh.count); return; }
      fades.length = 0;
      for (const set of sorts) { set.count = set.kept; settle(set); }
    },
    counts: () => Object.fromEntries(sorts.map(({ kind, mesh, count }) => [kind, mesh.visible ? count : 0])),
    bytes: () => sorts.reduce((sum, { mesh, geometry }) => sum + [mesh.instanceMatrix, mesh.instanceColor, geometry.attributes.lodDither, geometry.attributes.coverOwner].reduce((all, each) => all + (each?.array.byteLength ?? 0), 0), 0),
    dispose() { for (const { mesh, geometry } of sorts) { mesh.dispose(); geometry.dispose(); } },
  };
}
