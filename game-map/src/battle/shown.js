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
