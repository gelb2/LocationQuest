// 정본: [유닛의 그림자](../../../design/BATTLE-CANON.md#유닛의-그림자)
// 내 전차, 호위전차, 부포, 강하 컨테이너의 그림자. 따로 지어 둔, 세모가 적은 도형(shadow-own.json)이 드리운다. 가까운 도형은 세모 수가 비슷한 것끼리, 먼 도형은 모두 함께 한 번에 그린다.
import * as T from 'three';
import made from './shadow-own.json' with { type: 'json' };
import { castLayer } from '../shared/unit-layers.js';
import * as hull from '../../../game-mode/src/tank/hull.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { moduleBones, tankBones } from './shadow-own-bones.js';
import { unitLists } from '../render/unit-draw-list.js';
import { poseTable } from '../render/unit-draw-pose.js';
import { locateUnit, placeOf } from '../render/unit-draw-sight.js';
import { shadeSheet } from './unit-shades.js';

const ids = Object.keys(made), most = Math.max(...ids.map(id => made[id].bones.length));
/** 가까운 도형을 함께 그리는 무리와 메시의 이름. 부포와 컨테이너의 문은 세모가 적어 한데 모은다. */
const names = { tank: 'Player shadow', escort: 'Escort shadow', pod: 'Escort containers shadow', small: 'Escort guns shadow' }, crowds = Object.keys(names), crowdOf = id => crowds.includes(id) ? crowds.indexOf(id) : crowds.length - 1;
/** 전차 하나, 호위전차와 그 부포, 컨테이너와 문이 넷씩, 나머지는 내 전차의 부포와 땅에 내려놓은 부포다. */
const rows = 48;

/** 도형의 무리마다 감싸는 공 [x, y, z, 반지름]과 상자 [가운데, 반 길이]. */
function roomOf({ bones, near: { at } }) {
  const balls = new Float32Array(bones.length * 4), boxes = new Float32Array(bones.length * 6), box = new T.Box3(), v = new T.Vector3(), middle = new T.Vector3();
  for (const k of bones.keys()) {
    const spots = [];
    for (let i = 0; i < at.length; i += 4) if (at[i + 3] === k) spots.push(new T.Vector3(at[i] / 100, at[i + 1] / 100, at[i + 2] / 100));
    if (!spots.length) continue;
    box.setFromPoints(spots).getCenter(middle).toArray(balls, k * 4);
    balls[k * 4 + 3] = Math.max(...spots.map(spot => spot.distanceTo(middle)));
    middle.toArray(boxes, k * 6); box.getSize(v).multiplyScalar(.5).toArray(boxes, k * 6 + 3);
  }
  return { balls, boxes };
}
/** 물체부터 `top` 까지 숨긴 무리가 하나도 없고 그 아래에 달려 있는지. 호위전차와 컨테이너는 어디에도 달지 않아 `top` 이 비어 있다(escort-draw.js). */
function stands(object, top) {
  while (object && object !== top) { if (!object.visible) return false; object = object.parent; }
  return object === top;
}

/** `camera` 는 본 화면, `scene` 은 전투 장면, `shadows` 는 움직이는 그림자를 얹는 자리(shadow.js)다. 내 전차와 부포는 여기서 바로 맡고, 무장고에서 늘어난 부포도 다음 그림부터 드리운다. */
export function ownShades({ camera, scene, shadows, lifetime }) {
  const own = each => { lifetime.defer(() => each.dispose()); return each; };
  const group = new T.Group(), table = poseTable(rows, group.matrixWorld, most);
  own(table.poses);
  group.name = 'Own shades';
  // 자리는 셰이더가 옮기고 무리의 행렬은 하나를 함께 쓴다. 비어서 끈 목록은 그릴 목록(shown.js)을 만들기 전에 다시 켠다. 무엇이 그림자에 드는지는 그 뒤에 정해진다.
  group.updateMatrixWorld = () => { for (let i = 0; i < all.length; i++) all[i].meshes[0].visible = true; };
  const { make, put, empty, enter, settle } = unitLists(group, table.anchor, own), rooms = ids.map(id => roomOf(made[id]));
  const lines = ids.map(() => 0);
  /** 도형 여럿을 한 목록으로. `lines` 는 이름마다 그 목록에서의 줄이다. */
  function listOf(list, part, name) {
    const sheet = shadeSheet(list.map(id => made[id][part]), table.poses, own), drawn = make(rows);
    list.forEach((id, line) => sheet.write(line, made[id].bones.map((_, k) => k)));
    put(drawn, sheet.geometry, 0, sheet.width, sheet.paint, name, false, castLayer);
    drawn.meshes[0].userData.shadowOnly = true;
    return drawn;
  }
  const near = crowds.map((name, i) => { const list = ids.filter(id => crowdOf(id) === i); list.forEach((id, line) => { lines[ids.indexOf(id)] = line; }); return listOf(list, 'near', names[name]); });
  const far = listOf(ids, 'far', 'Escort shadow far'), all = [...near, far], casters = [], armed = new Set();
  /** `bones` 는 무리의 이름마다의 물체(shadow-own-bones.js), `over` 는 그것이 달린 장면이다. */
  function add(id, bones, over = scene) {
    const kind = ids.indexOf(id);
    if (kind < 0) throw new Error('그림자 도형이 없습니다: ' + id);
    const objects = made[id].bones.map(name => bones[name]);
    if (objects.includes(undefined)) throw new Error('그림자 도형의 무리가 게임에 없습니다: ' + id);
    const caster = { id, kind, over, root: objects[0], bones: objects, place: placeOf(objects), copy: { blend: 0 }, row: 0 };
    casters.push(caster);
  }
  function arm(module) {
    if (armed.has(module)) return;
    armed.add(module);
    add(module.userData.id, moduleBones(module));
  }
  const each = {
    group, near, far, casters,
    /** 호위전차와 그 부포, 컨테이너와 문을 맡는다. `escort` 는 openEscort 의 것이다. */
    join({ tanks, drop: { pods } }) {
      for (const tank of tanks) { add('escort', tank, null); if (tank.slotMod) add(tank.slotMod.userData.id, moduleBones(tank.slotMod), null); }
      for (const { root, frontDoor } of pods) { add('pod', { root }, null); add('door', { root: frontDoor }, null); }
    },
    /** 그림자를 그리기 직전에 부른다. `sight` 는 그림자가 화면에 닿는지 가리는 눈(shadow-sight.js)이다. */
    shade(sight) {
      for (let i = 0; i < weaponModules.length; i++) arm(weaponModules[i]);
      table.begin(camera.position);
      for (let i = 0; i < all.length; i++) empty(all[i]);
      let row = 0;
      for (let i = 0; i < casters.length && row < rows; i++) {
        const caster = casters[i], { kind, root, over, place } = caster;
        if (!stands(root, over)) continue;
        locateUnit(caster, rooms[kind]);
        if (!sight.lit(place) || !sight.reaches(place)) continue;
        caster.row = row;
        table.write(caster);
        if (sight.fine) enter(near[crowdOf(caster.id)], row, lines[kind], place.bounds); else enter(far, row, kind, place.bounds);
        row++;
      }
      for (let i = 0; i < all.length; i++) settle(all[i]);
      table.send();
    },
  };
  add('tank', tankBones(hull));
  scene.draw(group);
  const close = shadows.ahead(each.shade);
  lifetime.defer(() => { close(); group.removeFromParent(); });
  return each;
}
