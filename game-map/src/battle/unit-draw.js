// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 같은 기종의 적과 잔해를 기종·거리 단계마다 한 번에 그린다. 사본의 물체는 그대로 두고 자리만 자세 표에 옮긴다.
// 판정, 건카메라, 떨어져 나간 포탑은 원래 물체를 쓴다. 투명한 유리, 궤도판, 항법등, 불꽃은 묶지 않는다.
// 멈춘 잔해는 다시 움직일 때까지 행렬을 맞추지도, 부품을 훑지도 않는다.
import * as T from 'three';
import { castLayer, stillLayer, unitLayer } from '../shared/unit-layers.js';
import { healthBars } from './unit-draw-bars.js';
import { unitPaints } from './unit-draw-paint.js';
import { isUp, placeRoom, poseTable, samePlace } from './unit-draw-pose.js';

const alone = 0, alive = 1, wrecked = 2, calm = 3, nothing = { visible: false };
/** 치트 검증판이 바꾸는 값. `wrecks` 와 `enemies` 는 잔해와 살아 있는 적을 묶어 그릴지, `rest` 는 묶은 잔해가 멈추면 그림자를 사본에 한 번만 얹을지(battle/shadow.js), `hidden` 은 그리지 않을 쪽이다.
 * 재기 전까지 게임은 셋 다 하지 않는다. `resting` 은 그림자가 쉬는 잔해의 수다. */
export const unitDraw = { wrecks: false, enemies: false, rest: false, resting: 0, hidden: { enemies: false, wrecks: false } };
/** 잔해의 그림자를 사본에 얹어 두어도 되는 동안. 사본은 1초에 한 번까지만 새로 그리므로 가라앉기 1.1초 전에 뺀다. */
export const lies = ({ crashed, age, holdDur }) => crashed && age < holdDur - 1.1;

/** `rows` 는 모든 기종의 사본 수, `among` 은 사본을 세우는 무리, `burning` 은 부서진 적의 목록이다. */
export function openUnitDraw({ rows, among, burning, lifetime }) {
  const own = each => { lifetime.defer(() => each.dispose()); return each; };
  const group = new T.Group(), { matrixWorld: ground } = group, middle = new T.Sphere(new T.Vector3(), Infinity);
  const table = poseTable(rows, ground), paints = unitPaints(own(table.poses), lifetime), bars = healthBars(rows * 2, table.anchor, own);
  group.name = 'Unit draws';
  // 자리는 셰이더가 옮기고 무리의 행렬은 하나를 함께 쓴다.
  group.updateMatrixWorld = () => {};
  lifetime.defer(() => group.removeFromParent());
  const kinds = [], frustum = new T.Frustum(), view = new T.Matrix4(), ball = new T.Sphere();
  bars.mesh.boundingSphere = middle;
  still(bars.mesh, 'Enemies bars', unitLayer);
  let taken = 0, shift = false, busy = false, lost = false;

  function still(mesh, name, layer) {
    mesh.name = name; mesh.matrixWorld = ground; mesh.updateMatrixWorld = group.updateMatrixWorld;
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = mesh.visible = false;
    mesh.layers.set(layer);
    group.add(mesh);
    return mesh;
  }
  /** 한 번에 그릴 기체의 줄 번호 목록. 같은 목록을 그리는 메시가 나눠 쓴다. */
  function listOf(capacity) { return { place: new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage), count: 0, meshes: [] }; }
  function put(list, geometry, start, count, paint, name, receive, layer = unitLayer) {
    const shape = new T.InstancedBufferGeometry();
    for (const [key, attribute] of Object.entries(geometry.attributes)) shape.setAttribute(key, attribute);
    shape.setIndex(geometry.index); shape.setAttribute('place', list.place); shape.setDrawRange(start, count);
    shape.instanceCount = 1; shape.boundingSphere = middle;
    const mesh = still(new T.Mesh(own(shape), paint), name, layer);
    mesh.receiveShadow = receive;
    list.meshes.push(mesh);
  }
  /** 단계 하나의 [평소, 바꾸는 동안] 목록. */
  const pairOf = capacity => [listOf(capacity), listOf(capacity)];

  /** 한 기종의 사본을 모두 받아 묶음을 만든다. 로딩에서만 부른다. `charred` 는 잔해의 [어두운 강철, 그을린 장갑]이다. */
  function join(spec, { bones, links, tiers, cast, castCount, reach }, copies, charred) {
    const capacity = copies.length, live = [], wreck = [], shade = listOf(capacity), still = listOf(capacity), newly = listOf(capacity), lead = links.find(({ mesh }) => mesh.userData.charred);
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
    const units = copies.map(copy => {
      const { root, turretGrp, hpGroup, wheels } = copy.made, parts = links.map(({ mesh }) => ({ object: copy.twinOf(mesh), clear: mesh.material.transparent }));
      for (const { object } of parts) { object.grouped = false; const other = copy.otherOf(object); if (other) other.grouped = false; }
      for (const bar of hpGroup.children) bar.grouped = false;
      // 잔해가 되어도 묶지 않는 것: 궤도판, 항법등, 꺼지지 않은 불꽃.
      const extras = [], drawn = new Set(parts.map(({ object }) => object));
      root.traverse(object => { if (object.isMesh && !drawn.has(object) && !object.userData.lodOutgoing && !object.userData.isHitProxy && object.parent !== hpGroup) extras.push(object); });
      Object.assign(root, { still: false, grouped: false, lies: false, extras: extras.map(() => nothing) });
      return { copy, root, hpGroup, turret: turretGrp, wheel: wheels?.[0], bones: bones.map(copy.twinOf), lead: copy.twinOf(lead.mesh), parts, extras, held: placeRoom(), calm: 0, row: taken++, state: alone, shown: false, laid: false, fresh: false };
    });
    const kind = { units, live, wreck, shade, still, newly, lists: [...live.flat(), ...wreck.flat()], reach: reach * 1.2 + 1, busy: false };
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
    if (!laid) lost = true;
  }
  /** 떨어져 나간 포탑은 차체와 멀어진다. 둘 가운데 하나라도 보이면 그린다. */
  function seen({ root, turret }, reach) {
    ball.radius = reach;
    ball.center.setFromMatrixPosition(root.matrixWorld);
    if (frustum.intersectsSphere(ball)) return true;
    if (!turret || turret.matrixWorldAutoUpdate) return false;
    ball.center.setFromMatrixPosition(turret.matrixWorld);
    return frustum.intersectsSphere(ball);
  }
  function enter(list, row, way) {
    const { array } = list.place, at = list.count++ * 2;
    if (array[at] === row && array[at + 1] === way) return;
    array[at] = row; array[at + 1] = way;
    list.place.needsUpdate = true;
  }
  function settle({ meshes, count }) {
    for (let i = 0; i < meshes.length; i++) { meshes[i].visible = count > 0; meshes[i].geometry.instanceCount = count; }
  }
  const shows = ({ meshes }, on) => { for (let i = 0; i < meshes.length; i++) meshes[i].visible = on; };
  function gather(kind) {
    const { units, live, wreck, reach, lists } = kind, { hidden } = unitDraw;
    let moving = false, laid = false, fresh = false;
    for (let i = 0; i < lists.length; i++) lists[i].count = 0;
    kind.busy = false;
    for (let i = 0; i < units.length; i++) {
      const unit = units[i], { root, copy, row, hpGroup } = unit, burnt = Array.isArray(unit.lead.material), state = burnt ? unitDraw.wrecks ? wrecked : alone : unitDraw.enemies ? alive : alone;
      if (unit.state !== state) mark(unit, state);
      if (root.still && !(state === wrecked && root.visible && samePlace(unit, false))) wake(unit);
      const before = unit.shown;
      unit.shown = state !== alone && among.visible && root.visible && !(burnt ? hidden.wrecks : hidden.enemies);
      if (!unit.shown) {
        if (before) { lay(unit, false); if (root.still) wake(unit); table.clear(unit); }
        continue;
      }
      kind.busy = true;
      if (!root.still) {
        const written = table.changes;
        table.write(unit);
        if (state === wrecked && table.changes === written && !shift) { if (++unit.calm >= calm) rest(unit); } else unit.calm = 0;
      } else if (shift) table.write(unit);
      else table.blend(unit);
      lay(unit, unitDraw.rest && root.still && root.lies);
      if (unit.laid) { unitDraw.resting++; laid = true; fresh ||= unit.fresh; } else moving = true;
      if (!seen(unit, reach)) continue;
      const tiers = burnt ? wreck : live, { level, prior, blend } = copy;
      if (blend < 0) enter(tiers[level][0], row, 0);
      else if (copy.splits(unit.lead)) { enter(tiers[level][1], row, 1); enter(tiers[prior][1], row, -1); }
      else { enter(tiers[level][0], row, 0); enter(tiers[prior][0], row, 0); }
      if (!burnt && hpGroup.visible) for (let k = 0; k < hpGroup.children.length; k++) bars.put(hpGroup.children[k]);
    }
    for (let i = 0; i < lists.length; i++) settle(lists[i]);
    // 그림자에 드는 기체는 해의 카메라를 받은 뒤에 고른다.
    shows(kind.shade, moving); shows(kind.still, laid); shows(kind.newly, fresh);
  }
  function look(camera) { frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); }

  return {
    group, join, kinds, table, bars: bars.mesh,
    /** 사본의 행렬을 모두 맞춘 뒤, 그릴 목록을 만들기 전에 부른다. `shadows` 는 움직이는 전투 물체의 그림자(shadow.js)다. */
    arrange(camera, shadows) {
      // 묶지 않을 때는 옛 방식 그대로 아무 일도 하지 않는다. 끈 다음 장에 한 번만 원래 물체로 되돌린다.
      const wanted = unitDraw.wrecks || unitDraw.enemies;
      if (!wanted && !busy) return;
      busy = wanted;
      camera.updateMatrixWorld();
      look(camera);
      shift = table.begin(ball.center.setFromMatrixPosition(camera.matrixWorld));
      bars.mesh.count = unitDraw.resting = 0;
      for (let i = 0; i < burning.length; i++) burning[i].root.lies = lies(burning[i]);
      for (let i = 0; i < kinds.length; i++) gather(kinds[i]);
      bars.end();
      table.send();
      if (lost) { lost = false; shadows.owe(); }
    },
    /** 해의 카메라에 드는 기체만 그림자를 드리운다. 그림자를 그리기 직전에 부른다. `redrawn` 이면 서 있는 그림자부터 새로 그리므로 멈춘 잔해도 모두 다시 얹는다. */
    shade(camera, redrawn, shadows) {
      look(camera);
      for (let i = 0; i < kinds.length; i++) {
        const { units, shade, still, newly, reach, busy } = kinds[i];
        if (!busy) continue;
        shade.count = still.count = newly.count = 0;
        for (let k = 0; k < units.length; k++) {
          const unit = units[k], { shown, laid, fresh, row } = unit;
          unit.fresh = false;
          if (!shown || laid && !redrawn && !fresh || !seen(unit, reach)) continue;
          enter(!laid ? shade : redrawn ? still : newly, row, 0);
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
