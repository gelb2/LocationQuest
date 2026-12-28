// 정본: [내 전차를 그리는 법](../../../design/RENDERING-STRATEGY-CANON.md#내-전차를-그리는-법)
/** 도형들의 정점(0.1mm까지)과 순서를 숫자 하나로 줄인다. 구운 목록이 지금 모양에서 나온 것인지 시험이 견준다. */
export function printOf(geometries) {
  let hash = 2166136261;
  const add = value => { hash = Math.imul(hash ^ value, 16777619) >>> 0; };
  for (const { attributes: { position }, index } of geometries) {
    for (let i = 0; i < position.count * 3; i++) add(Math.round(position.array[i] * 1e4));
    for (let i = 0; i < (index?.count ?? 0); i++) add(index.getX(i));
  }
  return hash;
}
