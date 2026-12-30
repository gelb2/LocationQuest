// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 먼지, 잔조각, 불길, 대공포 연기의 줄(값 16개). 줄은 돌려 쓰는 보관소에 적고, 폭발 하나마다 솟는 높이와 다 커진 크기까지 담은 네모를 둔다.
// 화면에 드는 폭발의 줄 가운데 지금 살아 있는 것만 칸의 차례 그대로 모아 GPU 로 보낸다. 차례가 같아 겹치는 그림도 같다. 버퍼와 표는 모두 로딩 때 만든다.
import * as T from 'three';
import { view } from '../render/effect-view.js';

const width = 16, names = ['from', 'go', 'look', 'tint'];
/** 이 거리(m)와 시간(초) 안에 난 줄은 한 폭발이다. */
export const together = { apart: 12, within: .5 };

/** GPU 로 보내는 줄. 앞 장과 달라진 구간만 올린다. */
export function rowList(geometry, most, effect) {
  const data = new Float32Array(most * width), buffer = new T.InstancedInterleavedBuffer(data, width).setUsage(T.DynamicDrawUsage), range = { start: 0, count: 0 };
  names.forEach((name, i) => geometry.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, i * 4)));
  // 한 점에서 잇달아 난 줄을 가르는 표시. 앞의 값 열 개(뿌리, 태어난 시각, 방향, 수명, 크기 둘)가 모두 같은 두 줄만 한 덩이다. 장면 검사가 읽는다.
  geometry.userData.rows = { data, width, same: 10, effect };
  let count = 0, low = Infinity, high = -1;
  return {
    begin() { count = 0; low = Infinity; high = -1; },
    take(from, at) {
      const to = count++ * width;
      let other = false;
      for (let k = 0; k < width; k++) if (data[to + k] !== from[at + k]) { data[to + k] = from[at + k]; other = true; }
      if (other) { if (to < low) low = to; high = to + width; }
    },
    get count() { return count; },
    end() {
      if (high < 0) return;
      // 아직 올리지 않은 구간이 남았으면 함께 올린다.
      if (buffer.updateRanges.length) { low = Math.min(low, range.start); high = Math.max(high, range.start + range.count); }
      range.start = low; range.count = high - low;
      buffer.updateRanges.length = 0; buffer.updateRanges.push(range);
      buffer.needsUpdate = true;
    },
  };
}

/** 네모(x0, y0, z0, x1, y1, z1)를 감싸는 공을 적는다. */
function enclose(ball, box) {
  ball.center.set((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2);
  ball.radius = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2;
}
const empty = box => { box[0] = box[1] = box[2] = Infinity; box[3] = box[4] = box[5] = -Infinity; };
function widen(box, from, at) {
  for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], from[at + k]); box[k + 3] = Math.max(box[k + 3], from[at + k + 3]); }
}

/**
 * `mesh` 가 그리는 줄 `most` 개의 보관소. `reach(줄, 자리, 네모)` 는 줄 하나가 사라질 때까지 닿는 네모를 적는다. `end` 는 끝(m)이다.
 * `effect` 는 같은 곳에 따로 생기는 불길과 먼지를 장면 검사에서 구분하는 이름이다.
 * `sight` 는 건카메라가 그리는 같은 줄의 메시다. 본 화면에 들지 않은 줄까지 뒤에 이어 모두 그린다.
 * `faint` 는 눈앞에서 옅어지는 줄의 규칙 { from, gone }이다. 깊이 `from` m 안에 걸친 폭발은 장마다 줄을 하나씩 보아 `gone(줄, 자리, 시각)` 이 참인 것을 뺀다.
 * `trim` 이면 본 화면에 걸친 폭발은 줄마다 제 네모를 견주어, 사라질 때까지 화면 밖인 줄을 본 화면에 보내지 않는다. 불투명해 차례가 그림을 바꾸지 않는 묶음에만 켠다. 뺀 줄은 뒤에 이어 두어 물의 거울 같은 다른 카메라는 전처럼 모두 그린다. `faint` 와 함께 쓰지 않는다.
 */
export function effectRows(mesh, most, reach, end, { sight, faint, trim = false, effect } = {}) {
  const data = new Float32Array(most * width), boxes = new Float64Array(most * 6), roots = new Float64Array(most * 3), since = new Float64Array(most), until = new Float64Array(most), fastest = new Float64Array(most);
  const first = new Int32Array(most), sizes = new Int32Array(most), shown = new Uint8Array(most), lost = new Uint8Array(most), box = new Float64Array(6), whole = new Float64Array(6);
  const { geometry } = mesh, list = rowList(geometry, most, effect), ball = mesh.boundingSphere = geometry.boundingSphere = new T.Sphere();
  if (sight) { for (const name of names) sight.geometry.setAttribute(name, geometry.getAttribute(name)); sight.geometry.userData.rows = geometry.userData.rows; sight.boundingSphere = sight.geometry.boundingSphere = new T.Sphere(); sight.geometry.instanceCount = 0; sight.visible = false; }
  const ends = new Float64Array(most);
  // `wake` 는 아직 태어나지 않아 빼 둔 줄 가운데 가장 이른 것의 시각이다. 그때 다시 모은다.
  let at = 0, used = 0, head = 0, groups = 0, wake = Infinity, changed = true;
  // `front` 는 본 화면에 보내는 줄, `all` 은 뒤에 이은 줄까지 더한 수다.
  let front = 0, all = 0;
  geometry.instanceCount = 0;
  // `reaches` 는 줄마다의 네모, `framed` 는 폭발의 줄을 마지막으로 견준 시야(`view.sight`), `cut` 은 그때 뺀 줄의 수다.
  const reaches = trim ? new Float64Array(most * 6) : undefined, framed = trim ? new Float64Array(most) : undefined, cut = trim ? new Int32Array(most) : undefined;
  if (trim) {
    const { onBeforeRender: before } = mesh;
    mesh.intersectsFrustum = from => (front > 0 || !view.holds(from)) && from.intersectsSphere(ball);
    mesh.onBeforeRender = function (renderer, scene, camera, shape, material, group) {
      // 한 줄만 그려 보는 준비 그림(world-real/tile-warm.js)이 바꿔 둔 수는 그대로 둔다.
      if (geometry.instanceCount === front || geometry.instanceCount === all) geometry.instanceCount = camera === view.camera ? front : all;
      before.call(this, renderer, scene, camera, shape, material, group);
    };
  }

  const nth = i => (head + i) % most;
  /** 가장 오래된 폭발의 첫 줄을 새 줄에 내준다. */
  function giveUp() {
    first[head]++; used--;
    if (--sizes[head]) return;
    head = nth(1); groups--;
  }
  function open(x, y, z, birth) {
    const g = nth(groups++);
    first[g] = at; sizes[g] = shown[g] = fastest[g] = 0; since[g] = birth; until[g] = -Infinity;
    roots[g * 3] = x; roots[g * 3 + 1] = y; roots[g * 3 + 2] = z;
    boxes.fill(Infinity, g * 6, g * 6 + 3); boxes.fill(-Infinity, g * 6 + 3, g * 6 + 6);
    if (trim) cut[g] = 0;
    return g;
  }
  function groupOf(x, y, z, birth) {
    const g = nth(groups - 1);
    // 보관소의 끝에서는 나눈다. 한 폭발의 줄은 늘 이어져 있다.
    const joins = groups && at && Math.abs(birth - since[g]) < together.within && Math.hypot(x - roots[g * 3], y - roots[g * 3 + 1], z - roots[g * 3 + 2]) < together.apart;
    return joins ? g : open(x, y, z, birth);
  }
  /** 폭발마다 보이는지 다시 고른다. 하나라도 달라졌으면 줄을 다시 모은다. */
  function choose(now) {
    // 한 폭발 안에서도 먼저 사라지는 줄이 있다. 보내는 줄의 4분의 1이 사라졌으면 다시 모은다.
    let over = 0;
    for (let i = 0, { count } = list; i < count; i++) if (ends[i] <= now) over++;
    if (over * 4 > list.count || wake <= Math.fround(now)) changed = true;
    while (groups && until[head] <= now) { if (shown[head]) changed = true; used -= sizes[head]; head = nth(1); groups--; }
    for (let i = 0; i < groups; i++) {
      const g = nth(i), k = g * 6, state = until[g] <= now ? 0 : view.sees(boxes[k], boxes[k + 1], boxes[k + 2], boxes[k + 3], boxes[k + 4], boxes[k + 5], end, fastest[g]) ? 2 : 1;
      if (state !== shown[g]) { shown[g] = state; changed = true; }
      if (faint && state === 2) weed(g, now);
      if (trim && state === 2 && (view.rehearsing || framed[g] !== view.sight)) trimRows(g);
    }
  }
  /** 폭발 `g` 의 줄 가운데 사라질 때까지 화면 밖인 것을 표시한다. 시야도 줄도 그대로면 앞 장의 표시를 쓴다. 폭발이 화면에 다 들고 뺀 줄도 없으면 줄을 보지 않는다. */
  function trimRows(g) {
    framed[g] = view.rehearsing ? -1 : view.sight;
    const inside = view.frames(boxes, g * 6) === 2;
    if (inside && !cut[g]) return;
    cut[g] = 0;
    for (let row = first[g], stop = row + sizes[g]; row < stop; row++) {
      const gone = !inside && view.frames(reaches, row * 6) === 0 ? 1 : 0;
      cut[g] += gone;
      if (gone !== lost[row]) { lost[row] = gone; changed = true; }
    }
  }
  /** 폭발 `g` 의 줄 가운데 셰이더가 다 지울 것을 표시한다. 하나라도 달라졌으면 줄을 다시 모은다. */
  function weed(g, now) {
    const k = g * 6, near = view.nearest(boxes[k], boxes[k + 1], boxes[k + 2], boxes[k + 3], boxes[k + 4], boxes[k + 5]) < faint.from;
    for (let row = first[g], stop = row + sizes[g]; row < stop; row++) {
      const gone = near && faint.gone(data, row * width, now) ? 1 : 0;
      if (gone !== lost[row]) { lost[row] = gone; changed = true; }
    }
  }
  /** 상태가 `state` 인 폭발의 줄을 잇는다. `out` 이 1이면 빼기로 표시한 줄만 잇는다. */
  function gather(state, start, now, out = 0) {
    // 줄의 시각은 GPU 와 같은 소수로 적혀 있다. 셰이더가 그리기 시작하는 바로 그 장부터 보낸다.
    const clock = Math.fround(now);
    for (let i = 0; i < groups; i++) {
      const g = nth((start + i) % groups);
      if (shown[g] !== state || out && !cut[g]) continue;
      widen(whole, boxes, g * 6);
      for (let row = first[g], stop = row + sizes[g]; row < stop; row++) {
        const birth = data[row * width + 3], end = birth + data[row * width + 7];
        if (end <= now || lost[row] !== out) continue;
        if (birth > clock) { if (birth < wake) wake = birth; continue; }
        ends[list.count] = end; list.take(data, row * width);
      }
    }
  }
  return {
    data,
    /** from, go, look, tint 의 차례로 적는다. */
    put(x, y, z, birth, vx, vy, vz, life, a, b, c, d, red, green, blue, w) {
      if (used === most) giveUp();
      const i = at * width;
      data[i] = x; data[i + 1] = y; data[i + 2] = z; data[i + 3] = birth;
      data[i + 4] = vx; data[i + 5] = vy; data[i + 6] = vz; data[i + 7] = life;
      data[i + 8] = a; data[i + 9] = b; data[i + 10] = c; data[i + 11] = d;
      data[i + 12] = red; data[i + 13] = green; data[i + 14] = blue; data[i + 15] = w;
      const g = groupOf(x, y, z, birth);
      reach(data, i, box);
      for (let k = 0; k < 3; k++) { boxes[g * 6 + k] = Math.min(boxes[g * 6 + k], box[k]); boxes[g * 6 + k + 3] = Math.max(boxes[g * 6 + k + 3], box[k + 3]); }
      if (trim) { for (let k = 0; k < 6; k++) reaches[at * 6 + k] = box[k]; framed[g] = -1; }
      sizes[g]++; used++; lost[at] = 0;
      until[g] = Math.max(until[g], birth + life);
      fastest[g] = Math.max(fastest[g], Math.hypot(vx, vy, vz));
      at = (at + 1) % most;
      changed = true;
    },
    /** 카메라가 정해진 뒤 한 장에 한 번 부른다. */
    look(now) {
      choose(now);
      if (!changed) return;
      changed = false;
      // 칸 번호가 가장 작은 폭발부터 모은다.
      let start = 0;
      for (let i = 1; i < groups; i++) if (first[nth(i)] < first[nth(start)]) start = i;
      list.begin(); empty(whole); wake = Infinity;
      gather(2, start, now);
      front = geometry.instanceCount = list.count;
      if (trim) gather(2, start, now, 1);
      all = list.count;
      mesh.visible = all > 0;
      if (all) enclose(ball, whole);
      if (sight) {
        gather(1, start, now);
        sight.geometry.instanceCount = list.count;
        sight.visible = list.count > 0;
        if (list.count) enclose(sight.boundingSphere, whole);
      }
      list.end();
    },
    /** 셰이더를 엮는 준비 그림. 보이지 않는 줄 하나를 `spot` 에 둔다. */
    rehearse(spot) {
      ball.center.copy(spot); ball.radius = 1;
      geometry.instanceCount = front = all = 1; mesh.visible = changed = true;
      if (sight) { sight.boundingSphere.copy(ball); sight.geometry.instanceCount = 1; sight.visible = true; }
    },
    /** 줄 수: 살아 있는 폭발, 적은 줄, 본 화면에 보내는 줄. */
    counts: () => ({ groups, rows: used, sent: front }),
  };
}
