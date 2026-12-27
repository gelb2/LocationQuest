// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
import * as THREE from 'three';

/** `size` m 칸 안의 꼭짓점을 한 자리로 모아 삼각형을 줄인 도형. 한 화소보다 작은 부품은 한 점으로 모여 사라진다.
 * 자리는 칸마다 하나라 틈이 벌어지지 않고, 색과 면의 방향은 칸 안에서도 따로 두어 도장의 경계와 꺾인 모서리가 남는다. */
export function coarser(geometry, size) {
  const { position, normal, color, index } = Object.assign({ index: geometry.index }, geometry.attributes), { count } = position;
  const spots = new Map(), corners = new Map(), spotOf = new Uint32Array(count), cornerOf = new Uint32Array(count);
  const at = new THREE.Vector3(), facing = new THREE.Vector3(), tone = new THREE.Color();
  const add = (map, key, make) => { if (!map.has(key)) map.set(key, Object.assign(make(), { id: map.size })); return map.get(key); };
  for (let i = 0; i < count; i++) {
    at.fromBufferAttribute(position, i); facing.fromBufferAttribute(normal, i); tone.fromBufferAttribute(color, i);
    const cell = [at.x, at.y, at.z].map(value => Math.round(value / size)).join(), spot = add(spots, cell, () => ({ sum: new THREE.Vector3(), many: 0 }));
    spot.sum.add(at); spot.many++;
    // 여섯 쪽과 그 사이로 나눈 방향, 8단계로 나눈 색이 같은 꼭짓점만 합친다.
    const corner = add(corners, [cell, ...facing.toArray().map(value => Math.round(value * 1.5)), ...tone.toArray().map(value => Math.round(value * 8))].join(), () => ({ spot, normal: new THREE.Vector3(), color: tone.clone() }));
    corner.normal.add(facing);
    spotOf[i] = spot.id; cornerOf[i] = corner.id;
  }
  const list = [...corners.values()], order = [], seen = new Set(), many = index ? index.count : count;
  for (let i = 0; i < many; i += 3) {
    const three = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k), [a, b, c] = three.map(k => spotOf[k]);
    if (a === b || b === c || a === c) continue;
    const first = [a, b, c].indexOf(Math.min(a, b, c)), key = [0, 1, 2].map(k => [a, b, c][(first + k) % 3]).join();
    if (seen.has(key)) continue;
    seen.add(key); order.push(...three.map(k => cornerOf[k]));
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(({ spot }) => spot.sum.clone().divideScalar(spot.many).toArray()), 3));
  made.setAttribute('normal', new THREE.Float32BufferAttribute(list.flatMap(({ normal }) => normal.normalize().toArray()), 3));
  made.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap(({ color }) => color.toArray()), 3));
  made.setIndex(order);
  made.computeBoundingSphere();
  return made;
}
