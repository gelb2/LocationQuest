// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { daeheung, hongdae, hongdaeFirst } from '../../../src/shared/argos-course/order.mjs';

export const sillim = 'sillim_dong';
export const euljiro = 'euljiro_3ga';

/** 도로 거리로 정한 긴 길의 차례. 홍대입구와 대흥동은 한 덩이로 옮긴다. */
export function orderByRoad(ids, distance) {
  const order = [euljiro], rest = ids.filter(id => id !== euljiro && id !== sillim && id !== daeheung);
  const step = (a, b) => a === hongdae ? distance(hongdae, daeheung) + distance(daeheung, b) : distance(a, b);
  const length = stops => stops.reduce((sum, id, i) => i ? sum + step(stops[i - 1], id) : sum, 0);
  while (rest.length) {
    const from = order.at(-1);
    let nearest = 0;
    for (let i = 1; i < rest.length; i++) if (step(from, rest[i]) < step(from, rest[nearest])) nearest = i;
    order.push(rest.splice(nearest, 1)[0]);
  }
  order.push(sillim);
  let improved;
  do {
    improved = false;
    for (let i = 1; i < order.length - 2; i++) for (let j = i + 1; j < order.length - 1; j++) {
      // 홍대입구에 들어가는 길과 나오는 길이 달라 뒤집은 차례의 길이를 통째로 다시 잰다.
      const turned = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
      if (length(turned) >= length(order) - .01) continue;
      order.splice(0, order.length, ...turned);
      improved = true;
    }
  } while (improved);
  return hongdaeFirst(order);
}
