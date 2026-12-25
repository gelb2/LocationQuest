// 정본: [지도·게임 코드의 층](../../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
// 숲 격자의 글자와 씨앗으로 나무 종류를 고른다.

/** The six kinds of tree the map draws: their order is the order of the models. */
export const species = ['pine', 'oak', 'acacia', 'cherry', 'ginkgo', 'maple'];
// The share of needleleaved trees under each letter of a tile's forest grid (forest_types.py).
// OpenStreetMap leaf_type: n, b, m. The biotope types H1..H12 (A..L) and E1..E9 (1..9) take the shares OpenStreetMap's tagged woods
// have inside them across Seoul (2026-12-13, OA-21145 2025 and the 2026-12-11 extract, mixed counting half). Without a grid a quarter.
const needles = { n: .85, b: .1, m: .45, A: .38, B: .36, C: .4, D: .31, E: .14, F: .52, G: .45, H: .32, I: .35, J: .5, K: .43, L: .35,
  1: .22, 2: .36, 3: .5, 4: .3, 5: 0, 6: .15, 7: .17, 8: .3, 9: .3 };
// Broadleaved trees of a wood, and the trees of gardens around flats: display estimates (oak and acacia lead Seoul's hills).
const broadleaved = [[1, .52], [2, .24], [3, .1], [5, .14]];
const garden = [[0, .2], [1, .25], [3, .25], [5, .2], [4, .1]];
const pick = (weights, part) => {
  for (const [kind, share] of weights) if ((part -= share) < 0) return kind;
  return weights.at(-1)[0];
};

/** The kind of a tree with `seed` over the forest grid's `letter`. `wood` for trees of a wood, else a garden's. */
export function treeSpecies(letter, seed, wood) {
  const part = (seed >>> 20) % 1000 / 1000, other = (seed >>> 10) % 1000 / 1000;
  if (!wood) return pick(garden, part);
  return part < (needles[letter] ?? .25) ? 0 : pick(broadleaved, other);
}
