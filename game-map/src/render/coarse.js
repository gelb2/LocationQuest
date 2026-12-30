// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 가까운 모형에서 먼 단계의 모형을 만든다. `grain`(m)보다 가까운 정점을 한자리에 모아, 화면에서 한 화소가 안 되는 모서리 깎기와 볼트가 사라진다.
import * as T from 'three';

/** 부품이 다르면(`part` 의 재질 줄과 바퀴 축) 모으지 않는다. 구르는 바퀴와 선 틀이 이어지지 않는다. 법선과 UV 는 정점의 것을 그대로 써서 면의 밝기가 바뀌지 않는다. */
export function coarse(geometry, grain) {
  const { position, normal, part } = geometry.attributes, { count } = position, { index } = geometry, corners = index?.count ?? count;
  const cells = new Map(), cellOf = new Uint32Array(count), sums = [];
  for (let i = 0; i < count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const key = [Math.round(x / grain), Math.round(y / grain), Math.round(z / grain), part ? [part.getX(i), part.getY(i), part.getZ(i), part.getW(i)] : ''].join();
    let cell = cells.get(key);
    if (cell === undefined) { cell = sums.length; cells.set(key, cell); sums.push([0, 0, 0, 0]); }
    const sum = sums[cell];
    sum[0] += x; sum[1] += y; sum[2] += z; sum[3]++;
    cellOf[i] = cell;
  }
  // 같은 자리와 같은 쪽을 보는 정점은 하나로 줄인다.
  const kept = new Map(), from = [], order = [], seen = new Set();
  function vertex(i) {
    const key = cellOf[i] + ' ' + (normal ? [normal.getX(i), normal.getY(i), normal.getZ(i)].map(v => Math.round(v * 3)).join() : '');
    let at = kept.get(key);
    if (at === undefined) { at = from.length; kept.set(key, at); from.push(i); }
    return at;
  }
  const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: corners, materialIndex: 0 }], made = new T.BufferGeometry();
  for (const { start, count: length, materialIndex } of groups) {
    const first = order.length;
    for (let i = start; i < start + length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k), [p, q, r] = [cellOf[a], cellOf[b], cellOf[c]];
      if (p === q || q === r || r === p) continue;
      // 겹쳐 모인 같은 면은 한 번만 그린다. 가장 작은 번호부터 돌려 적어 앞뒤가 다른 면은 남긴다.
      const least = Math.min(p, q, r), face = least === p ? `${p} ${q} ${r}` : least === q ? `${q} ${r} ${p}` : `${r} ${p} ${q}`;
      if (seen.has(face)) continue;
      seen.add(face);
      order.push(vertex(a), vertex(b), vertex(c));
    }
    if (geometry.groups.length && order.length > first) made.addGroup(first, order.length - first, materialIndex);
  }
  for (const [name, { array, itemSize, normalized, isFloat16BufferAttribute }] of Object.entries(geometry.attributes)) {
    const own = new array.constructor(from.length * itemSize);
    from.forEach((i, at) => { for (let k = 0; k < itemSize; k++) own[at * itemSize + k] = name === 'position' ? sums[cellOf[i]][k] / sums[cellOf[i]][3] : array[i * itemSize + k]; });
    const attr = new T.BufferAttribute(own, itemSize, normalized);
    if (isFloat16BufferAttribute) attr.isFloat16BufferAttribute = true;
    made.setAttribute(name, attr);
  }
  made.setIndex(new T.BufferAttribute(from.length > 65535 ? new Uint32Array(order) : new Uint16Array(order), 1));
  made.computeBoundingBox(); made.computeBoundingSphere();
  return made;
}
