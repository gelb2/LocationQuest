// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 달리는 차 한 대는 모형, 바닥 그늘, 먼 상자 여러 장으로 나뉘어 다른 묶음에 담긴다. 가운데가 저마다 달라 자리로는 한 대인지 확실히 알 수 없다.
// 장면 검사가 게임의 글(world-real/traffic.js)을 읽을 때, 줄을 적는 곳마다 어느 차의 것인지 함께 적게 바꾼다. 차의 표시는 게임이 차마다 하나씩 둔 물체(`cars[index]`)라 다른 조각의 같은 번호와 섞이지 않는다.

const changes = [
  ['const slot = body.next++;', 'const slot = body.next++; globalThis.__carRow(body.mesh, slot, cars[index]);'],
  ['mesh.setMatrixAt(mesh.count++, ', 'mesh === shade && globalThis.__carRow(mesh, mesh.count, cars[index]), mesh.setMatrixAt(mesh.count++, '],
  // 상자의 줄은 box-notes.mjs 가 묶음의 차례대로 이어 준다.
  ['tint.toArray(hue), 0, dither)', 'tint.toArray(hue), 0, dither, { car: cars[index] })'],
];
/** 달리는 차를 적는 파일이면 바꾼 글을, 아니면 없음을 준다. 바꿀 곳이 꼭 하나가 아니면 멈춘다. `read` 는 주소의 글을 읽는다. */
export function noteCars(url, read) {
  if (!url.endsWith('/game-map/src/world-real/traffic.js')) return;
  return changes.reduce((text, [from, to]) => {
    if (text.split(from).length !== 2) throw new Error(`traffic.js 에서 차를 적을 곳을 하나로 정하지 못했습니다: ${from}`);
    return text.replace(from, () => to);
  }, read(new URL(url)));
}

const rows = new WeakMap();
globalThis.__carRow = (mesh, line, car) => { if (!rows.has(mesh)) rows.set(mesh, []); rows.get(mesh)[line] = car; };
/** 모형이나 바닥 그늘 묶음의 `line` 번째 줄에 담긴 차. 묶음은 장마다 다시 적히므로 그린 직후에 묻는다. */
export const carOf = (mesh, line) => rows.get(mesh)?.[line];

/** 점묘 없이 땅에 덧붙인 판(바닥 그늘)인가. */
export const isShade = ({ fade, stand, material }) => fade === undefined && !stand && Boolean(material?.polygonOffset);

/** 같은 차의 모형과 상자를 자리와 상관없이 견준다. 모형과 상자가 모두 점묘를 하고 몫이 같으며 부호가 반대일 때만 둘을 가르고, 떠나는 쪽에 `leaving 자리` 라는 이름을 붙인다. 바닥 그늘은 모형과 같은 쪽이다.
 * 하나라도 어긋나거나 모형 없이 그늘만 있으면 두 번 그린 것(`twice`)이다. 견준 낱개에는 `settled` 를 적는다. 한쪽의 차를 모르면 그대로 두어 자리로 보게 한다.
 * 다른 차의 상자와 한자리에 겹친 모형, 차를 모르거나 제 모형 없이 상자 밑에 깔린 그늘도 두 번 그린 것이다. `dithered(낱개)` 는 점묘로 바뀌는 중인지, `placed(낱개)` 는 놓인 자리를 답한다. */
export function partCars(pieces, dithered, placed) {
  const known = pieces.filter(({ car }) => car), cardsAt = Map.groupBy(known.filter(({ stand }) => stand), placed), whole = new Set(known.filter(piece => !piece.stand && !isShade(piece)).map(({ car }) => car));
  const overlaps = piece => Boolean(cardsAt.get(placed(piece))?.some(({ car, at, size }) => car !== piece.car && Math.abs(at.y - piece.at.y) < Math.min(size, piece.size) / 2));
  // 이름을 붙이기 전의 자리로 먼저 본다.
  for (const piece of pieces) if (!piece.stand && (isShade(piece) ? !whole.has(piece.car) : piece.car)) piece.twice = overlaps(piece);
  for (const all of Map.groupBy(known, ({ car }) => car).values()) {
    const cards = all.filter(({ stand }) => stand), own = all.filter(({ stand }) => !stand), bodies = own.filter(piece => !isShade(piece));
    if (!cards.length || !own.length) continue;
    const [{ fade: share }] = cards, near = (a, b) => Math.abs(a - b) < 1e-4;
    const apart = bodies.length > 0 && [...cards, ...bodies].every(piece => dithered(piece)) && cards.every(({ fade }) => near(fade, share)) && bodies.every(({ fade }) => near(fade, -share));
    for (const piece of all) { piece.settled = true; piece.twice ||= !apart && !piece.stand; }
    if (apart) for (const piece of share < 0 ? cards : own) piece.key = 'leaving ' + placed(piece);
  }
}
