// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건) · [신의 지팡이](../../../design/BATTLE-CANON.md#신의-지팡이)
// 신의 지팡이의 구름은 덩이 112개다. 구름이 화면에 걸치면 그림에 드는 덩이만, 있던 차례 그대로 보낸다. 아직 솟지 않았거나 다 흩어진 덩이도 보내지 않는다.
// 덩이의 자리, 크기, 도는 각은 정점 셰이더(rods.js 의 cloudVertex)와 같은 식으로 셈한다. 한쪽을 고치면 다른 쪽도 고친다. 둘이 같은지는 verification/glsl/effects.test.mjs 가 본다.
import * as T from 'three';
import { view } from '../render/effect-view.js';
import { levels, steps } from '../render/puff-rim.js';

const sides = 8, cells = 8, wide = cells * sides, slack = .05;
/** 판의 가운데에서 모서리까지. 판의 크기가 1일 때다. */
const farthest = Math.SQRT1_2;
const { cos, exp, floor, log, log2, max, min, sin, sqrt } = Math;
const mix = (a, b, share) => a + (b - a) * share, smooth = (low, high, x) => { const t = min(1, max(0, (x - low) / (high - low))); return t * t * (3 - 2 * t); };
/** 지금 재는 덩이: 착탄점에서의 자리, 크기, 도는 각, 가장자리의 문턱, 그림의 칸. */
const lump = { x: 0, y: 0, z: 0, size: 0, spin: 0, least: 0, cell: 0 };

/** `at` 에서 시작하는 덩이의 `t`초 뒤를 `lump` 에 적는다. 그리지 않는 덩이면 거짓이다. */
function measure({ fireball, cloud }, look, form, at, t, way) {
  const kind = look[at], turn = look[at + 1], part = look[at + 2], deep = look[at + 3], big = form[at], seed = form[at + 1], cx = cos(turn), cz = sin(turn), { life } = cloud;
  if (t <= 0 || t - form[at + 2] * .35 <= 0 && kind > 1.5) return false;
  const gone = kind < .5 ? smooth(life * .52, life, t + seed * .8) : kind < 1.5 ? smooth(life * .46, life * .92, t - part * 1.2 + seed) : smooth(life * .34, life * .8, t + seed * 1.6);
  if (gone >= 1) return false;
  const grown = 1 - exp(-9 * t);
  let x, y, z, size = big;
  if (kind > 1.5) {
    const gust = .62 + .2 * sin(turn * 2 + way) + .16 * sin(turn * 5 - way * 2) + .12 * sin(turn * 9 + way * 3), out = cloud.base * part * gust * (1 - exp(-1.9 * max(0, t - .08))) + part * gust * t * .8;
    size *= .35 + .95 * (1 - exp(-1.5 * t));
    x = cx * out; y = size * (.16 + .16 * deep) + .35 * t * deep; z = cz * out;
  } else {
    const ball = fireball * grown, up = part * 1.7 - .55, flat = sqrt(max(0, 1 - up * up)), near = ball * (kind < .5 ? min(1, deep) : .5) * .74, fx = cx * flat * near, fy = up * near + ball * .62, fz = cz * flat * near;
    const late = max(0, t - .3), rise = 1 - exp(-late * .95), high = mix(ball * .62, cloud.height + late * .55, rise);
    if (kind < .5) {
      const roll = part * 6.283 - 2.6 * log(1 + late * .7), out = cloud.cap * (.5 + .5 * rise) + late * .35, thick = cloud.roll * deep, inner = deep < .45, side = inner ? out * deep * 1.9 : out + thick * cos(roll), share = smooth(.25, 1.7, t);
      x = mix(fx, cx * side, share); y = mix(fy, inner ? high + 5 - deep * 5 : high + thick * .8 * sin(roll) + (1 - deep) * 4, share); z = mix(fz, cz * side, share);
      size *= .55 + .45 * grown + .035 * t;
    } else {
      const waist = cloud.stem * (.45 + 1.1 * (Math.abs(part - .45) * 1.6) ** 2), sway = sin(part * 4 + way + t * .22) * 1.3 * part, share = smooth(.2, 1.1, t);
      x = mix(fx, cx * waist * deep + sway, share); y = mix(fy, 2 + part * max(0, high - 5), share); z = mix(fz, cz * waist * deep + sway * .5, share);
      size *= (.45 + .55 * grown) * (.8 + .5 * Math.abs(part - .45));
    }
  }
  lump.x = x * cloud.grow; lump.y = y * cloud.grow; lump.z = z * cloud.grow; lump.size = size * cloud.grow;
  lump.spin = seed * 40 + t * (seed - .5) * .35; lump.least = .15 + gone * .75; lump.cell = floor(seed * 7.99);
  return true;
}

/** 여덟모의 꼭짓점을 화면의 가로(`right`)와 세로(`up`)로 잰 값이 가장 큰 곳. `line` 은 표의 줄이다. */
function reach(table, line, right, up) {
  const c = cos(lump.spin), s = sin(lump.spin), across = right * c + up * s, along = up * c - right * s;
  let most = -Infinity;
  for (let k = 0, at = (line * wide + lump.cell * sides) * 2; k < sides; k++, at += 2) most = max(most, across * table[at] + along * table[at + 1]);
  return most * lump.size;
}
/** `lump` 가 그리는 그림에 드는가. 본 화면에서는 셰이더가 그리는 여덟모로, 다른 카메라에서는 여덟모를 담는 공으로 본다. */
function inside({ planes }, spot, table, main) {
  const x = spot.x + lump.x, y = spot.y + lump.y, z = spot.z + lump.z, ball = lump.size * farthest;
  let crossing = false;
  // 셰이더가 깊이를 앞으로 당기므로 먼 면(4)은 보지 않는다.
  for (let i = 0; i < 6; i++) if (i !== 4) {
    const { normal, constant } = planes[i], off = normal.x * x + normal.y * y + normal.z * z + constant;
    if (off < -ball - slack) return false;
    if (off < ball) crossing = true;
  }
  if (!crossing || !main || !table) return true;
  const { elements: v } = view.camera.matrixWorldInverse, away = -(v[2] * x + v[6] * y + v[10] * z + v[14]), level = max(0, log2(cellSide / max(lump.size * view.scale / max(away, .01), .01)) + .1);
  const row = lump.least >= steps[3] ? 3 : lump.least >= steps[2] ? 2 : lump.least >= steps[1] ? 1 : 0, one = floor(min(levels - 1, max(0, level - 1e-3))) * steps.length + row, two = floor(min(levels - 1, level + 1e-3)) * steps.length + row;
  for (let i = 0; i < 6; i++) if (i !== 4) {
    const { normal, constant } = planes[i], right = normal.x * v[0] + normal.y * v[4] + normal.z * v[8], up = normal.x * v[1] + normal.y * v[5] + normal.z * v[9];
    if (normal.x * x + normal.y * y + normal.z * z + constant + max(reach(table, one, right, up), one === two ? -Infinity : reach(table, two, right, up)) < -slack) return false;
  }
  return true;
}
let cellSide = 1;

/** `mesh` 의 덩이를 그릴 때마다 고른다. `whole` 은 모든 덩이의 `look` 과 `form` 을 담은 도형이고, 메시는 고른 덩이만 담는 도형을 따로 갖는다. `pickAtDraw` 를 건 뒤에 부른다. 로딩 때 한 번이다. */
export function pickLumps(mesh, whole, rods, { spot, age, way, rim }) {
  const { array: look } = whole.getAttribute('look'), { array: form } = whole.getAttribute('form'), most = look.length / 4, geometry = new T.InstancedBufferGeometry(), sees = mesh.intersectsFrustum;
  const [looks, forms] = [look, form].map(from => new T.InstancedBufferAttribute(from.slice(), 4).setUsage(T.DynamicDrawUsage));
  geometry.setIndex(whole.index);
  for (const name of ['position', 'corner']) geometry.setAttribute(name, whole.getAttribute(name));
  geometry.setAttribute('look', looks); geometry.setAttribute('form', forms);
  geometry.boundingSphere = whole.boundingSphere; geometry.instanceCount = most;
  mesh.geometry = geometry;
  mesh.intersectsFrustum = from => {
    if (!sees(from)) return false;
    const main = view.holds(from), table = rim?.rim.value.image?.data;
    cellSide = rim?.cellSide.value ?? 1;
    let n = 0, other = false;
    for (let i = 0; i < most; i++) {
      const at = i * 4, to = n * 4;
      if (!view.rehearsing && !(measure(rods, look, form, at, age.value, way.value) && inside(from, spot.value, table, main))) continue;
      for (let k = 0; k < 4; k++) if (looks.array[to + k] !== look[at + k] || forms.array[to + k] !== form[at + k]) { looks.array[to + k] = look[at + k]; forms.array[to + k] = form[at + k]; other = true; }
      n++;
    }
    if (other) looks.needsUpdate = forms.needsUpdate = true;
    geometry.instanceCount = n;
    return n > 0;
  };
}
