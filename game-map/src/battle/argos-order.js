// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
export const sillim = 'sillim_dong';
export const euljiro = 'euljiro_3ga';

export function orderByRoad(ids, distance) {
  const order = [euljiro], rest = ids.filter(id => id !== euljiro && id !== sillim);
  while (rest.length) {
    const from = order.at(-1);
    let nearest = 0;
    for (let i = 1; i < rest.length; i++) if (distance(from, rest[i]) < distance(from, rest[nearest])) nearest = i;
    order.push(rest.splice(nearest, 1)[0]);
  }
  order.push(sillim);
  let improved;
  do {
    improved = false;
    for (let i = 1; i < order.length - 2; i++) for (let j = i + 1; j < order.length - 1; j++) {
      const a = order[i - 1], b = order[i], c = order[j], d = order[j + 1];
      if (distance(a, c) + distance(b, d) >= distance(a, b) + distance(c, d) - .01) continue;
      order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
      improved = true;
    }
  } while (improved);
  return order;
}
