import * as T from 'three';

/** 부품을 조각의 좌표에 세운 메시들. `level` 은 찍는 거리 단계다. */
export function standing({ frame, parts }, level) {
  const step = new T.Matrix4();
  return parts.map(({ object, levels }) => {
    const mesh = object.clone(false);
    mesh.geometry = levels[level] ?? levels[0]; mesh.visible = true; mesh.matrixWorld.identity();
    for (let at = object; at !== frame; at = at.parent) mesh.matrixWorld.premultiply(at.matrixAutoUpdate ? step.compose(at.position, at.quaternion, at.scale) : at.matrix);
    return mesh;
  });
}
