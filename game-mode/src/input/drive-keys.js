// 정본: [주행 입력](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 주행 방향마다 무엇이 누르고 있는지 센다. 키보드의 W 와 ↑, 화면의 스틱은 따로 세어, 하나를 놓아도 나머지가 누른 방향은 남는다.
const books = new WeakMap();

/** `keys` 는 ui/panel.js 의 { w, s, a, d } 다. 같은 `keys` 에는 같은 것을 돌려준다. */
export function driveKeys(keys) {
  if (books.has(keys)) return books.get(keys);
  const held = { w: [], s: [], a: [], d: [] };
  // 전투를 나갈 때 battle/index.js 가 keys 를 모두 끈다. 그때 누르고 있던 것은 놓은 것으로 친다.
  const holding = way => { if (!keys[way]) held[way].length = 0; return held[way]; };
  const book = {
    /** `input` 이 `way` 방향을 누르거나(`on`) 놓았다. */
    set(way, input, on) {
      const inputs = holding(way), at = inputs.indexOf(input);
      if (on && at < 0) inputs.push(input);
      else if (!on && at >= 0) inputs.splice(at, 1);
      keys[way] = inputs.length > 0;
    },
    has: (way, input) => holding(way).includes(input),
  };
  books.set(keys, book);
  return book;
}
