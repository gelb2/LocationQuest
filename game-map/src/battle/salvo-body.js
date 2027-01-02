// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보) · [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 순항 미사일의 몸체를 하나마다 끝, 화면 밖, 건물에 가림, 거리 단계의 차례로 고른다. 먼 것은 유닛의 그림판과 같은 드로우콜에 놓는다. 나는 길은 셰이더(salvo-art.js)와 같은 식으로 셈한다.
import * as T from 'three';
import { MeshStandardMaterial } from '../render/three.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { rules } from '../world-real/lod.js';
import { coarse } from '../render/coarse.js';
import { pickAtDraw, view } from '../render/effect-view.js';
import { sheet } from './salvo-paint.js';
import { coverOf, openStage } from '../render/stage.js';
import { sightOf } from '../render/unit-draw-sight.js';

/** 모형의 길이(m)와, 가운데에서 가장 먼 정점까지의 거리(m). */
export const long = 11;
const reach = long * .51;
/** 단계마다 한자리에 모으는 폭(m). 둘째 단계의 앞 문턱(541화소)에서 2화소, 셋째 단계의 앞 문턱(181화소)에서 1.6화소다. */
const grains = [0, .04, .1];
/** 활처럼 솟는 높이(m). */
export const arch = 30;
/** 줄기 `i` 의 길에서 `u` 자리를 `out` 에 적는다. 셰이더의 bandPosition 과 같은 식이다. `origin` 과 `tip` 은 줄기 두 끝의 배열이다. */
export function pathAt(out, origin, tip, i, u) {
  const at = i * 4;
  out.x = origin[at] + (tip[at] - origin[at]) * u;
  out.y = origin[at + 1] + (tip[at + 1] - origin[at + 1]) * u + arch * 4 * u * (1 - u);
  out.z = origin[at + 2] + (tip[at + 2] - origin[at + 2]) * u;
  return out;
}
/** 그림판에 곱하는 밝기. 미사일은 제 식으로 빛을 셈한다(salvo-art.js). 정오의 해 9, 하늘빛 1.1, 환경 1.6에서 그림판의 식이 내는 밝기를 그 식의 밝기에 맞춘다. */
const dim = .6;
/** 빈 목록의 네모가 서는 먼 자리(m). 무한대로 두면 눈의 면과 나란한 축에서 0을 곱해 NaN 이 되고, 어느 면에도 걸리지 않아 지도 밖을 보아도 그린다. */
const nowhere = 1e9;
const flights = [];
const spot = new T.Vector3();
let tiers;

/** 동체의 그림은 배 밑에서 한 바퀴를 돌아 만난다. 만나는 자리의 두 정점을 하나로 모으면 그림 전체가 배 밑의 한 줄에 눌리므로 다른 부품으로 적어 둔다. */
function seamed(model) {
  const { uv } = model.attributes, part = new Float32Array(uv.count * 4), end = 1 - (sheet.hull[1] + sheet.hull[3]) / sheet.size, made = model.clone();
  for (let i = 0; i < uv.count; i++) part[i * 4] = Math.abs(uv.getY(i) - end) < 1e-4 ? 1 : 0;
  return made.setAttribute('part', new T.BufferAttribute(part, 4));
}
/** 단계마다의 도형. 네 칸이 함께 쓴다. 길이가 1 인 모형에 맞춰 폭을 줄인다. */
function tiersOf(model) {
  if (tiers?.[0] !== model) { const parts = seamed(model); tiers = grains.map(grain => grain ? coarse(parts, grain / long) : model); }
  return tiers;
}

/** 한 묶음(`count` 발)의 몸체. `origin` 과 `tip` 은 줄기의 두 끝, `age` 는 지난 시간, `travel` 은 한 발이 나는 시간(초), `fastest` 는 빠르기(m/초), `flame` 은 같은 묶음의 불꽃 메시다. 불꽃이 켜져 있는 동안만 몸체를 고른다. 단계마다 메시 하나를 준다. */
export function missileBodies({ model, flame, origin, tip, age, travel, fastest, count, paint, end, name }) {
  const lists = tiersOf(model).map(shape => {
    const each = new T.InstancedBufferGeometry(), rows = new T.InstancedInterleavedBuffer(new Float32Array(count * 9), 9).setUsage(T.DynamicDrawUsage), box = new Float64Array(6);
    each.setIndex(shape.index);
    for (const key of ['position', 'normal', 'uv']) each.setAttribute(key, shape.getAttribute(key));
    each.setAttribute('origin', new T.InterleavedBufferAttribute(rows, 4, 0)); each.setAttribute('tip', new T.InterleavedBufferAttribute(rows, 4, 4)); each.setAttribute('share', new T.InterleavedBufferAttribute(rows, 1, 8));
    each.instanceCount = count; each.boundingSphere = new T.Sphere();
    const mesh = new T.Mesh(each, paint), list = { mesh, rows, box, count: 0 };
    mesh.name = name;
    pickAtDraw(mesh, end, fastest, into => into.set(box));
    empty(list);
    return list;
  });
  const flight = { lists, flame, origin: origin.array, tip: tip.array, age, travel, fastest, stages: Array.from({ length: count }, () => openStage(rules.missile, long, 0)) };
  flights.push(flight);
  return flight;
}
function empty(list) { list.count = 0; list.box.fill(nowhere, 0, 3); list.box.fill(-nowhere, 3); }
/** 목록을 닫고 메시에 넘긴다. 감싸는 공은 담은 몸체의 네모에서 셈한다. */
function settle({ mesh, rows, box, count }) {
  const { geometry } = mesh, { boundingSphere: ball } = geometry;
  mesh.visible = count > 0; geometry.instanceCount = count; rows.needsUpdate = count > 0;
  if (!count) return;
  ball.center.set((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2);
  ball.radius = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2;
}
function enter({ rows: { array }, box, count }, { origin, tip }, i, share, x, y, z) {
  const at = count * 9, from = i * 4;
  for (let k = 0; k < 4; k++) { array[at + k] = origin[from + k]; array[at + 4 + k] = tip[from + k]; }
  array[at + 8] = share;
  box[0] = Math.min(box[0], x - reach); box[1] = Math.min(box[1], y - reach); box[2] = Math.min(box[2], z - reach);
  box[3] = Math.max(box[3], x + reach); box[4] = Math.max(box[4], y + reach); box[5] = Math.max(box[5], z + reach);
}
/** 배기구의 불만 담은 도형과 그 나머지. 불은 스스로 빛나는 것으로 찍는다. 그림에서 불이 차지하는 네모는 셰이더와 같다. */
function parted(shape) {
  const { index, attributes: { uv } } = shape, made = [[], []], [left, top, wide, high] = sheet.fire, fire = [left - 4, sheet.size - top - high - 4, left + wide + 4, sheet.size - top + 4].map(value => value / sheet.size);
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), u = uv.getX(a), v = uv.getY(a);
    made[u > fire[0] && v > fire[1] && u < fire[2] && v < fire[3] ? 1 : 0].push(a, index.getX(i + 1), index.getX(i + 2));
  }
  return made.map(order => { const each = shape.clone(); each.setIndex(order); return each; });
}
/** 모든 묶음의 몸체를 고르고 먼 것을 그림판으로 놓는 쪽(unit-cards.js 의 `accompany`). 묶음을 만든 뒤 한 번 연다. `picture` 는 표면 그림이다. */
export function openMissiles({ picture, lifetime }) {
  const [body, burner] = parted(tiers.at(-1)), sized = new T.Matrix4().makeScale(long, long, long);
  const paints = [new MeshStandardMaterial({ map: picture, roughness: .38, metalness: .1 }), new MeshStandardMaterial({ color: 0, emissive: '#ffffff', emissiveMap: picture, emissiveIntensity: 4 })];
  const meshes = [body, burner].map((shape, i) => { const mesh = new T.Mesh(shape, paints[i]); mesh.matrixWorld.copy(sized); return mesh; });
  const sight = sightOf(), ball = new Float64Array([0, 0, 0, reach]), eye = new T.Vector3(), pose = new T.Matrix4(), { picture: card, gone } = rules.missile;
  let pictured;
  const free = () => { for (const each of [body, burner, ...paints]) each.dispose(); };
  lifetime.defer(() => { free(); for (const { lists } of flights) for (const { mesh } of lists) { mesh.geometry.dispose(); mesh.material.dispose(); } flights.length = 0; tiers = undefined; });

  /** `i` 번째 발의 자리를 `ball` 에, 자세를 `pose` 에 적는다. 셰이더의 bandPosition, tangentAt 과 같은 식이다. */
  function aim({ origin, tip }, i, u) {
    const at = i * 4, dx = tip[at] - origin[at], dy = tip[at + 1] - origin[at + 1], dz = tip[at + 2] - origin[at + 2], rise = dy + arch * (4 - 8 * u);
    pathAt(spot, origin, tip, i, u);
    const x = ball[0] = spot.x, y = ball[1] = spot.y, z = ball[2] = spot.z;
    const far = Math.hypot(dx, rise, dz) || 1, ax = dx / far, ay = rise / far, az = dz / far, flat = Math.hypot(ax, az) || 1, sx = az / flat, sz = -ax / flat;
    const ux = ay * sz, uy = az * sx - ax * sz, uz = -ay * sx, lean = .34 * Math.sin(origin[at + 3] * 23 + u * 3.4), c = Math.cos(lean), s = Math.sin(lean);
    pose.set(sx * c + ux * s, ux * c - sx * s, ax, x, uy * s, uy * c, ay, y, sz * c + uz * s, uz * c - sz * s, az, z, 0, 0, 0, 1);
  }
  function place(flight, i, u, cards, camera) {
    aim(flight, i, u);
    const x = ball[0], y = ball[1], z = ball[2], state = flight.stages[i], { lists, age, fastest } = flight, away = Math.max(1, Math.hypot(x - eye.x, y - eye.y, z - eye.z));
    state.see(view.pixels(long, x, y, z) * away / long, away, age.value, pictured !== undefined);
    const { level, prior, blend } = state;
    if (level >= gone && blend < 0 || !sight.holds(ball, 0) || coveredByBuildings(camera, x - reach, y - reach, z - reach, x + reach, y + reach, z + reach, fastest)) return;
    if (level < lists.length) { enter(lists[level], flight, i, blend < 0 ? 1 : blend, x, y, z); lists[level].count++; }
    if (blend >= 0 && prior < lists.length) { enter(lists[prior], flight, i, -blend, x, y, z); lists[prior].count++; }
    const cover = pictured === undefined ? 0 : coverOf(state, card);
    if (cover) cards.put(pictured, pose, cover, 0, dim);
  }
  return {
    /** 단계마다의 몸체. 모두 그릴 목록에 넣는다. */
    get meshes() { return flights.flatMap(({ lists }) => lists.map(({ mesh }) => mesh)); },
    shots: [{ meshes, length: long, sky: true }],
    take(ids) { [pictured] = ids; free(); },
    arrange(cards, camera) {
      if (view.rehearsing) return;
      eye.setFromMatrixPosition(camera.matrixWorld);
      sight.take(camera);
      for (let f = 0; f < flights.length; f++) {
        const flight = flights[f], { lists, stages, origin, tip, age, travel, flame } = flight;
        if (!flame.visible) { for (let k = 0; k < lists.length; k++) lists[k].mesh.visible = false; continue; }
        for (let k = 0; k < lists.length; k++) empty(lists[k]);
        for (let i = 0; i < stages.length; i++) {
          const u = (age.value - origin[i * 4 + 3]) / travel;
          if (u >= 0 && u < 1 + Math.min(0, tip[i * 4 + 3])) place(flight, i, u, cards, camera); else stages[i].renew();
        }
        for (let k = 0; k < lists.length; k++) settle(lists[k]);
      }
    },
  };
}
