// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) · [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 벽과 옥상에 붙은 작은 물건. 64m 칸마다 나눠 두고, 카메라가 볼 수 있는 칸의 것만 골라 종류마다 한 버퍼에 채운다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { fadeSeconds, hold } from '../shared/draw-rules.js';
import { awayFrom, cellSight, coverWatch, moved, sightWatch } from './cell-sight.js';
import { instanceDither } from './lod.js';
import { touch } from './picture-size.js';
import { byCell, formOf, propStride as stride, unitBox } from './prop-cells.js';
import { propSets } from './prop-sets.js';
import { keepThin } from './thin-parts.js';

/** 끝이 `end` m인 종류가 한 번에 담길 수 있는 가장 먼 거리(m): 늦게 나가는 여유와, 다시 고르기 전까지 움직이는 거리를 더한 값이다. */
export const seatReach = end => end * (1 + hold) + moved;
// 물건마다의 단계는 두 바이트다. 지금 단계(2비트), 앞 단계(2비트), 바뀐 때의 번호(12비트). 처음 보는 것은 `unknown` 이라 점묘 없이 바로 정한다.
const gone = 0, plain = 1, whole = 2, unknown = 0xffff, clocks = 4094;

/**
 * 놓은 것을 종류마다 인스턴스 묶음 하나로 그린다.
 * `rules(battle)` 은 종류마다의 조건(shared/draw-rules.js), `models` 는 자세한 모형, `casters` 는 그림자를 드리우는 종류, `tints` 는 색 목록이다.
 * LOD 끝이 그리는 끝보다 가까운 종류는 그 사이를 `picture` 라는 이름의 상자 묶음 하나로 그린다. `widths` 는 그 상자의 폭을 따로 정할 종류다.
 * `covered` 묶음은 색 번호 칸에 `색 + coverStep × 가림 번호`를 받아, 건물을 걷을 때 그 건물의 것도 함께 걷힌다. 나머지는 전투에서 전차 뒤쪽을 뺀다. 전차를 가려 옅어진 건물에 달린 것이 허공에 남기 때문이다.
 * `capacity` 는 종류마다 처음 잡는 자리다.
 */
export function makePropBatch({ rules, models, casters, tints, name, picture, widths = {}, capacity = {}, covered = false, roughness = .74, now = () => performance.now() / 1000 }) {
  const group = new THREE.Group(), owners = new Map(), kinds = Object.keys(models), material = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness });
  if (touch) keepThin(material, 'boxes');
  instanceDither(material);
  group.name = name;
  // 조각마다 지금 감춘 건물과 그 물건. 감춘 것은 목록에 남기고 색 번호만 음수로 바꾼다.
  const veiled = new Map(), begun = new Float64Array(clocks + 1), drawn = propSets({ group, material, tints, covered, casters, capacity, begun }), { sets } = drawn;
  for (const kind of kinds) drawn.open(kind, name + ' ' + kind, models[kind]());
  if (picture) drawn.open('box', picture, unitBox());
  const forms = kinds.map(kind => formOf(sets[kind].geometry, widths[kind]));
  /** 종류마다 단계가 바뀌는 거리의 제곱: 모형으로 들어오고 나가는 자리, 상자로 들어오고 나가는 자리. */
  const edges = [false, true].map(battle => {
    const rule = rules(battle), near = 1 - hold, far = 1 + hold;
    return Float64Array.from(kinds.flatMap(kind => [rule[kind].impostor.m * near, rule[kind].impostor.m * far, rule[kind].end.m * near, rule[kind].end.m * far]), metres => metres * metres);
  });
  const reach = edges.map(each => Math.sqrt(Math.max(...each)));

  const watch = sightWatch(), { eye: lens, heading } = watch, sight = cellSight(), anchor = new THREE.Vector3(Infinity, 0, 0);
  let changed = true, wasBattle = false, fills = 0, clock = 0, pendingKey;
  const behind = coverWatch((view, { hull }) => coveredByBuildings(view, hull[0], hull[1], hull[2], hull[3], hull[4], hull[5]));

  /** 칸마다 거리 끝, 화면 밖, 건물에 가린 것을 차례로 빼고 남은 칸의 물건마다 단계를 고른다. `tank` 는 전투에서 벽 물건의 뒤쪽을 뺄 가운데다. */
  function fill(camera, view, tank, battle, time) {
    const edge = edges[Number(battle)], farthest = reach[Number(battle)], ex = lens.x, ey = lens.y, ez = lens.z, last = fills++;
    sight.aim(camera);
    const back = tank && !covered && camera.isPerspectiveCamera, flat = Math.hypot(heading.x, heading.z), fx = heading.x / flat, fz = heading.z / flat;
    const cone = Math.cos(Math.min(Math.PI, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + .58)), rear = back && flat > .35;
    const next = clock % clocks + 1;
    let started = false;
    begun[next] = time;
    behind.start(time);
    drawn.clear();
    for (const parts of owners.values()) for (const cell of parts) {
      const { hull, lists } = cell, away = awayFrom(lens, hull), known = cell.seen === last;
      if (away > farthest * farthest && !(known && cell.alive)) continue;
      const shown = sight.box(hull);
      if (!shown || behind.hides(view, cell)) continue;
      const stages = cell.stages ??= new Uint16Array(kinds.reduce((sum, kind) => sum + lists[kind].length / stride, 0));
      if (!known) stages.fill(unknown);
      cell.seen = fills;
      cell.alive = false;
      let slot = 0;
      for (let k = 0; k < kinds.length; k++) {
        const kind = kinds[k], list = lists[kind];
        if (!list.length) continue;
        const wholeIn = edge[k * 4], wholeOut = edge[k * 4 + 1], endIn = edge[k * 4 + 2], endOut = edge[k * 4 + 3], form = forms[k], { wide, deep, centre, half } = form;
        if (away > endOut && !known) { slot += list.length / stride; continue; }
        for (let at = 0; at < list.length; at += stride, slot++) {
          if (list[at + 6] < 0) { stages[slot] = unknown; continue; }
          const x = list[at], y = list[at + 1] + centre * list[at + 5], z = list[at + 2], square = (x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2;
          let state = stages[slot], stage = state & 3;
          if (state === unknown) state = stage = square < wholeIn ? whole : square < endIn ? plain : gone;
          else {
            const now = square < (stage === whole ? wholeOut : wholeIn) ? whole : square < (stage ? endOut : endIn) ? plain : gone;
            if (now !== stage) { state = now | stage << 2 | next << 4; stage = now; started = true; }
            else if (state > 3 && time - begun[state >> 4] >= fadeSeconds) state = stage;
          }
          stages[slot] = state;
          if (state === gone) continue;
          cell.alive = true;
          if (rear) {
            const tx = x - tank.x, tz = z - tank.z, off = tx * tx + tz * tz;
            // 다시 앞으로 나오면 점묘 없이 바로 세운다.
            if (off > 144 && tx * fx + tz * fz < cone * Math.sqrt(off)) { stages[slot] = unknown; continue; }
          }
          const long = wide * list[at + 4], tall = half * list[at + 5], radius = Math.sqrt(long * long + tall * tall + deep * deep);
          if (shown === 1 && !sight.ball(x, y, z, radius)) continue;
          const since = state >> 4, from = since && state >> 2 & 3;
          if (stage) drawn.show(stage === whole ? kind : 'box', list, at, stage === whole ? undefined : form, x, y, z, radius, since, time);
          if (from) drawn.leave(from === whole ? kind : 'box', list, at, from === whole ? undefined : form, x, y, z, radius, since);
        }
      }
    }
    if (started) clock = next;
    drawn.finish(time);
    group.visible = true;
  }

  function mark(part, entries, on) {
    const { box } = part;
    for (const kind in entries) {
      const list = part.lists[kind], sought = entries[kind];
      for (let e = 0; e < sought.length; e += stride) if (sought[e] >= box[0] && sought[e] <= box[2] && sought[e + 2] >= box[1] && sought[e + 2] <= box[3]) for (let at = 0; at < list.length; at += stride) {
        if (list[at] !== sought[e] || list[at + 1] !== sought[e + 1] || list[at + 2] !== sought[e + 2] || list[at + 3] !== sought[e + 3] || list[at + 4] !== sought[e + 4]) continue;
        if ((list[at + 6] < 0) === on) continue;
        list[at + 6] = -1 - list[at + 6];
        changed = true;
      }
    }
  }

  return {
    group, material,
    grown: () => drawn.grown,
    /** 마지막으로 고른 눈의 자리. 그리지 않을 때는 x 가 무한대다. */
    eye: lens,
    /** Adds what was placed in one part of the map, in the metres of the tile at `offset`. They are kept by cell, each with its own lists and box;
     * `remove(owner)` takes all of an owner's parts away again, or `remove(owner, key)` takes only those added with `key`. */
    add(owner, offset, lists) {
      const cells = byCell(lists, offset, kinds, forms);
      if (!cells.length) return;
      if (pendingKey !== undefined) for (const cell of cells) cell.piece = pendingKey;
      if (!owners.has(owner)) owners.set(owner, []);
      owners.get(owner).push(...cells);
      for (const entries of veiled.get(owner)?.values() ?? []) for (const cell of cells) mark(cell, entries, true);
      changed = true;
    },
    addPiece(owner, offset, lists, key) {
      pendingKey = key;
      try { this.add(owner, offset, lists); } finally { pendingKey = undefined; }
    },
    remove(owner, key) {
      if (key === undefined) {
        veiled.delete(owner);
        if (owners.delete(owner)) changed = true;
        return;
      }
      const list = owners.get(owner);
      if (!list) return;
      const before = list.length;
      let kept = 0;
      for (let i = 0; i < list.length; i++) if (list[i].piece !== key) list[kept++] = list[i];
      if (kept === before) return;
      list.length = kept;
      if (!kept) owners.delete(owner);
      changed = true;
    },
    /** 한 건물의 것을 감춘다(전투에서 층 묶음으로 떼어 낸 동안과 무너진 뒤). `entries` 는 그 건물만 조각 안 좌표로 다시 놓은 목록이며 여기서 조각 위치를 더한다. */
    veil(owner, offset, key, entries) {
      for (const list of Object.values(entries)) for (let at = 0; at < list.length; at += stride) { list[at] += offset[0]; list[at + 2] += offset[1]; }
      let kept = veiled.get(owner);
      if (!kept) veiled.set(owner, kept = new Map());
      kept.set(key, entries);
      for (const part of owners.get(owner) ?? []) mark(part, entries, true);
    },
    unveil(owner, key) {
      const entries = veiled.get(owner)?.get(key);
      if (!entries) return;
      veiled.get(owner).delete(key);
      for (const part of owners.get(owner) ?? []) mark(part, entries, false);
    },
    /** 무너진 건물의 벽에 달린 것을 뺀다(전투). `test` 는 지도 좌표의 한 점이 그 건물 것인지 답한다. */
    drop(owner, [x0, z0, x1, z1], test) {
      for (const part of owners.get(owner) ?? []) {
        const { lists, box } = part;
        if (box[0] > x1 || box[2] < x0 || box[1] > z1 || box[3] < z0) continue;
        for (const kind in lists) {
          // 남는 것을 앞으로 당겨 적고 뒤를 잘라 낸다.
          const list = lists[kind];
          let kept = 0;
          for (let at = 0; at < list.length; at += stride) {
            if (test(list[at], list[at + 2])) continue;
            if (kept !== at) for (let i = 0; i < stride; i++) list[kept + i] = list[at + i];
            kept += stride;
          }
          if (kept === list.length) continue;
          lists[kind] = list.subarray(0, kept);
          // 자리가 당겨져 단계의 차례가 어긋난다. 다음에 고를 때 점묘 없이 다시 정한다.
          part.stages = undefined;
          part.seen = -1;
          changed = true;
        }
      }
    },
    /** 카메라가 볼 것을 고른다. 거리는 카메라에서 재고, 원근 카메라가 아니면 `centre` 에서 잰다. `view` 는 화면을 그리는 카메라다(가림은 그것으로만 견준다). */
    update(camera, centre = camera.isPerspectiveCamera && !camera.userData.mapHigh ? camera.position : null, battle = false, view = camera) {
      if (!centre || !Number.isFinite(centre.x)) { group.visible = false; changed = true; fills++; watch.forget(); return; }
      const eye = camera.isPerspectiveCamera ? camera.position : centre, time = now();
      const same = battle === wasBattle && !changed && (covered || centre.distanceTo(anchor) < moved) && !watch.stale(camera, eye);
      if (same && !behind.stale(view, time)) { drawn.fade(time); return; }
      if (watch.take(camera, eye)) fills++;
      changed = false;
      anchor.copy(centre);
      wasBattle = battle;
      fill(camera, view, battle ? centre : undefined, battle, time);
    },
    /** How many props are drawn now, for measuring. */
    counts: drawn.counts,
    /** Bytes of the placed lists and of the instance buffers, for measuring. */
    bytes: () => ({ lists: [...owners.values()].flat().reduce((sum, { lists }) => sum + Object.values(lists).reduce((a, list) => a + list.byteLength, 0), 0),
      instances: drawn.bytes() }),
    dispose() { drawn.dispose(); material.dispose(); },
  };
}
