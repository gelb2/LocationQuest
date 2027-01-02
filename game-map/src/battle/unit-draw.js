// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 같은 기종의 적과 잔해를 기종·거리 단계마다 한 번에 그린다. 중간과 먼 단계의 잔해는 기종도 가리지 않고 한 번에 그린다(unit-draw-wrecks.js). 사본의 물체는 그대로 두고 자리만 자세 표에 옮긴다.
// 판정, 건카메라, 떨어져 나간 포탑은 원래 물체를 쓴다. 투명한 유리, 궤도판, 불꽃은 묶지 않고, 항법등은 그림판 쪽(unit-cards.js)이 모아 그린다.
// 멈춘 잔해는 다시 움직일 때까지 행렬을 맞추지도, 부품을 훑지도 않는다.
// 한 기마다 그리는 끝, 화면 밖, 건물에 가림을 차례로 보고 하나라도 걸리면 목록에 넣지 않는다.
import * as T from 'three';
import { buildingCoverTurn, coveredByBuildings } from '../shared/building-cover.js';
import { unitLayer } from '../shared/unit-layers.js';
import { rules } from '../world-real/lod.js';
import { shadowSight } from './unit-shadow-options.js';
import { healthBars } from './unit-draw-bars.js';
import { unitLists } from '../render/unit-draw-list.js';
import { unitPaints } from './unit-draw-paint.js';
import { pieceIndexSlots, unitPieceView } from './unit-piece-view.js';
import { isUp, placeRoom, poseTable, samePlace } from '../render/unit-draw-pose.js';
import { barInSight, coverRoom, locateUnit, placeOf, sightOf, sparesOf, unitInSight } from '../render/unit-draw-sight.js';
import { wreckHeap } from './unit-draw-wrecks.js';
import { unitShades } from './unit-shades.js';
import { wreckTrackView } from './wreck-track-view.js';

const alone = 0, alive = 1, wrecked = 2, calm = 3, nothing = { visible: false };
/** 게임의 값이다. 치트 검증판이 하나씩 끈다. `wrecks` 와 `enemies` 는 잔해와 살아 있는 적을 묶어 그릴지, `rest` 는 묶은 잔해가 멈추면 그림자를 사본에 한 번만 얹을지(battle/shadow.js),
 * `spare` 는 화면에 닿지 않는 그림자를 뺄지, `hidden` 은 그리지 않을 쪽이다. `resting` 은 그림자가 쉬는 잔해의 수다. */
export const unitDraw = { wrecks: true, enemies: true, rest: true, resting: 0, hidden: { enemies: false, wrecks: false, wreckShadows: false }, get spare() { return shadowSight.spare; }, set spare(on) { shadowSight.spare = on; } };
/** 잔해의 그림자를 사본에 얹어 두어도 되는 동안. 빠진 자리는 사본에서 0.2초 안에 지우므로, 가라앉기 전에 지워지도록 1.1초 앞서 뺀다. */
export const lies = ({ crashed, age, holdDur }) => crashed && age < holdDur - 1.1;
/** 그림자의 도형(unit-shades.js)은 꼭짓점을 한 번에 0.4m까지 옮겨 맞춘 것이라 기체의 상자를 조금 벗어날 수 있다. 지울 자리를 그만큼 넓힌다(m). */
const loose = .4;
/** 멈춘 잔해가 화면 밖에 있는지 볼 때 공을 사방으로 넓히는 여유(m, 넷째 값). 화면에 들기 전에 제 단계로 바뀐다. */
const margin = new Float64Array([0, 0, 0, 4]);

/** `rows` 는 모든 기종의 사본 수, `among` 은 사본을 세우는 무리, `burning` 은 부서진 적의 목록, `land(x, z, y)` 는 땅의 높이다. */
export function openUnitDraw({ rows, among, burning, land, lifetime }) {
  const own = each => { lifetime.defer(() => each.dispose()); return each; };
  const group = new T.Group(), { matrixWorld: ground } = group;
  const table = poseTable(rows, ground), paints = unitPaints(own(table.poses), lifetime), bars = healthBars(rows * 2, table.anchor, own);
  const eye = sightOf(), packed = new T.BufferAttribute(new Uint16Array(pieceIndexSlots), 1).setUsage(T.DynamicDrawUsage);
  const pieceView = unitPieceView(eye.frustum, table, packed);
  const lists = unitLists(group, table.anchor, own, pieceView), { stand, make, put, empty, enter, settle } = lists, shade = unitShades({ rows, poses: table.poses, lists, own }), heap = wreckHeap({ most: rows * 2, paint: paints.heap, stand, own, anchor: table.anchor, pieceView });
  group.name = 'Unit draws';
  // 자리는 셰이더가 옮기고 무리의 행렬은 하나를 함께 쓴다.
  group.updateMatrixWorld = () => {};
  lifetime.defer(() => group.removeFromParent());
  const kinds = [], nook = sightOf(), at = new T.Vector3();
  // 막대는 카메라를 보고 선 판 한 장이라 어느 거리에서나 임포스터다.
  stand(bars.mesh, 'Impostor enemy bars', unitLayer);
  const tracks = wreckTrackView(eye.frustum, { bounds: new T.Box3(), belt: new T.Sphere(), corner: new T.Vector3(), matrix: new T.Matrix4() });
  let taken = 0, shift = false, busy = false, last = 0, passed = 0, casts, moving = false, laid = false, fresh = false;

  /** 단계 하나의 [평소, 바꾸는 동안] 목록. */
  const pairOf = capacity => [make(capacity), make(capacity)];
  /** 한 기종의 사본을 모두 받아 묶음을 만든다. 로딩에서만 부른다. `charred` 는 잔해의 [어두운 강철, 그을린 장갑]이다. */
  function join(spec, { bones, links, tiers, balls, bar }, copies, charred) {
    const capacity = copies.length, live = [], wreck = [], piles = [], lead = links.find(({ mesh }) => mesh.userData.charred);
    if (taken + capacity > rows) throw new Error('자세 표의 줄이 모자랍니다: ' + spec.id);
    const hull = charred[1], plainWreck = hull.onBeforeCompile === T.Material.prototype.onBeforeCompile && !hull.displacementMap;
    for (const [tier, shape] of tiers.entries()) {
      live.push(pairOf(capacity)); wreck.push(pairOf(capacity)); piles.push(heap.hold(shape?.raw, charred, plainWreck));
      if (!shape) continue;
      shape.raw = undefined;
      // 이 재질의 정점 위치는 자세 표의 행렬만 따른다.
      const layout = plainWreck ? shape.pieces : undefined;
      for (let fade = 0; fade < 2; fade++) {
        const tail = ` ${spec.id} ${tier}${fade ? ' fade' : ''}`;
        for (const { paint, receive, start, count } of shape.spans) put(live[tier][fade], shape.geometry, start, count, paints.live(paint)[fade], 'Enemies' + tail, receive);
        put(wreck[tier][fade], shape.geometry, 0, shape.count, paints.wreck(charred)[fade], 'Wrecks' + tail, true, unitLayer, layout);
      }
    }
    let spares;
    const units = copies.map(copy => {
      const { root, turretGrp, hpGroup, wheels } = copy.made, parts = links.map(({ mesh }) => ({ object: copy.twinOf(mesh), clear: mesh.material.transparent })), own = bones.map(copy.twinOf);
      for (const { object } of parts) { object.grouped = false; const other = copy.otherOf(object); if (other) other.grouped = false; }
      for (const each of hpGroup.children) each.grouped = false;
      // 잔해가 되어도 묶지 않는 것: 궤도판, 항법등, 꺼지지 않은 불꽃.
      const extras = [], drawn = new Set(parts.map(({ object }) => object));
      root.traverse(object => { if (object.isMesh && !drawn.has(object) && !object.userData.lodOutgoing && !object.userData.isHitProxy && object.parent !== hpGroup) extras.push(object); });
      spares ??= sparesOf(own, { bones, links, balls }, extras);
      Object.assign(root, { still: false, grouped: false, unseen: false, lies: false, extras: extras.map(() => nothing) });
      return copy.drawn = { copy, root, hpGroup, over: spares.over, turret: turretGrp, wheel: wheels?.[0], bones: own, lead: copy.twinOf(lead.mesh), parts, extras, held: placeRoom(), place: placeOf(own), calm: 0, row: taken++, state: alone, burnt: false, shown: false, laid: false, fresh: false, spot: new Float64Array(6) };
    });
    const warmLists = [...live.flat(), ...wreck.filter((_, tier) => piles[tier] < 0).flat()];
    const kind = { units, live, wreck, piles, lists: [...live.flat(), ...wreck.flat()], warmLists, balls, ...spares, bar, line: shade.write(spec.id, copies[0].made, units[0].bones), busy: false, filled: true };
    kinds.push(kind);
    return kind;
  }
  /** 묶음이 대신 그리는 부품은 그릴 목록에서 뺀다(shown.js). 잔해는 유리까지 그을린 장갑이 되어 함께 묶인다. */
  function mark(unit, state) {
    unit.state = state;
    for (let i = 0; i < unit.parts.length; i++) {
      const { object, clear } = unit.parts[i], other = unit.copy.otherOf(object);
      object.grouped = state === wrecked || state === alive && !clear;
      if (other) other.grouped = object.grouped;
    }
    for (let i = 0; i < unit.hpGroup.children.length; i++) unit.hpGroup.children[i].grouped = state !== alone;
  }
  /** 몇 장 동안 그대로인 잔해를 쉬게 한다. 부품은 묶음이 그리므로 그릴 목록에는 묶지 않은 것만 남긴다. */
  function rest(unit) {
    const { root, extras, copy } = unit;
    samePlace(unit, true);
    copy.stir();
    root.still = root.grouped = true;
    for (let i = 0; i < extras.length; i++) root.extras[i] = isUp(extras[i].parent, root) ? extras[i] : nothing;
  }
  /** 다시 움직이거나 거둔 잔해. 이번 장의 행렬은 이미 건너뛰었으므로 여기서 맞춘다. */
  function wake(unit) {
    unit.calm = 0;
    unit.root.still = unit.root.grouped = false;
    unit.root.updateMatrixWorld(true);
  }
  /** 멈춘 잔해의 그림자를 사본에 맡기거나 되찾는다. */
  function lay(unit, laid) {
    if (laid === unit.laid) return;
    unit.laid = unit.fresh = laid;
    if (laid) for (let i = 0; i < 6; i++) unit.spot[i] = unit.place.bounds[i] + (i < 3 ? -loose : loose); else casts?.clear(unit.spot);
  }
  /** 자리를 표에 옮긴다. 쉬는 잔해는 단계를 바꾸는 정도만 옮긴다. */
  function write(unit, kind) {
    if (unit.root.still) { if (shift) table.write(unit); else table.blend(unit); return; }
    const written = table.changes;
    table.write(unit);
    locateUnit(unit, kind);
    if (unit.state !== wrecked || table.changes !== written || shift) unit.calm = 0;
    else if (++unit.calm >= calm) rest(unit);
  }
  /** 건물에 완전히 가렸는지. 쉬는 잔해는 가리개의 그림이 바뀔 때만 다시 묻고, 빠르기를 주지 않아 여유를 좁게 잡는다. */
  function covered(unit, camera, barred) {
    const { root: { still }, place } = unit, turn = buildingCoverTurn();
    if (still && place.turn === turn) return place.covered;
    place.turn = turn;
    const room = coverRoom(unit, barred, passed);
    return place.covered = coveredByBuildings(camera, room[0], room[1], room[2], room[3], room[4], room[5], still ? undefined : room[6]);
  }
  /** 그리는 끝, 화면 밖, 건물에 가림의 차례로 고른다. 묶지 않는 부품은 저마다 화면 밖을 가리므로 통째로 뺄 때만 알린다. */
  function choose(unit, { over, bar }, camera) {
    const { burnt, copy, root, hpGroup } = unit, rule = burnt ? rules.wreck : rules.enemy;
    root.unseen = copy.hidden = true;
    if (copy.level >= rule.gone) return;
    const barred = !burnt && hpGroup.visible && barInSight(unit, bar, eye), body = unitInSight(unit, eye);
    if (!barred && !body && !unitInSight(unit, eye, over) || covered(unit, camera, barred)) return;
    root.unseen = false;
    copy.hidden = !body;
    if (barred) for (let k = 0; k < hpGroup.children.length; k++) bars.put(hpGroup.children[k], eye);
  }
  /** 고른 기체를 지금 단계의 목록에 넣는다. 모형이 없는 단계(그림판)는 그림판을 그리는 쪽이 `copy.level` 과 `copy.hidden` 을 읽는다. */
  function list(unit, kind) {
    const { copy } = unit, { level, prior, blend } = copy;
    if (blend < 0) { stage(unit, kind, level, 0, 0); return; }
    const split = Number(copy.splits(unit.lead));
    stage(unit, kind, level, split, split);
    stage(unit, kind, prior, split, -split);
  }
  /** `fade` 는 점을 나눠 그리는 목록이면 1, `way` 는 들어오는 쪽(1)인지 나가는 쪽(-1)인지다. */
  function stage({ burnt, row, place: { bounds } }, { live, wreck, piles }, level, fade, way) {
    if (burnt && heap.ready && piles[level] >= 0) { heap.enter(piles[level], fade, row, way, bounds); return; }
    const pair = (burnt ? wreck : live)[level];
    if (pair) enter(pair[fade], row, way, bounds);
  }
  const shows = ({ meshes }, on) => { for (let i = 0; i < meshes.length; i++) meshes[i].visible = on; };
  function gather(kind, camera, trimTracks) {
    const { units, lists } = kind, { hidden } = unitDraw, had = kind.filled;
    // 지난 장에 아무것도 담지 않은 목록은 이미 비었고 메시도 꺼져 있다. 처음 한 번은 늘 비워 적는다.
    if (had) for (let i = 0; i < lists.length; i++) empty(lists[i]);
    kind.busy = false;
    for (let i = 0; i < units.length; i++) {
      const unit = units[i], { root, copy } = unit, burnt = unit.burnt = Array.isArray(unit.lead.material), state = burnt ? unitDraw.wrecks ? wrecked : alone : unitDraw.enemies ? alive : alone;
      if (unit.state !== state) mark(unit, state);
      if (root.still && !(state === wrecked && root.visible && samePlace(unit, false))) wake(unit);
      const before = unit.shown;
      unit.shown = state !== alone && among.visible && root.visible && !(burnt ? hidden.wrecks : hidden.enemies);
      if (!unit.shown) {
        root.unseen = copy.hidden = false;
        if (before) { lay(unit, false); if (root.still) wake(unit); table.clear(unit); }
        continue;
      }
      kind.busy = true;
      write(unit, kind);
      lay(unit, unitDraw.rest && root.still && root.lies);
      if (unit.laid) { unitDraw.resting++; laid = true; fresh ||= unit.fresh; } else moving = true;
      choose(unit, kind, camera);
      // 쉬는 동안 다시 켜진 궤도판은 그릴 목록에 오르기 전에 차체의 자리를 물려받는다.
      const shoes = copy.made.trackShoeMesh;
      if (root.still && !root.unseen && shoes?.visible && shoes.moved) {
        shoes.updateWorldMatrix(false, false, true);
        shoes.moved = false;
      }
      if (trimTracks && state === wrecked && !root.unseen && shoes?.visible) tracks.trim(shoes, camera);
      if (!copy.hidden) list(unit, kind);
    }
    if (had || kind.busy) for (let i = 0; i < lists.length; i++) settle(lists[i]);
    kind.filled = kind.busy;
  }
  return {
    group, join, kinds, table, bars: bars.mesh, shades: shade,
    /** 모든 기종을 담은 뒤에 부른다. 잔해를 한 번에 그리는 메시를 짓고, 로딩에서 그려 볼 것을 준다. */
    together: heap.join,
    /** 단계를 고르기 전에 이번 장의 카메라를 받는다. `apart` 보다 먼저 부른다. */
    aim(camera) { camera.updateMatrixWorld(); eye.take(camera); },
    /** 그림자까지 사본에 맡기고 멈춘 잔해가 묶지 않는 부품까지 통째로 화면에서 여유 밖에 있는지. 이번 걸음에 움직였으면 거짓이다. 건물에 가렸는지는 보지 않는다. */
    apart({ drawn: unit }) { return unit.laid && samePlace(unit, false) && !unitInSight(unit, eye, unit.over, margin); },
    /** 사본의 행렬을 모두 맞춘 뒤, 그릴 목록을 만들기 전에 부른다. `shadows` 는 움직이는 전투 물체의 그림자(shadow.js), `now` 는 전투의 시계(초)다. */
    arrange(camera, shadows, now = 0, afterDraw) {
      // 묶지 않을 때는 아무 일도 하지 않는다. 끈 다음 장에 한 번만 원래 물체로 되돌린다.
      const wanted = unitDraw.wrecks || unitDraw.enemies;
      if (!wanted && !busy) return;
      busy = wanted;
      casts = shadows;
      camera.updateMatrixWorld();
      eye.take(camera);
      passed = now - last; last = now;
      shift = table.begin(at.setFromMatrixPosition(camera.matrixWorld));
      bars.begin(); heap.begin();
      unitDraw.resting = 0;
      moving = laid = fresh = false;
      for (let i = 0; i < burning.length; i++) burning[i].root.lies = lies(burning[i]);
      afterDraw?.(tracks.restore);
      pieceView.begin(camera);
      for (let i = 0; i < kinds.length; i++) gather(kinds[i], camera, Boolean(afterDraw));
      pieceView.send();
      // 그림자에 드는 기체는 해의 카메라를 받은 뒤에 고른다.
      shows(shade.near, moving); shows(shade.far, moving); shows(shade.still, laid); shows(shade.newly, fresh);
      bars.end(); heap.end();
      table.send();
    },
    /** 해의 카메라에 드는 기체만 그림자를 드리운다. 그림자를 그리기 직전에 부른다. `redrawn` 이면 서 있는 그림자부터 새로 그리므로 멈춘 잔해도 모두 다시 얹는다. `sight` 는 그림자가 화면에 닿는지 가리는 눈(shadow-sight.js)이다.
     * `patch` 는 네모 하나만 다시 그릴 때 그 네모의 카메라다. 그때는 네모에 걸친 멈춘 잔해만 다시 얹고, 움직이는 기체는 평소처럼 고른다. */
    shade(sight, redrawn, shadows, patch) {
      const { all, near, far, still, newly } = shade, { hidden: { wreckShadows } } = unitDraw;
      for (let i = 0; i < all.length; i++) empty(all[i]);
      if (patch) nook.take(patch);
      for (let i = 0; i < kinds.length; i++) {
        const { units, line, busy } = kinds[i];
        if (!busy) continue;
        for (let k = 0; k < units.length; k++) {
          const unit = units[k], { shown, burnt, laid, fresh, row, copy: { level }, place } = unit, { gone, picture } = burnt ? rules.wreck : rules.enemy;
          if (!shown || burnt && wreckShadows) continue;
          // 이미 얹은 잔해는 지도나 저를 담은 네모를 다시 그릴 때만 얹는다.
          const again = redrawn || !fresh;
          if (laid && again && !redrawn && !(patch && unitInSight(unit, nook))) continue;
          // 그리는 끝 밖에 있던 잔해는 돌아온 장에 얹는다.
          unit.fresh = laid && level >= gone;
          if (level >= gone || !sight.lit(place) || !laid && (!sight.reaches(place) || sight.covered(place, land))) continue;
          enter(laid ? again ? still : newly : sight.fine && level < picture ? near : far, row, line, place.bounds);
        }
      }
      for (let i = 0; i < all.length; i++) settle(all[i]);
      if (newly.count) shadows.lay(newly.meshes[0]);
    },
    /** 로딩에서 셰이더와 버퍼를 올릴 때 그릴 것. [본 화면, 그림자]다. */
    entries({ lists, warmLists }) {
      const entry = object => ({ object, geometry: object.geometry, material: object.material, start: object.geometry.drawRange.start });
      // 체력 막대와 그림자는 모든 기종이 함께 쓴다.
      const first = kinds.length === 1;
      return [[...(warmLists ?? lists).flatMap(({ meshes }) => meshes), ...first ? [bars.mesh] : []].map(entry), first ? shade.all.flatMap(({ meshes }) => meshes).map(entry) : []];
    },
  };
}
