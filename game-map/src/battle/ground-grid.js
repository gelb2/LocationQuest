// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 건물이나 다리 상판이 걸친 24m 칸만 남긴다. 같은 칸에 있는 다른 조각의 물체는 계속 찾을 수 있다.
const side = 24;
const keyOf = (col, row) => col * 65536 + row;

export function groundGrid() {
  const cells = new Map(), none = [];
  const occupied = Symbol('occupiedCells');
  function place(b) {
    if (b[occupied]) unplace(b);
    const [w, n, e, s] = b.box.map(value => Math.floor(value / side));
    const refs = b[occupied] = [];
    for (let col = w; col <= e; col++) for (let row = n; row <= s; row++) {
      const key = keyOf(col, row);
      let cell = cells.get(key);
      if (!cell) cells.set(key, cell = { key, items: [] });
      cell.items.push(b);
      refs.push(cell);
    }
  }
  function unplace(b) {
    if (!b[occupied]) return;
    for (const { key, items } of b[occupied]) {
      const at = items.indexOf(b);
      if (at < 0) continue;
      // 충돌 판정 순서를 유지하고, 건물마다 삭제 결과 배열을 만들지 않는다.
      for (let i = at + 1; i < items.length; i++) items[i - 1] = items[i];
      items.pop();
      if (!items.length) cells.delete(key);
    }
    b[occupied] = undefined;
  }
  const cellOf = (x, z) => cells.get(keyOf(Math.floor(x / side), Math.floor(z / side)))?.items ?? none;
  const seen = Symbol('seenBySearch');
  let search = 0;
  /** `into` 를 주면 그 배열을 비워 담는다. 같은 배열을 다시 주는 호출은 받은 목록을 다 읽은 뒤에 한다. */
  function near(x, z, reach = 2, into = []) {
    if (reach <= 3) return cellOf(x, z);
    into.length = 0;
    search++;
    const c0 = Math.floor((x - reach) / side), c1 = Math.floor((x + reach) / side), r0 = Math.floor((z - reach) / side), r1 = Math.floor((z + reach) / side);
    for (let col = c0; col <= c1; col++) for (let row = r0; row <= r1; row++) {
      const items = cells.get(keyOf(col, row))?.items ?? none;
      for (let i = 0; i < items.length; i++) {
        const b = items[i];
        if (b[seen] === search) continue;
        const [w, n, e, s] = b.box;
        if (Math.max(0, w - x, x - e) <= reach && Math.max(0, n - z, z - s) <= reach) { b[seen] = search; into.push(b); }
      }
    }
    return into;
  }
  return { place, unplace, cellOf, near, get size() { return cells.size; } };
}
