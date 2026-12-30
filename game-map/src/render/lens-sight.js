// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 렌즈의 붉은 빛무리는 깜박이므로 그림판에 찍지 않고 그 앞에 따로 그린다. 어느 쪽에서 보면 포탑에 가리는지는 로딩에서 한 번 재어 둔다.
import * as T from 'three';

const turns = 16, rises = [.1, .4, .8, 1.25];

/** `meshes` 는 포탑의 좌표(`matrixWorld`)에 세운 메시들, `point` 는 그 좌표에서 빛무리의 가운데, `wide` 는 빛무리의 폭(m)이다. 눈의 방향(포탑의 좌표)에서 빛무리의 반이 넘게 보이는지 답하는 함수를 준다. */
export function lensSight(meshes, point, wide) {
  const ray = new T.Raycaster(), seen = [], way = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), found = [];
  ray.layers.enableAll();
  for (const rise of rises) for (let turn = 0; turn < turns; turn++) {
    const angle = turn / turns * Math.PI * 2;
    way.set(Math.sin(angle) * Math.cos(rise), Math.sin(rise), Math.cos(angle) * Math.cos(rise));
    side.set(Math.cos(angle), 0, -Math.sin(angle)); up.crossVectors(way, side);
    let open = 0;
    for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ray.ray.origin.copy(point).addScaledVector(side, x * wide / 4).addScaledVector(up, y * wide / 4); ray.ray.direction.copy(way);
      found.length = 0;
      if (!ray.intersectObjects(meshes, false, found).length) open++;
    }
    seen.push(open > 2);
  }
  return ({ x, y, z }) => {
    const rise = Math.atan2(y, Math.hypot(x, z));
    let row = 0;
    while (row < rises.length - 1 && rise > (rises[row] + rises[row + 1]) / 2) row++;
    return seen[row * turns + (Math.round(Math.atan2(x, z) / (Math.PI * 2) * turns) + turns) % turns];
  };
}
