// 정본: [숨긴 풀](../../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)
import { Object3D } from 'three';

const own = Object3D.prototype.updateMatrixWorld;

/** 숨긴 자식 아래로는 내려가지 않고 위치 행렬을 맞춘다. 풀에 넣어 둔 유닛과 잔해 1만여 개도, 보이는 유닛 안에 숨긴 다른 단계의 모형도 그림마다 훑지 않는다.
 * 숨은 동안 부모가 움직였으면 다시 보일 때 아래까지 새로 맞춘다. */
export function updateShown(force) { follow(this, force === true); }
function follow(object, force) {
  if (object.matrixAutoUpdate) object.updateMatrix();
  if (object.matrixWorldNeedsUpdate || force) {
    if (object.matrixWorldAutoUpdate) {
      if (object.parent) object.matrixWorld.multiplyMatrices(object.parent.matrixWorld, object.matrix);
      else object.matrixWorld.copy(object.matrix);
    }
    object.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const { children } = object;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!child.visible) { child.moved ||= force; continue; }
    const must = force || child.moved === true;
    if (child.moved) child.moved = false;
    if (child.updateMatrixWorld === own) follow(child, must); else child.updateMatrixWorld(must);
  }
}

let turn = 0, walking = false;
const located = new WeakMap();
/** 장면을 한 번 훑는다. 그동안은 아무것도 움직이지 않는다. */
export function walkShown(root, force) {
  if (walking) return updateShown.call(root, force);
  turn++; walking = true;
  try { updateShown.call(root, force); } finally { walking = false; }
}
/** 훑는 차례와 상관없이 `object` 의 세계 행렬을 지금 값으로 맞춘다. 벽 조각 수백 장이 같은 층·건물·장면을 거슬러 올라가므로, 한 번 훑는 동안에는 부모마다 한 번만 셈한다. */
export function locate(object) {
  if (!walking) { object.updateWorldMatrix(true, false); return; }
  if (located.get(object) === turn) return;
  if (object.parent) locate(object.parent);
  object.updateWorldMatrix(false, false);
  located.set(object, turn);
}

/** 한 장을 그리는 동안 `root.children` 이 보이는 물체만 담은 납작한 목록이 된다. three.js 는 본화면과 그림자 두 패스에서 이 목록만 훑는다.
 * 무리는 담지 않고 그 아래의 메시·점·선·빛을 담는다. 그리는 물체의 자식은 그 물체와 함께 훑으므로 따로 담지 않는다. */
export function flatWhileDrawing(root) {
  const kept = root.children, flat = [];
  let count = 0, drawing = false, restore;
  const afterDraw = close => { restore = close; };
  function take(children) {
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      // `unseen` 은 그리는 끝이나 화면 밖에 있거나 건물에 가린 유닛이다. 부품까지 통째로 넘긴다(unit-draw.js).
      if (!child.visible || child.unseen) continue;
      // `grouped` 는 묶음이 대신 그리는 것이다. 통째로 묶은 잔해는 묶지 않은 것만 따로 적어 둔다(unit-draw.js).
      if (child.grouped) { if (child.extras) take(child.extras); continue; }
      if (child.isMesh || child.isLight || child.isPoints || child.isLine || child.isSprite) flat[count++] = child;
      else take(child.children);
    }
  }
  Object.defineProperty(root, 'children', { configurable: true, enumerable: true, get: () => drawing ? flat : kept });
  return {
    /** 위치 행렬을 맞춘 뒤, 목록을 만들기 전에 할 일. 한 장 동안 쓰는 값은 되돌릴 함수를 등록한다. */
    placed: undefined,
    /** 위치 행렬을 맞춘 뒤 목록을 만든다. 그리는 동안 three.js 가 행렬을 다시 맞추지 않는다. */
    begin() {
      if (drawing) return;
      try {
        root.updateMatrixWorld();
        this.placed?.(afterDraw);
        count = 0;
        if (root.visible) take(kept);
        flat.length = count;
        drawing = true;
      } catch (error) {
        this.end();
        throw error;
      }
    },
    end() {
      drawing = false;
      const close = restore;
      restore = undefined;
      close?.();
    },
    get drawing() { return drawing; },
  };
}
