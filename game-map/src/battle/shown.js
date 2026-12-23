// 정본: [숨긴 풀](../../../design/RENDERING-STRATEGY-CANON.md#숨긴-풀)

/** 숨긴 자식 아래로는 내려가지 않고 위치 행렬을 맞춘다. 풀에 넣어 둔 유닛과 잔해 1만여 개를 그림마다 훑지 않는다.
 * 숨은 동안 부모가 움직였으면 다시 보일 때 아래까지 새로 맞춘다. */
export function updateShown(force) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) {
      if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      else this.matrixWorld.copy(this.matrix);
    }
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const { children } = this;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!child.visible) { child.moved ||= force; continue; }
    if (child.moved) { child.moved = false; child.updateMatrixWorld(true); }
    else child.updateMatrixWorld(force);
  }
}

/** 한 장을 그리는 동안 `root.children` 이 보이는 물체만 담은 납작한 목록이 된다. three.js 는 본화면과 그림자 두 패스에서 이 목록만 훑는다.
 * 무리는 담지 않고 그 아래의 메시·점·선·빛을 담는다. 그리는 물체의 자식은 그 물체와 함께 훑으므로 따로 담지 않는다. */
export function flatWhileDrawing(root) {
  const kept = root.children, flat = [];
  let count = 0, drawing = false;
  function take(children) {
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!child.visible) continue;
      if (child.isMesh || child.isLight || child.isPoints || child.isLine || child.isSprite) flat[count++] = child;
      else take(child.children);
    }
  }
  Object.defineProperty(root, 'children', { configurable: true, enumerable: true, get: () => drawing ? flat : kept });
  return {
    /** 위치 행렬을 맞춘 뒤 목록을 만든다. 그리는 동안 three.js 가 행렬을 다시 맞추지 않는다. */
    begin() {
      if (drawing) return;
      root.updateMatrixWorld();
      count = 0;
      if (root.visible) take(kept);
      flat.length = count;
      drawing = true;
    },
    end() { drawing = false; },
    get drawing() { return drawing; },
  };
}
