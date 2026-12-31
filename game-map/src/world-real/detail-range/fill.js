// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) · [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 거리와 시야에 들고 건물에 가리지 않은 칸에서 물건마다의 단계를 골라, 모형은 저마다의 메시에, 먼 것은 상자 묶음에 적는다.
import * as THREE from 'three';
import { sendRange } from '../prop-sets.js';
import { lasting } from './crowds.js';
import { build } from './models.js';
import { detailReach as reach } from './names.js';

const posts = new Set(['Utility poles', 'Street lamps', 'Signal light', 'Street boxes', 'Car paint']);
/** 위에서 본 지도에서 확대하기 전에는 한 화소보다 작은 것. */
const tiny = new Set(['Sleepers', 'Utility poles', 'Street boxes', 'Shelter glass', 'Signal light']);

/** `crowds` 는 crowds.js의 묶음들, `sight` 는 화면(cell-sight.js), `boxes` 는 이 조각이 상자를 적는 자리(boxes.js)다. */
export function crowdFiller({ crowds, queue, sightline, carRadius, sight, boxes, offset }) {
  let dither = 0, waits = false, partial, checked;
  // 아직 모양을 모르는 것이 섞인 칸은 경계가 있는 첫 물건을 보낼 때 한 번만 견준다.
  function hidesKnown(view) {
    if (!checked) { checked = true; return crowds.behind.hides(view, partial); }
    return partial.hidden;
  }
  /** 단계 `step` 을 그릴지와 점묘 값을 정한다. 그리지 않으면 거짓이고, 다 나타난 것은 0이다. */
  function stands(edges, step) {
    const before = step ? edges[step - 1] : undefined, own = edges[step];
    // 두 거리가 같으면 사이의 단계는 없다.
    if (own.fade <= 0 || before && (before.fade >= 1 || before.spec.metres >= own.spec.metres)) return false;
    dither = before?.fade > 0 ? -1 - before.fade : own.fade < 1 ? 1 + own.fade : 0;
    return true;
  }
  /** 위에서 본 지도: 명소의 마지막 단계는 어디에나, 나머지는 보는 곳 둘레에만 세운다. 시설은 화면의 화소로 단계를 고르고(`seen` 은 같은 크기로 보이는 거리), 단계를 거리로만 적은 것은 200m보다 멀리 서는 단계만 세운다. 상자를 모형에서 구하는 것은 세우지 않는다. 위에서 보느라 모형을 만들지 않게 한다. */
  function standsBelow({ steps, street, end, derived }, edges, step, { eye, seen }) {
    dither = 0;
    if (end.metres > lasting) return true;
    if (derived) return false;
    const near = Math.hypot(edges[0].x - eye.x, edges[0].z - eye.z), last = steps.length > 1 && step === steps.length - 1;
    if (!street) return near < reach && end.metres >= 200;
    return near < (steps.length > 1 ? end.metres : reach) && (last || seen < edges[step].spec.metres) && !(step && seen < edges[step - 1].spec.metres);
  }
  function pick(crowd, i) {
    const { picked, dithers, count } = crowd;
    if (picked[count] !== i || dithers[count] !== dither) { crowd.same = false; picked[count] = i; dithers[count] = dither; }
    crowd.count++;
  }

  /** 묶음 `crowd` 의 `i` 번째를 지금 단계로 적는다. */
  function put(crowd, i, whole, { eye, above, seen, fighting, view }) {
    const { mesh, matrices, colors, steps, edges, balls } = crowd;
    if (balls && !whole && !sight.ball(balls[i * 4] + offset[0], balls[i * 4 + 1], balls[i * 4 + 2] + offset[1], balls[i * 4 + 3])) return;
    for (let step = 0; step < steps.length; step++) {
      if (!(above ? standsBelow(crowd, edges[i], step, { eye, seen }) : stands(edges[i], step + Number(crowd.inner)))) continue;
      const far = steps[step];
      // 상자를 모형에서 구하는 것은 모형을 만들어야 상자가 생긴다.
      if (mesh.userData.make && (!far || crowd.derived)) {
        // 전투 중에는 한 장에 하나씩 만든다. 만들 때까지 상자로 세운다.
        if (fighting) {
          queue.late(mesh); waits = true;
          if (steps[1]?.length && (!partial || !hidesKnown(view))) boxes.put(steps[1], matrices, i * 16, offset, colors, i * 3, dither, mesh.name);
          continue;
        }
        build(mesh);
      }
      if (crowd.waited && !mesh.userData.make) crowds.settle(crowd, checked ? partial : undefined, view);
      if (partial && hidesKnown(view)) continue;
      if (far) boxes.put(far, matrices, i * 16, offset, colors, i * 3, dither, mesh.name); else pick(crowd, i);
    }
  }

  /** `eye` 는 카메라, 위에서 본 지도(`above`)에서는 보는 곳이다. `view` 는 화면을 그리는 카메라다. 모형을 기다리면 참을 준다. */
  return function fill(looking) {
    const { eye, above, enlarged, fighting, view, time } = looking, clear = !fighting && sightline.on;
    waits = false;
    boxes.begin();
    crowds.behind.start(time ?? 0);
    for (const crowd of crowds.list) { crowd.count = 0; crowd.same = true; }
    for (const cell of crowds.cells.values()) {
      if (cell.far && !above) continue;
      let whole = false;
      partial = cell.unknown ? cell : undefined;
      checked = false;
      if (!partial) {
        const inside = sight.box(cell.hull);
        if (!inside || crowds.behind.hides(view, cell)) continue;
        whole = inside === 2;
      }
      for (const { crowd, list } of cell.members) {
        const { mesh: { name }, matrices } = crowd, hidden = clear && posts.has(name), radius = name === 'Car paint' ? carRadius : 0;
        if (above && !enlarged && tiny.has(name)) continue;
        for (const i of list) if (matrices[i * 16 + 15] !== 0 && !(hidden && sightline.blocks(matrices[i * 16 + 12], matrices[i * 16 + 14], radius))) put(crowd, i, whole, looking);
      }
    }
    for (const crowd of crowds.list) {
      const { mesh, count, same, drawn } = crowd;
      // 그림자는 모형이 서는 거리 안이면 드리운다.
      if (crowd.casts) crowd.cast = above ? count : Number(crowd.matrices[15] !== 0 && crowd.edges[0][0].fade > 0);
      mesh.visible = count > 0 || crowd.casts && crowd.cast > 0;
      if (same && count === drawn) continue;
      crowd.drawn = mesh.count = count;
      if (count) send(crowd);
    }
    return waits;
  };
}

const ball = new THREE.Sphere(), all = new THREE.Box3(), corner = new THREE.Vector3();
/** 고른 것의 자리, 색, 점묘를 앞자리에 적고 그 자리만 보낸다. 경계 구는 적은 것에서 구한다. */
function send({ mesh, matrices, colors, coverage, picked, dithers, balls, count }) {
  const placed = mesh.instanceMatrix.array, tint = mesh.instanceColor?.array;
  all.makeEmpty();
  for (let slot = 0; slot < count; slot++) {
    const from = picked[slot];
    for (let k = 0; k < 16; k++) placed[slot * 16 + k] = matrices[from * 16 + k];
    if (colors) for (let k = 0; k < 3; k++) tint[slot * 3 + k] = colors[from * 3 + k];
    coverage.array[slot] = dithers[slot];
    corner.fromArray(balls, from * 4);
    const radius = balls[from * 4 + 3];
    all.expandByPoint(corner.addScalar(radius)); all.expandByPoint(corner.addScalar(-2 * radius));
  }
  all.getBoundingSphere(ball);
  mesh.boundingSphere.copy(ball);
  sendRange(mesh.instanceMatrix, count * 16);
  if (colors) sendRange(mesh.instanceColor, count * 3);
  sendRange(coverage, count);
}
