// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 파편의 임포스터(battle/piece-stand.js)는 여러 묶음에서 작은 줄을 모아 그리면서 그 줄이 어느 묶음의 것인지 남기지 않는다. 장면 검사가 게임의 글을 읽을 때, 줄을 모으는 곳에서 원래 묶음과 줄 번호를 함께 적게 바꾼다.
// 줄은 자리를 바꾸고, 여분 묶음은 다른 도형이 빌려 쓴다. 그래서 적을 때의 도형과 행렬을 함께 두고, 지금도 그대로인 줄만 답한다.

const changes = {
  'battle/batch.js': [["mesh.name = 'Battle batch';", "mesh.name = 'Battle batch'; globalThis.__pieceBatch(mesh);"]],
  'battle/piece-stand.js': [
    ['stale = false; gathered = view.sight;', 'stale = false; gathered = view.sight; globalThis.__pieceGather(mesh);'],
    ['face(array, i, places.array, to, box, eye);', '{ face(array, i, places.array, to, box, eye); globalThis.__pieceRow(mesh, page, i / 16); }'],
  ],
};
/** 묶음을 만들거나 임포스터의 줄을 모으는 파일이면 바꾼 글을, 아니면 없음을 준다. 바꿀 곳이 꼭 하나가 아니면 멈춘다. `read` 는 주소의 글을 읽는다. */
export function notePieces(url, read) {
  const found = Object.keys(changes).find(path => url.endsWith('/game-map/src/' + path));
  return found && changes[found].reduce((text, [from, to]) => {
    if (text.split(from).length !== 2) throw new Error(`${found} 에서 줄의 주인을 적을 곳을 하나로 정하지 못했습니다: ${from}`);
    return text.replace(from, () => to);
  }, read(new URL(url)));
}

const batches = new WeakSet(), stands = new WeakMap();
const matrixOf = ({ instanceMatrix: { array } }, index) => array.slice(index * 16, index * 16 + 16), same = (a, b) => a.every((value, k) => value === b[k]);
globalThis.__pieceBatch = mesh => { batches.add(mesh); };
globalThis.__pieceGather = mesh => { stands.set(mesh, []); };
globalThis.__pieceRow = (mesh, page, index) => { stands.get(mesh).push({ page, index, geometry: page.geometry, matrix: matrixOf(page, index), stood: true }); };

/** 그린 묶음의 `line` 번째 줄이 어느 묶음(`page`)의 몇 번째 줄(`index`)인가. `stood` 는 임포스터로 옮긴 줄이다. 적은 뒤에 묶음이 넘어갔거나 줄이 바뀌었으면 모른다. 묶음은 뒤에 바뀌므로 그린 직후에 묻는다. */
export function rowOf(object, line) {
  if (batches.has(object)) return line < object.instanceMatrix.count ? { page: object, index: line, geometry: object.geometry, matrix: matrixOf(object, line) } : undefined;
  const row = stands.get(object)?.[line];
  return row && batches.has(row.page) && row.page.stand?.mesh === object && row.page.geometry === row.geometry && same(row.matrix, matrixOf(row.page, row.index)) ? row : undefined;
}

/** 모형의 줄 `piece` 와 임포스터의 줄 `card` 가 한 줄인가. 둘 가운데 하나라도 모르거나, 다른 줄이어도 도형과 행렬이 똑같으면 답하지 않는다. 그때는 자리와 크기로 본다. */
export function sameRow(piece, card) {
  if (!piece || !card || piece.stood || !card.stood) return;
  if (piece.page === card.page && piece.index === card.index) return true;
  return piece.geometry === card.geometry && same(piece.matrix, card.matrix) ? undefined : false;
}

/** 한 장의 명령에서 모형으로도 임포스터로도 보낸 줄을 센다. 셰이더를 돌려 보는 표본과 상관없이 보낸 줄을 모두 견준다. */
export function sentTwice(draws) {
  const moved = new Map();
  for (const { object, instances, cast } of draws) if (!cast && stands.has(object)) for (let i = 0; i < instances; i++) {
    const row = rowOf(object, i);
    if (row) moved.set(row.page, (moved.get(row.page) ?? new Set()).add(row.index));
  }
  return draws.filter(({ object, cast }) => !cast && batches.has(object) && moved.has(object)).map(draw => ({ draw, count: [...moved.get(draw.object)].filter(index => index < draw.instances).length })).filter(({ count }) => count);
}
