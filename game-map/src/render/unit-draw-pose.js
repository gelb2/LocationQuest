// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 자세 표. 한 줄이 한 기이고 첫 칸은 바퀴가 돈 각과 단계 전환의 정도, 그 뒤로 무리마다 세 칸씩 3×4 행렬이다(unit-draw-paint.js 가 읽는다).
import * as T from 'three';

/** 한 기의 움직이는 무리는 이 수를 넘지 않는다. 자세 표의 너비가 여기에서 정해진다. */
export const mostBones = 6;
const step = 256;
/** `object` 에서 `root` 까지 숨긴 무리가 하나도 없는지. */
export function isUp(object, root) { while (object !== root && object.visible) object = object.parent; return object.visible; }

/** 이보다 작은 움직임(m, 회전은 사원수의 값)은 멈춘 것으로 본다. 땅에 닿은 포탑의 속도는 0 에 끝없이 가까워지기만 해서, 화면에 드러나지 않는 값으로 깨어나기를 되풀이한다. */
const within = 1e-5;
/** 잔해를 옮기는 코드는 차체의 자리와 회전, 날아간 포탑만 바꾼다. 그 값이 `held` 에 적어 둔 것과 같은지 보고, `keep` 이면 새로 적는다. */
export function samePlace({ root, turret, held }, keep) {
  let equal = true;
  for (let k = 0; k < 2; k++) {
    const object = k ? turret : root;
    if (!object) continue;
    const { position, quaternion } = object, at = k * 7;
    for (let i = 0; i < 7; i++) {
      const value = i === 0 ? position.x : i === 1 ? position.y : i === 2 ? position.z : i === 3 ? quaternion.x : i === 4 ? quaternion.y : i === 5 ? quaternion.z : quaternion.w;
      if (Math.abs(held[at + i] - value) > within) equal = false;
      if (keep) held[at + i] = value;
    }
  }
  const up = turret ? Number(turret.visible) : 0;
  if (held[14] !== up) { equal = false; if (keep) held[14] = up; }
  return equal;
}
/** `samePlace` 가 적어 두는 자리. */
export const placeRoom = () => new Float64Array(15);

/** `ground` 는 묶음 전체의 행렬, `most` 는 한 줄에 적는 무리의 상한이다. 표에는 가까운 기준점에서 잰 자리를 적는다. */
export function poseTable(rows, ground, most = mostBones) {
  const texels = 1 + 3 * most, table = new Float32Array(rows * texels * 4), poses = new T.DataTexture(table, texels, rows, T.RGBAFormat, T.FloatType), anchor = new T.Vector3(), fresh = new Float32Array(texels * 4);
  let changes = 0, placed = false;
  /** `fresh` 의 앞 `size` 칸을 줄에 옮기고 달라진 칸을 센다. 값을 함수에 하나씩 넘기면 엔진이 객체를 만든다. */
  function put(row, size) {
    const at = row * texels * 4;
    for (let i = 0; i < size; i++) if (table[at + i] !== fresh[i]) { table[at + i] = fresh[i]; changes++; }
  }
  return {
    table, poses, anchor,
    /** 이번 장에 바뀐 값의 수. */
    get changes() { return changes; },
    /** 한 장을 시작한다. 기준점은 멀리 갔을 때만 옮겨 멈춘 잔해의 값이 장마다 바뀌지 않는다. 옮겼으면 참이다. */
    begin({ x, z }) {
      changes = 0;
      if (placed && Math.abs(x - anchor.x) <= step && Math.abs(z - anchor.z) <= step) return false;
      placed = true;
      anchor.set(Math.round(x), 0, Math.round(z));
      ground.makeTranslation(anchor);
      return true;
    },
    /** 무리의 행렬을 표에 옮긴다. 값이 같으면 표를 다시 올리게 하지 않는다. 숨은 무리는 0 으로 두어 화소가 생기지 않는다. */
    write({ root, bones, row, copy, wheel }) {
      fresh[0] = wheel ? wheel.rotation.x : 0; fresh[1] = copy.blend;
      let at = 4;
      for (let k = 0; k < bones.length; k++, at += 12) {
        if (!isUp(bones[k], root)) { fresh.fill(0, at, at + 12); continue; }
        const m = bones[k].matrixWorld.elements;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) fresh[at + i * 4 + j] = m[j * 4 + i];
        fresh[at + 3] = m[12] - anchor.x; fresh[at + 7] = m[13] - anchor.y; fresh[at + 11] = m[14] - anchor.z;
      }
      put(row, at);
    },
    /** 그리지 않는 기체의 줄을 비운다. 표만 보고 그림자가 바뀌었는지 가리는 도구(cheat/gate/shadow-dirty.js)가 사라진 것을 안다. */
    clear({ row, bones }) { const size = 4 + bones.length * 12; fresh.fill(0, 0, size); put(row, size); },
    /** 쉬는 잔해는 단계를 바꾸는 정도만 다시 적는다. */
    blend({ row, copy }) { fresh[0] = copy.blend; const at = row * texels * 4 + 1; if (table[at] !== fresh[0]) { table[at] = fresh[0]; changes++; } },
    send() { if (changes) poses.needsUpdate = true; },
  };
}
