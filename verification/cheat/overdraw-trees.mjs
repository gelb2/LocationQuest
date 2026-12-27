// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 전투에서 가로수의 그림판과 모형의 잎이 칠하는 넓이를 센다. 건물과 땅이 먼저 그려져 있다고 보고, 나무끼리 가리는 것은 빼지 않는다. 숲 나무는 평면도가 있어야 심으므로 넣지 않는다.
// 실행: node verification/cheat/overdraw-trees.mjs [위도 경도]
import { cameraAt, draw, high, load, raster, tiles, turns, views, wide } from './overdraw-scene.mjs';

const { treeRows } = await load('world-real/vegetation.js'), { treeModels } = await load('world-real/tree-model.js'), { tileGrounds } = await load('world-real/tile-grounds.js'), { drawRules } = await load('shared/draw-rules.js');
/** 휴대폰이 나무 모형을 그리는 카메라에서의 거리와 그림판의 크기(world-real/vegetation.js). 모형 자리의 그림판은 게임이 꼭짓점에서 접으므로 접지 않았을 때의 넓이다. */
const near = drawRules({ battle: true, touch: true }).tree.lod.m[0], frame = { wide: 1.14, tall: 1.06 };
const models = treeModels(), pixels = wide * high, trees = tiles.flatMap(({ data, x, z }) => treeRows(data.vegetation.trees, [], tileGrounds(data).terrainAt).map(row => ({ ...row, x: row.x + x, z: row.z + z }))).filter(({ x, z }) => Math.hypot(x, z) < 800);
const share = (n, of = pixels) => (n / of).toFixed(2), names = ['그림판', '모형 자리의 그림판', '모형의 잎 카드', '절반 거리 밖 모형의 잎 카드', '줄기와 가지'];
console.log(`가로수 ${trees.length}그루, 모형은 카메라에서 ${near}m 안\n| 시점 | 모형 | ${names.join(' | ')} |`);
for (const [name, distance, tilt] of views) {
  const sums = names.map(() => 0);
  let modelled = 0;
  for (const turn of turns) {
    const camera = cameraAt(distance, tilt, turn), depth = new Float32Array(pixels).fill(1), view = camera.matrixWorldInverse.elements, [px, , , , , py] = camera.projectionMatrix.elements, { elements: p } = camera.projectionMatrix;
    const hide = (pixel, z) => { if (z < depth[pixel]) depth[pixel] = z; };
    for (const tile of tiles) { draw(tile.ground, tile, camera, undefined, hide); for (const house of tile.houses) draw(house, tile, camera, undefined, hide); }
    const seen = (x, y, z) => [0, 1, 2].map(k => view[k] * x + view[k + 4] * y + view[k + 8] * z + view[k + 12]);
    const spot = ([x, y, z]) => z > -camera.near ? undefined : [(x * px / -z + 1) / 2 * wide, (y * py / -z + 1) / 2 * high, (p[10] * z + p[14]) / -z];
    const both = (at, a, b, c, d) => { const put = (pixel, z) => { if (z <= depth[pixel]) for (const k of at) sums[k]++; }; if (![a, b, c, d].every(Boolean)) return; raster(a, b, c, put); raster(a, c, d, put); raster(c, b, a, put); raster(d, c, a, put); };
    for (const { x, y, z, spread, height, turn: own, variant } of trees) {
      const eye = [camera.position.x - x, camera.position.y - y - height / 2, camera.position.z - z], far = Math.hypot(...eye), rise = Math.min(.97, Math.max(0, eye[1] / Math.hypot(...eye))), level = Math.sqrt(1 - rise * rise);
      const middle = seen(x, y + height / 2, z), w = spread * frame.wide, h = (frame.tall * height * level + 2 * frame.wide * spread * rise) / 2;
      both(far < near ? [1] : [0], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => spot([middle[0] + a * w, middle[1] + b * h, middle[2]])));
      if (far >= near) continue;
      modelled++;
      const c = Math.cos(own), s = Math.sin(own), { wood, leaves } = models[variant];
      const placed = ({ attributes: { position } }) => Array.from({ length: position.count }, (_, i) => { const a = position.getX(i) * spread, b = position.getZ(i) * spread; return spot(seen(x + a * c + b * s, y + position.getY(i) * height, z + b * c - a * s)); });
      const cards = placed(leaves), limbs = placed(wood), { index } = wood;
      for (let i = 0; i < cards.length; i += 4) both(far < near / 2 ? [2] : [2, 3], cards[i], cards[i + 1], cards[i + 2], cards[i + 3]);
      for (let i = 0; i < index.count; i += 3) { const [a, b, d] = [0, 1, 2].map(k => limbs[index.getX(i + k)]); if (a && b && d) raster(a, b, d, (pixel, deep) => { if (deep <= depth[pixel]) sums[4]++; }); }
    }
  }
  console.log(`| ${name} | ${(modelled / turns.length).toFixed(1)}그루 | ${sums.map(n => share(n / turns.length)).join(' | ')} |`);
}
