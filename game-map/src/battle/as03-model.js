// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// AS-03 의 모형. 앞 +z, 위 +y, 1 이 1m 이고 적 전투기와 축이 같다. 부품을 호위전차와 같은 합친 재질 하나로 잇고, 세 단계의 도형을 모든 기체가 함께 쓴다.
// 로딩에서 `makeAS03()` 으로 만들어 풀에 넣는다. 날아드는 길, 거리 단계 고르기, 화면 밖과 건물에 가림, 그림자는 부르는 쪽이 맡는다.
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { as03Glows, as03Paints } from './as03-appearance.js';
import { makeAS03FlameCard } from './as03-flame-card.js';
import { as03Flame, as03Marks, as03Parts, flameAt, halo, mounts } from './as03-geometry.js';
import { coarse } from '../render/coarse.js';
import { settled } from './escort-shape.js';
import { fadePaints } from '../render/fade-paint.js';
import { fuse, fusedMaterial } from '../render/merge.js';

/** 원본의 1 이 게임에서 차지하는 길이(m). 가장 큰 적 전투기보다 조금 길다. */
export const as03Scale = 1.6;
/** 앞 끝에서 꼬리날개 끝까지의 길이(m). 거리 단계와 그림판의 크기가 여기에서 정해진다. */
export const as03Long = (7.95 + 4.66) * as03Scale;
/** 둘째와 셋째 단계에서 한자리에 모으는 폭(m). 적의 문턱인 541화소와 181화소에서 2화소와 1.5화소다. */
const grains = [.074, .16];

/** 원본의 좌표를 게임의 축과 크기로 옮긴다. 앞이 -z 인 것을 반 바퀴 돌린다. */
const turned = new T.Matrix4().makeRotationY(Math.PI).scale(new T.Vector3(as03Scale, as03Scale, as03Scale));
/** 무리 하나를 도형 하나로 합친다. 그림자는 이 모형이 드리우지 않으므로 끈다. */
function melt(parts, fused, lens) {
  const rig = new T.Group();
  turned.decompose(parts.position, parts.quaternion, parts.scale);
  rig.add(parts);
  rig.traverse(object => { object.castShadow = false; object.receiveShadow = true; });
  const made = fuse(rig, { fused, leave: new Set(lens ? [lens] : []) });
  if (made.length !== 1 || made[0].material !== fused.material) throw new Error('AS-03 의 재질 하나가 합쳐지지 않았습니다: ' + made.map(({ material }) => material.type));
  return { rig, geometry: mergeVertices(made[0].geometry) };
}
function bounded(geometry) { geometry.computeBoundingBox(); geometry.computeBoundingSphere(); return geometry; }
/** 재질 표의 줄을 16비트 정수로 옮긴다. 셰이더는 그대로 실수로 읽는다. 이 기체에는 바퀴가 없어 뒤 세 칸은 0 이고, 값이 하나라도 달라질 도형은 받지 않는다. */
export function packed(geometry) {
  const { array } = geometry.attributes.part;
  for (let i = 0; i < array.length; i++) {
    const value = array[i];
    if (i % 4 ? value !== 0 : !(Number.isInteger(value) && value >= 0 && value < 512)) throw new Error(`AS-03 의 part 를 정수로 옮길 수 없습니다: ${i}번째 값 ${value}`);
  }
  return geometry.setAttribute('part', new T.BufferAttribute(new Uint16Array(array), 4, false));
}

/** 모든 기체가 함께 쓰는 도형과 재질. 원본 부품은 합친 뒤 남기지 않고, 도중에 실패하면 그때까지 만든 것을 모두 놓는다. */
function build() {
  const { paints, pbr, dispose } = as03Paints(), own = [], keep = each => { own.push(each); return each; }, free = () => { for (const each of own) each.dispose(); };
  try {
    const fused = fusedMaterial('as03', pbr);
    own.push(fused.material, fused.gear);
    const parts = as03Parts(paints), letters = as03Marks(parts, paints);
    let lens;
    parts.traverse(object => { if (object.material === paints.lens) lens = object; });
    const { rig, geometry } = melt(parts, fused, lens), socket = lens.parent, glow = socket.localToWorld(new T.Vector3(0, 0, halo.z));
    // 글자는 획이 한 뼘보다 가늘어 가까운 단계에만 둔다.
    const tiers = [keep(mergeGeometries([geometry, melt(letters, fused).geometry])), ...grains.map(grain => keep(coarse(geometry, grain)))];
    // 먼 단계는 `part` 의 실수 배열을 읽어 만드므로 세 단계가 다 나온 뒤에 줄인다.
    for (const tier of tiers) {
      bounded(packed(tier));
      const { normal, uv } = tier.attributes;
      if (normal) {
        const count = normal.count, nOut = new Int8Array(count * 4), { array, itemSize } = normal;
        for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) nOut[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, array[i * itemSize + c])) * 127);
        tier.setAttribute('normal', new T.BufferAttribute(nOut, 4, true));
      }
      if (uv) {
        const uOut = new Uint16Array(uv.array.length);
        for (let i = 0; i < uv.array.length; i++) uOut[i] = T.DataUtils.toHalfFloat(uv.array[i]);
        tier.setAttribute('uv', Object.assign(new T.BufferAttribute(uOut, uv.itemSize), { isFloat16BufferAttribute: true }));
      }
    }
    const eye = bounded(keep(settled(lens, rig))), flame = bounded(keep(as03Flame().applyMatrix4(turned)));
    return { tiers, eye, flame, glow, paint: fused.material, free };
  } catch (error) {
    free();
    throw error;
  } finally { dispose(); }
}
let shared, users = 0;

const inGame = ([x, y, z]) => new T.Vector3(x, y, z).applyMatrix4(turned);
/**
 * 기체 하나. 돌려준 무리의 자리와 방향은 부르는 쪽의 것이고, `userData.as03` 으로 다룬다.
 * - `show({ level, prior, blend })`: stage.js 의 단계를 그대로 넘긴다. 0~2 모형, 3 그림판, 4 그리지 않음.
 * - `animate(time, strike)`: 초로 적은 전투의 시계와 공격 중인지. 눈의 맥동, 배기 불꽃, 제자리의 작은 흔들림을 원본의 식으로 움직인다.
 * - `face(camera)`: 기체 행렬을 갱신한 뒤 불꽃의 평면을 카메라 쪽으로 돌린다.
 * - `frame`, `shots`: 그림판의 자세를 읽을 무리와, unit-cards.js 의 `film` 에 넘길 조각.
 * - `mounts`: 기총과 두 상자의 앞 끝(`frame` 의 좌표). `materials`: 로딩에서 미리 엮을 재질. `dispose()`: 기체를 놓는다. 마지막 기체가 함께 쓰던 도형도 놓는다.
 */
export function makeAS03() {
  const root = new T.Group(), frame = new T.Group(), own = [];
  let gone = false;
  shared ??= build();
  users++;
  // 조립하다 실패해도 같은 길로 놓는다.
  function dispose() {
    if (gone) return;
    gone = true;
    root.removeFromParent();
    for (const each of own) each.dispose();
    if (--users) return;
    shared.free();
    shared = undefined;
  }
  try {
    const { tiers, eye, flame, glow, paint } = shared, blended = { value: 0 }, fades = fadePaints(blended);
    own.push(fades);
    const entering = fades.prepare(paint, false), leaving = fades.prepare(paint, true), glows = as03Glows();
    own.push(...Object.values(glows));
    const add = (name, object) => { object.name = 'AS-03 ' + name; frame.add(object); return object; };
    root.name = 'AS-03'; frame.name = 'AS-03 frame';
    root.add(frame);
    const body = add('body', new T.Mesh(tiers[0], paint)), prior = add('body fade', new T.Mesh(tiers[1], leaving)), lens = add('eye', new T.Mesh(eye, glows.eye));
    const plume = add('flame', new T.Mesh(flame, glows.flame)), corona = add('halo', new T.Sprite(glows.halo));
    const flameCard = makeAS03FlameCard(glows.flame, as03Scale);
    own.push(flameCard);
    flameCard.mesh.position.z = -flameAt * as03Scale;
    frame.add(flameCard.mesh);
    body.receiveShadow = prior.receiveShadow = true;
    prior.visible = false;
    plume.position.z = -flameAt * as03Scale;
    corona.position.copy(glow); corona.scale.set(halo.wide * as03Scale, halo.wide * as03Scale, 1);

    root.userData.as03 = {
      long: as03Long, frame, tiers, materials: [paint, entering, leaving, glows.eye, glows.halo, glows.flame],
      shots: [{ frame, meshes: [new T.Mesh(tiers.at(-1), paint), new T.Mesh(eye, glows.eye)], length: as03Long, sky: true }],
      mounts: Object.fromEntries(Object.entries(mounts).map(([name, at]) => [name, inGame(at)])),
      show({ level, prior: before, blend }) {
        const fading = blend >= 0, model = level < tiers.length, old = fading && before < tiers.length;
        const alive = level <= tiers.length || fading && before <= tiers.length, card = alive && !model && !old;
        blended.value = fading ? blend : 0;
        body.visible = model; prior.visible = old; lens.visible = model || old;
        if (model) { body.geometry = tiers[level]; body.material = fading ? entering : paint; }
        if (old) prior.geometry = tiers[before];
        plume.visible = alive && !card;
        flameCard.mesh.visible = card;
        corona.visible = alive;
      },
      animate(time, strike = false) {
        const pulse = 1.42 + Math.sin(time * 3.8) * .24 + (strike ? .65 : 0);
        const stretch = (strike ? 1.55 : .95) * (.92 + Math.sin(time * 38) * .08);
        glows.eye.emissiveIntensity = pulse;
        glows.halo.opacity = strike ? .88 : .48 + (pulse - 1.2) * .35;
        plume.scale.z = stretch;
        flameCard.setStretch(stretch);
        frame.position.y = Math.sin(time * 1.5) * .12 * as03Scale;
      },
      face(camera) {
        if (flameCard.mesh.visible) flameCard.update(camera);
      },
      dispose,
    };
    return root;
  } catch (error) {
    dispose();
    throw error;
  }
}
