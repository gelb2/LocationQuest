// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 같은 기종의 적과 잔해를 기종·거리 단계마다 한 번에 그린다. 사본의 물체는 그대로 두고 자리만 자세 표에 옮긴다.
// 판정, 건카메라, 떨어져 나간 포탑은 원래 물체를 쓴다. 투명한 유리, 궤도판, 항법등, 불꽃은 묶지 않는다.
// 멈춘 잔해는 다시 움직일 때까지 행렬을 맞추지도, 부품을 훑지도 않는다.
// 한 기마다 그리는 끝, 화면 밖, 건물에 가림을 차례로 보고 하나라도 걸리면 목록에 넣지 않는다.
import * as T from 'three';
import { buildingCoverTurn, coveredByBuildings } from '../shared/building-cover.js';
import { castLayer, stillLayer, unitLayer } from '../shared/unit-layers.js';
import { rules } from '../world-real/lod.js';
import { healthBars } from './unit-draw-bars.js';
import { unitLists } from './unit-draw-list.js';
import { unitPaints } from './unit-draw-paint.js';
import { isUp, placeRoom, poseTable, samePlace } from './unit-draw-pose.js';
import { barInSight, coverRoom, locateUnit, placeOf, sightOf, sparesOf, unitInSight } from './unit-draw-sight.js';

const alone = 0, alive = 1, wrecked = 2, calm = 3, nothing = { visible: false };
/** 그림자가 떨어질 수 있는 가장 낮은 땅(m). 두 도시의 가장 낮은 강바닥보다 낮다. */
const lowest = -15;
/** 게임의 값이다. 치트 검증판이 하나씩 끈다. `wrecks` 와 `enemies` 는 잔해와 살아 있는 적을 묶어 그릴지, `rest` 는 묶은 잔해가 멈추면 그림자를 사본에 한 번만 얹을지(battle/shadow.js),
 * `spare` 는 화면에 닿지 않는 그림자를 뺄지, `hidden` 은 그리지 않을 쪽이다. `resting` 은 그림자가 쉬는 잔해의 수다. */
export const unitDraw = { wrecks: true, enemies: true, rest: true, spare: true, resting: 0, hidden: { enemies: false, wrecks: false, wreckShadows: false } };
/** 잔해의 그림자를 사본에 얹어 두어도 되는 동안. 빠진 자리는 사본에서 0.2초 안에 지우므로, 가라앉기 전에 지워지도록 1.1초 앞서 뺀다. */
export const lies = ({ crashed, age, holdDur }) => crashed && age < holdDur - 1.1;

/** `rows` 는 모든 기종의 사본 수, `among` 은 사본을 세우는 무리, `burning` 은 부서진 적의 목록이다. */
export function openUnitDraw({ rows, among, burning, lifetime }) {
  const own = each => { lifetime.defer(() => each.dispose()); return each; };
  const group = new T.Group(), { matrixWorld: ground } = group;
  const table = poseTable(rows, ground), paints = unitPaints(own(table.poses), lifetime), bars = healthBars(rows * 2, table.anchor, own);
  const { stand, make, put, empty, enter, settle } = unitLists(group, table.anchor, own);
  group.name = 'Unit draws';
  // 자리는 셰이더가 옮기고 무리의 행렬은 하나를 함께 쓴다.
  group.updateMatrixWorld = () => {};
  lifetime.defer(() => group.removeFromParent());
  const kinds = [], eye = sightOf(), sky = sightOf(), nook = sightOf(), at = new T.Vector3(), fall = new T.Vector3(), sweep = new Float64Array(3);
  stand(bars.mesh, 'Enemies bars', unitLayer);
  let taken = 0, shift = false, busy = false, last = 0, passed = 0, casts;

  /** 단계 하나의 [평소, 바꾸는 동안] 목록. */
  const pairOf = capacity => [make(capacity), make(capacity)];
  /** 한 기종의 사본을 모두 받아 묶음을 만든다. 로딩에서만 부른다. `charred` 는 잔해의 [어두운 강철, 그을린 장갑]이다. */
  function join(spec, { bones, links, tiers, cast, castCount, balls, bar }, copies, charred) {
    const capacity = copies.length, live = [], wreck = [], shade = make(capacity), still = make(capacity), newly = make(capacity), lead = links.find(({ mesh }) => mesh.userData.charred);
    if (taken + capacity > rows) throw new Error('자세 표의 줄이 모자랍니다: ' + spec.id);
    for (const [tier, shape] of tiers.entries()) {
      live.push(pairOf(capacity)); wreck.push(pairOf(capacity));
      if (!shape) continue;
      for (let fade = 0; fade < 2; fade++) {
        const tail = ` ${spec.id} ${tier}${fade ? ' fade' : ''}`;
        for (const { paint, receive, start, count } of shape.spans) put(live[tier][fade], shape.geometry, start, count, paints.live(paint)[fade], 'Enemies' + tail, receive);
        put(wreck[tier][fade], shape.geometry, 0, shape.count, paints.wreck(charred)[fade], 'Wrecks' + tail, true);
      }
    }
    if (cast) for (const [list, name, layer] of [[shade, 'Unit shadows ', castLayer], [still, 'Unit shadows still ', stillLayer], [newly, 'Unit shadows new ', 0]]) put(list, cast, 0, castCount, paints.shade, name + spec.id, false, layer);
    // 새로 얹는 층은 그림자가 그때만 켠다.
    for (const mesh of newly.meshes) mesh.layers.disableAll();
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
      return { copy, root, hpGroup, turret: turretGrp, wheel: wheels?.[0], bones: own, lead: copy.twinOf(lead.mesh), parts, extras, held: placeRoom(), place: placeOf(own), calm: 0, row: taken++, state: alone, burnt: false, shown: false, laid: false, fresh: false, spot: new Float64Array(6) };
    });
    const kind = { units, live, wreck, shade, still, newly, lists: [...live.flat(), ...wreck.flat()], balls, ...spares, bar, busy: false };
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
    if (laid) unit.spot.set(unit.place.bounds); else casts?.clear(unit.spot);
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
    if (barred) for (let k = 0; k < hpGroup.children.length; k++) bars.put(hpGroup.children[k], unit.place.bar);
  }
  /** 고른 기체를 지금 단계의 목록에 넣는다. 모형이 없는 단계(그림판)는 그림판을 그리는 쪽이 `copy.level` 과 `copy.hidden` 을 읽는다. */
  function list(unit, tiers) {
    const { copy, row, place: { bounds } } = unit, { level, prior, blend } = copy, next = tiers[level], before = tiers[prior];
    if (blend < 0) { if (next) enter(next[0], row, 0, bounds); return; }
    const split = copy.splits(unit.lead);
    if (next) enter(next[Number(split)], row, Number(split), bounds);
    if (before) enter(before[Number(split)], row, -Number(split), bounds);
  }
  const shows = ({ meshes }, on) => { for (let i = 0; i < meshes.length; i++) meshes[i].visible = on; };
  function gather(kind, camera) {
    const { units, live, wreck, lists } = kind, { hidden } = unitDraw;
    let moving = false, laid = false, fresh = false;
    for (let i = 0; i < lists.length; i++) empty(lists[i]);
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
      if (!copy.hidden) list(unit, burnt ? wreck : live);
    }
    for (let i = 0; i < lists.length; i++) settle(lists[i]);
    // 그림자에 드는 기체는 해의 카메라를 받은 뒤에 고른다.
    shows(kind.shade, moving); shows(kind.still, laid); shows(kind.newly, fresh);
  }
  /** 움직이는 그림자가 화면에 닿는지. 기체의 공을 해의 방향으로 가장 낮은 땅까지 쓸어 본다. */
  function reaches(unit) {
    if (!unitDraw.spare) return true;
    const { x, y, z } = fall, drop = Math.max(0, unit.place.bounds[4] - lowest) / Math.max(.02, -y);
    sweep[0] = x * drop; sweep[1] = y * drop; sweep[2] = z * drop;
    return unitInSight(unit, eye, undefined, sweep);
  }

  return {
    group, join, kinds, table, bars: bars.mesh,
    /** 사본의 행렬을 모두 맞춘 뒤, 그릴 목록을 만들기 전에 부른다. `shadows` 는 움직이는 전투 물체의 그림자(shadow.js), `now` 는 전투의 시계(초)다. */
    arrange(camera, shadows, now = 0) {
      // 묶지 않을 때는 아무 일도 하지 않는다. 끈 다음 장에 한 번만 원래 물체로 되돌린다.
      const wanted = unitDraw.wrecks || unitDraw.enemies;
      if (!wanted && !busy) return;
      busy = wanted;
      casts = shadows;
      camera.updateMatrixWorld();
      eye.take(camera);
      passed = now - last; last = now;
      shift = table.begin(at.setFromMatrixPosition(camera.matrixWorld));
      bars.begin();
      unitDraw.resting = 0;
      for (let i = 0; i < burning.length; i++) burning[i].root.lies = lies(burning[i]);
      for (let i = 0; i < kinds.length; i++) gather(kinds[i], camera);
      bars.end();
      table.send();
    },
    /** 해의 카메라에 드는 기체만 그림자를 드리운다. 그림자를 그리기 직전에 부른다. `redrawn` 이면 서 있는 그림자부터 새로 그리므로 멈춘 잔해도 모두 다시 얹는다. `patch` 는 네모 하나만 다시 그릴 때 그 네모의 카메라다. 그때는 네모에 걸친 멈춘 잔해를 다시 얹는다. */
    shade(camera, redrawn, shadows, patch) {
      sky.take(camera);
      if (patch) nook.take(patch);
      fall.setFromMatrixColumn(camera.matrixWorld, 2).negate().normalize();
      const { wreckShadows } = unitDraw.hidden;
      for (let i = 0; i < kinds.length; i++) {
        const { units, shade, still, newly, busy } = kinds[i];
        if (!busy) continue;
        empty(shade); empty(still); empty(newly);
        for (let k = 0; k < units.length; k++) {
          const unit = units[k], { shown, laid, fresh, row, copy, place: { bounds } } = unit;
          if (!shown || unit.burnt && wreckShadows) continue;
          const again = redrawn || !fresh;
          if (laid && again && !redrawn && !(patch && unitInSight(unit, nook))) continue;
          // 그리는 끝 밖에 있던 잔해는 돌아온 장에 얹는다.
          unit.fresh = laid && copy.level >= rules.wreck.gone;
          if (copy.level >= rules.wreck.gone || !unitInSight(unit, sky) || !laid && !reaches(unit)) continue;
          enter(!laid ? shade : again ? still : newly, row, 0, bounds);
        }
        settle(shade); settle(still); settle(newly);
        if (newly.count) for (let k = 0; k < newly.meshes.length; k++) shadows.lay(newly.meshes[k]);
      }
    },
    /** 로딩에서 셰이더와 버퍼를 올릴 때 그릴 것. [본 화면, 그림자]다. */
    entries({ lists, shade, still, newly }) {
      const entry = object => ({ object, geometry: object.geometry, material: object.material, start: object.geometry.drawRange.start });
      return [[...lists.flatMap(({ meshes }) => meshes), ...kinds.length === 1 ? [bars.mesh] : []].map(entry), [shade, still, newly].flatMap(({ meshes }) => meshes).map(entry)];
    },
  };
}
