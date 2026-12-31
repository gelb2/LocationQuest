// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) · [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 같은 모형을 여럿 세운 묶음들. 64m 칸으로 나눠 두고, 한 자리에서 단계가 바뀌는 거리마다 어느 쪽에 있는지 적는다.
import * as THREE from 'three';
import { coveredByBuildings } from '../../shared/building-cover.js';
import { drawRules, fadeSeconds, hold } from '../../shared/draw-rules.js';
import { coverWatch } from '../cell-sight.js';
import { instanceDither } from '../lod.js';
import { touch } from '../picture-size.js';
import { boundsOf } from './boxes.js';
import { detailReach as reach } from './names.js';

/** `take` 에 이것을 답하면 그 물건을 빼지 않고 높이를 `flat` 배로 눌러 둔다. */
export const pressed = Symbol('pressed'), flat = .08;
/** 이보다 멀리(m) 서는 단계는 위에서 본 지도의 어디에나 세운다. 성문과 정문 같은 명소의 마지막 단계다. */
export const lasting = 1000;
/** 화면을 아직 그리지 않았을 때 쓰는 화소 배율. 1080 그림의 값이라 어느 기기보다 멀리 준비한다. */
const widest = 1337;

/** 거리의 시설 종류와 조건표의 줄. 여기에 없는 이름은 메시에 적은 `range` 를 따른다. */
export function streetRules(battle) {
  const rules = drawRules({ battle, touch });
  return { 'Park piece': rules.parkPiece, 'Namsan flower beds': rules.parkPiece, 'Site works': rules.parkPiece, 'Site debris': rules.parkPiece, 'Shore reeds': rules.streetPiece, 'Shore stones': rules.streetPiece,
    'Car paint': rules.parkedCar, 'Pilotis cars': rules.parkedCar, 'Coach': rules.parkedCar, 'Bus stops': rules.busStop, 'Shelter glass': rules.busStop, 'Bus stop names': rules.busStop,
    'Street lamps': rules.lamp, 'Signal light': rules.lamp, 'Utility poles': rules.lamp, 'Street walls': rules.fence, 'Guard fences': rules.fence, 'Bridge rails': rules.fence, 'Rails': rules.rail, 'Street boxes': rules.streetPiece, 'Bank stones': rules.streetPiece, 'Stepping stones': rules.streetPiece, 'Sleepers': rules.sleeper };
}

const box = new THREE.Box3(), place = new THREE.Matrix4(), cellSize = drawRules().reach.cell;
const nothing = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
function widen(hull, { min, max }, [east, south] = [0, 0]) {
  hull[0] = Math.min(hull[0], min.x + east); hull[1] = Math.min(hull[1], min.y); hull[2] = Math.min(hull[2], min.z + south);
  hull[3] = Math.max(hull[3], max.x + east); hull[4] = Math.max(hull[4], max.y); hull[5] = Math.max(hull[5], max.z + south);
}
/** 모형의 지름. 아직 만들지 않았으면 0 이다. */
const spanOf = geometry => { if (!geometry.attributes.position) return 0; geometry.boundingSphere ?? geometry.computeBoundingSphere(); return geometry.boundingSphere.radius * 2; };
/** 점에서 상자까지의 거리. */
const awayFrom = ({ x, y, z }, hull) => Math.hypot(Math.max(hull[0] - x, 0, x - hull[3]), Math.max(hull[1] - y, 0, y - hull[4]), Math.max(hull[2] - z, 0, z - hull[5]));

/** `offset` 은 묶음이 선 조각의 자리 [동쪽, 남쪽]이고, `moved` 는 다시 채우게 한다. */
export function standingCrowds(offset = [0, 0], moved = () => {}) {
  const crowds = [], cells = new Map(), specs = new Map();
  let ruled = streetRules(false);
  const covered = (view, { hull }) => coveredByBuildings(view, hull[0], hull[1], hull[2], hull[3], hull[4], hull[5]);
  const behind = coverWatch(covered);

  /** 단계가 바뀌는 거리 하나. `range` 에 적은 수는 그대로 쓰고, 조건표의 종류는 화면마다 다시 구한다. */
  function specOf(key, made) {
    if (!specs.has(key)) specs.set(key, { key, metres: 0, ...made });
    return specs.get(key);
  }
  /** 모든 거리를 지금의 화면과 모드로 다시 구한다. 끝보다 먼 단계는 끝에서 접는다. */
  function measure(scale) {
    for (const spec of specs.values()) {
      if (!spec.name) continue;
      const { edges } = ruled[spec.name], at = ({ m, px, size = spec.size }) => m ?? scale * size / px;
      // 작은 것은 임포스터의 화소에 LOD의 거리보다 먼저 닿는다. 단계의 차례는 늘 지킨다.
      spec.metres = Math.min(Math.max(...edges.slice(0, spec.step + 1).map(at)), at(edges.at(-1)));
    }
  }
  /** 한 자리에서 단계가 바뀌는 거리. 같은 자리에 선 앞 단계와 다음 단계가 이것을 함께 읽어 서로 반대 화소를 그린다. `fade` 는 안쪽 단계가 그려진 몫이다. */
  function edgeAt(cell, x, y, z, spec, wide = 0) {
    const key = x + ':' + y + ':' + z + ':' + spec.key;
    let edge = cell.known.get(key);
    if (!edge) { cell.known.set(key, edge = { x, y, z, wide, spec, near: undefined, fade: 0, time: undefined }); cell.edges.push(edge); cell.specs.add(spec); }
    return edge;
  }
  function cellAt(key) {
    let cell = cells.get(key);
    // `spots` 는 놓은 자리(조각 좌표), `hull` 은 모형까지 담은 상자(지도 좌표)다. 모형을 아직 만들지 않은 것이 있으면 `unknown` 이 0보다 크고, 그런 칸에서는 모양이 알려진 것만 건물에 견준다.
    if (!cell) cells.set(key, cell = { key, spots: nothing(), hull: nothing(), known: new Map(), edges: [], specs: new Set(), members: [], unknown: 0, far: false, quiet: false, hidden: false });
    return cell;
  }

  function join(mesh) {
    const matrices = mesh.instanceMatrix.array.slice(), total = mesh.count, { far, range, only, wide, middle } = mesh.userData, rule = range ? undefined : ruled[mesh.name], street = Boolean(rule);
    const known = far && far.lod.concat(far.impostor), bounds = known?.length ? boundsOf(known) : undefined, size = far?.size ?? (bounds ? Math.max(...bounds.getSize(new THREE.Vector3()).toArray()) : spanOf(mesh.geometry));
    // 조건표의 종류는 모형 → 간단한 상자들 → 임포스터 상자들의 세 단계다. 상자를 적지 않은 부품은 모형의 단계에서 끝난다.
    let steps, ends;
    if (street) {
      // 화소로 잰 경계만 크기마다 다르다. 같은 자리에 선 같은 종류의 부품은 경계를 함께 쓴다.
      ends = (far ? [0, 1, 2] : [0]).map(step => specOf(rule.kind + step + (rule.lod.px || rule.impostor.px ? '/' + size : ''), { name: mesh.name, step, size }));
      // `only` 는 상자만 세우는 묶음이다. 가까운 모형은 다른 묶음이 세운다.
      steps = far ? [only && [], far.lod, far.impostor] : [undefined];
    } else {
      const [from, end] = range ?? [0, reach], to = end > lasting ? end : Math.min(end, reach);
      ends = [specOf(String(to), { metres: to })];
      steps = [undefined];
      if (from > 0) ends.unshift(specOf(String(from), { metres: from }));
    }
    // 상자를 모형에서 구하는 것은 상자를 세울 때에도 모형이 있어야 하므로 끝에 들기 전에 만든다.
    const derived = Boolean(far && !known.length), coverage = new THREE.InstancedBufferAttribute(new Float32Array(total), 1);
    mesh.geometry.setAttribute('lodDither', coverage);
    instanceDither(mesh.material);
    mesh.boundingSphere = new THREE.Sphere();
    const crowd = { mesh, street, matrices, colors: mesh.userData.colors ?? mesh.instanceColor?.array.slice(), total, coverage, steps, bounds, wide, middle, far, inner: !street && range?.[0] > 0, end: ends.at(-1), first: derived ? ends.at(-1) : ends[Number(!street && range?.[0] > 0)],
      edges: Array(total), homes: Array(total), picked: new Int32Array(total), dithers: new Float32Array(total), drawn: -1, count: 0, same: true, balls: undefined, waited: Boolean(mesh.userData.make), derived,
      // 해의 그림자 지도(0번 층)에 드는 한 벌짜리 무리. 화면 밖이거나 가려도 그림자는 지도에 담는다. 카메라를 돌려도 지도를 다시 그리지 않기 때문이다. `cast` 는 그림자를 그릴 때의 수다.
      casts: total === 1 && mesh.castShadow && Boolean(mesh.userData.mirrored), cast: total };
    if (crowd.casts) { mesh.onBeforeShadow = () => { mesh.count = crowd.cast; }; mesh.onAfterShadow = () => { mesh.count = Math.max(0, crowd.drawn); }; }
    // 계절마다 색을 다시 칠하는 것이 부른다. 색은 `userData.colors` 에 적는다.
    if (mesh.userData.colors) mesh.userData.repainted = () => { crowd.drawn = -1; moved(); };
    const members = new Map();
    for (let i = 0; i < total; i++) {
      const [px, py, pz] = matrices.subarray(i * 16 + 12, i * 16 + 15), from = middle || far?.middle ? (middle ? new THREE.Vector3(...middle) : bounds.getCenter(new THREE.Vector3())).applyMatrix4(place.fromArray(matrices, i * 16)) : { x: px, y: py, z: pz }, { x, y, z } = from;
      // 시설은 칸마다 함께 고르고, 명소처럼 큰 것은 한 채가 한 칸이다. 두 벌로 세운 것은 자리가 같아 한 칸에 든다.
      const cell = crowd.homes[i] = cellAt(street ? Math.floor(x / cellSize) + ':' + Math.floor(z / cellSize) : x + ':' + y + ':' + z);
      box.min.copy(from); box.max.copy(from);
      if (wide) { box.min.addScalar(-wide); box.max.addScalar(wide); }
      widen(cell.spots, box);
      if (members.get(cell)) members.get(cell).push(i);
      else { const list = [i]; members.set(cell, list); cell.members.push({ crowd, list }); if (!bounds && crowd.waited) cell.unknown++; }
      crowd.edges[i] = ends.map(spec => edgeAt(cell, x, y, z, spec, wide));
      cell.quiet = false;
    }
    crowd.cells = [...members.keys()];
    if (bounds) enclose(crowd, bounds);
    // 모형을 만들기 전에도 상자를 하나씩 화면에 견준다.
    if (!crowd.waited) settle(crowd); else if (bounds) gauge(crowd, bounds.getBoundingSphere(new THREE.Sphere()));
    crowds.push(crowd);
    measure(widest);
  }
  /** 물건마다 `bounds` 를 그 자리로 옮겨 칸의 상자를 넓힌다. */
  function enclose({ matrices, homes, total }, bounds) {
    for (let i = 0; i < total; i++) widen(homes[i].hull, box.copy(bounds).applyMatrix4(place.fromArray(matrices, i * 16)), offset);
  }
  /** 물건마다의 공을 잰다. `own` 은 모형 좌표의 공이다. */
  function gauge(crowd, own) {
    const { matrices, total } = crowd, ball = new THREE.Sphere(), balls = crowd.balls = new Float32Array(total * 4);
    for (let i = 0; i < total; i++) {
      ball.copy(own).applyMatrix4(place.fromArray(matrices, i * 16));
      ball.center.toArray(balls, i * 4); balls[i * 4 + 3] = ball.radius;
    }
  }
  /** 모형이 생겼다. 칸의 상자를 넓히고, 물건마다의 공을 잰다. */
  function settle(crowd, checked, view) {
    const { mesh: { geometry }, bounds, cells: homes } = crowd;
    geometry.boundingBox ?? geometry.computeBoundingBox();
    geometry.boundingSphere ?? geometry.computeBoundingSphere();
    enclose(crowd, geometry.boundingBox);
    // 이 칸을 가렸던 벽 밖으로 새 모형이 나오면 지금부터 보인다. 앞서 고른 물건은 다음 장에 다시 살핀다.
    if (checked?.hidden && !covered(view, checked)) { checked.hidden = false; moved(); }
    if (crowd.waited && !bounds) for (const cell of homes) cell.unknown--;
    crowd.waited = false;
    gauge(crowd, bounds ? boundsOfAll(geometry, bounds) : geometry.boundingSphere);
    // 그림자를 지는 한 벌짜리는 화면이 아니라 해의 눈으로 고르므로 놓인 자리의 공을 그대로 쓴다.
    if (crowd.casts) { const { boundingSphere } = crowd.mesh; boundingSphere.center.fromArray(crowd.balls); [, , , boundingSphere.radius] = crowd.balls; }
  }
  const boundsOfAll = (geometry, bounds) => box.copy(geometry.boundingBox).union(bounds).getBoundingSphere(new THREE.Sphere());
  function leave(meshes) {
    if (!meshes?.size) return;
    let removed = false;
    for (let i = crowds.length - 1; i >= 0; i--) {
      const crowd = crowds[i];
      if (!meshes.has(crowd.mesh)) continue;
      crowds.splice(i, 1);
      removed = true;
      crowd.mesh.userData.repainted = undefined;
      for (const cell of crowd.cells) {
        cell.members = cell.members.filter(member => member.crowd !== crowd);
        if (crowd.waited && !crowd.bounds) cell.unknown = Math.max(0, cell.unknown - 1);
        if (!cell.members.length) {
          cells.delete(cell.key);
          continue;
        }
        cell.spots = nothing();
        cell.hull = nothing();
        const keptEdges = new Set();
        for (const { crowd: other, list } of cell.members) {
          const { mesh, matrices, bounds, wide, middle, far } = other;
          const boxBounds = bounds ?? (mesh.geometry.attributes.position ? (mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox)) : undefined);
          for (const idx of list) {
            for (const edge of other.edges[idx]) keptEdges.add(edge);
            const [px, py, pz] = matrices.subarray(idx * 16 + 12, idx * 16 + 15);
            const from = middle || far?.middle ? (middle ? new THREE.Vector3(...middle) : bounds.getCenter(new THREE.Vector3())).applyMatrix4(place.fromArray(matrices, idx * 16)) : { x: px, y: py, z: pz };
            box.min.copy(from); box.max.copy(from);
            if (wide) { box.min.addScalar(-wide); box.max.addScalar(wide); }
            widen(cell.spots, box);
            if (boxBounds) widen(cell.hull, box.copy(boxBounds).applyMatrix4(place.fromArray(matrices, idx * 16)), offset);
          }
        }
        for (const [edgeKey, edge] of cell.known) if (!keptEdges.has(edge)) cell.known.delete(edgeKey);
        cell.edges = [...keptEdges];
        cell.specs = new Set(cell.edges.map(edge => edge.spec));
        cell.quiet = false;
      }
    }
    if (removed) moved();
  }

  return {
    list: crowds, cells, behind, join, leave, settle,
    /** 한 메시로 합친 부품(`name`)을 그리는 끝(m). 조건표의 종류면 모형의 단계까지다. */
    closeOf: name => Math.min(reach, ruled[name]?.edges[0].m ?? reach),
    /** 모드가 바뀌면 조건표의 다른 줄을 쓴다. */
    rule(battle) { ruled = streetRules(battle); },
    measure,
    /** 단계를 처음부터 다시 정한다. 다음에 고를 때 점묘 없이 바로 선다. */
    restart() { for (const cell of cells.values()) { cell.quiet = false; for (const edge of cell.edges) edge.near = undefined; } },
    /** 눈에서 잰 거리로 모든 경계를 나아가게 한다. 바뀌는 중인 것이 있으면 참이다. `time` 을 주지 않는 지도는 점묘 없이 바로 바꾼다. 끝보다 멀리 있는 칸은 한 번 접은 뒤에 다시 보지 않는다. */
    fade(eye, time) {
      let fading = false;
      for (const cell of cells.values()) {
        let farthest = 0;
        for (const { metres } of cell.specs) if (metres > farthest) farthest = metres;
        const beyond = awayFrom(eye, cell.spots) > farthest * (1 + hold);
        cell.far = beyond && cell.quiet;
        if (cell.far) continue;
        let quiet = beyond;
        for (const edge of cell.edges) {
          const away = Math.max(0, Math.hypot(edge.x - eye.x, edge.y - eye.y, edge.z - eye.z) - edge.wide), first = edge.near === undefined;
          const near = away < edge.spec.metres * (first ? 1 : edge.near ? 1 + hold : 1 - hold);
          if (first || time === undefined) edge.fade = Number(near);
          else if (near === edge.near) {
            const step = Math.max(0, time - edge.time) / fadeSeconds;
            edge.fade = near ? Math.min(1, edge.fade + step) : Math.max(0, edge.fade - step);
          }
          edge.near = near;
          edge.time = time;
          if (edge.fade !== Number(near)) fading = true;
          if (edge.fade > 0) quiet = false;
        }
        cell.quiet = quiet;
      }
      return fading;
    },
    /** 한 점 둘레에 선 것을 빼고 그 목록을 준다. `test` 가 `pressed` 를 답한 것은 빼지 않고 땅에 눌러 둔다. 하나라도 바꿨으면 `changed` 를 부른다. */
    take(test, [nx, nz, far], buffer, changed) {
      const taken = buffer ? undefined : [];
      let any = false;
      for (const crowd of crowds) for (let { mesh, matrices, colors, total } = crowd, i = 0; i < total; i++) {
        if (Math.abs(matrices[i * 16 + 12] - nx) > far || Math.abs(matrices[i * 16 + 14] - nz) > far || matrices[i * 16 + 15] === 0) continue;
        const answer = test(matrices[i * 16 + 12], matrices[i * 16 + 14], mesh, matrices, i * 16);
        if (!answer) continue;
        any = true;
        if (answer === pressed) { crowd.drawn = -1; for (let k = 4; k < 7; k++) matrices[i * 16 + k] *= flat; matrices[i * 16 + 13] += .03; continue; }
        if (buffer) {
          for (let j = 0; j < 16; j++) buffer.matrix[j] = matrices[i * 16 + j];
          if (colors) for (let j = 0; j < 3; j++) buffer.color[j] = colors[i * 3 + j];
        } else taken.push({ mesh, matrix: matrices.slice(i * 16, i * 16 + 16), color: colors?.slice(i * 3, i * 3 + 3) });
        matrices.fill(0, i * 16, i * 16 + 16);
        matrices[i * 16 + 12] = 1e7;
        if (buffer) buffer.receive(mesh, buffer.matrix, colors ? buffer.color : undefined);
      }
      if (any) changed();
      return taken;
    },
  };
}
