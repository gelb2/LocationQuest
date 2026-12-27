// 정본: [남대문로 한국전력공사 사옥](../../../../../../design/landmarks/MODERN-CANON.md#남대문로-한국전력공사-사옥)
// 남대문로의 짧은 면과 옆길의 긴 면이 비스듬하게 만난다. 6층부터 남대문로 쪽이 물러난다.
import { Mason } from '../mason.js';
import { belt, cover, drum, edges, metal, sheet, walls, wing } from './parts-modern.js';
import { addedWall, powerWall } from './kepco-bays-modern.js';

const block = [[25.21, -37.56], [24.96, -15.44], [28.64, -15.21], [28.77, -12.39], [29.23, 0], [4.69, -1.16], [4.3, -1.96], [0, -37.49]];
const added = [[25.13, -36.66], [24.911, -15.69], [28.606, -15.461], [29.07, -3.207], [4.058, -4.394], [.157, -36.403]];
const crown = [[3.14, -36.24], [24.71, -36.44], [24.52, -27.61], [6.91, -27.88], [6.91, -32.74], [3.22, -32.69]];
const centre = [[12.77, -23.32], [19.73, -23.36], [19.35, -16.93], [12.95, -17.35]];

function cornice(m, height, finish) {
  if (!m.fine) return;
  for (const { f, length, i } of edges(block)) {
    if (i < 4) continue;
    const n = Math.max(1, Math.round(length / .574));
    for (let j = 0; j < n; j++) {
      const u = (j + .5) * length / n;
      m.slab(f, u - .112, u + .112, height - .628, height - .25, -.02, .567, finish, 'flru');
    }
  }
}

function top(m, { lime, lip, ledge, sill }) {
  const y = 27.696;
  cover(m, added, y, '#548472');
  belt(m, added, y - .09, y + .18, .075, ledge, undefined, y);
  wing(m, crown, y - .05, 30.897, lime, '#568473', { cap: lip, lip: .28 });
  wing(m, centre, y - .05, 30.987, lime, '#6a8c78', { cap: lip, lip: .25 });
  m.box(10.8, 22.47, y - .02, 29.116, -27.94, -23.27, lime);
  m.box(12.26, 14.76, 30.865, 31.31, -31.97, -30.73, lime);
  for (const [a, b] of [[17.87, 19.44], [19.78, 21.27]]) {
    m.box(a, b, 30.89, 31.177, -29.35, -28.65, lime);
    sheet(m, [[a, 31.185, -29.35], [b, 31.185, -29.35], [b, 31.185, -28.65], [a, 31.185, -28.65]], '#8e9490', metal);
  }
  // 상부 사진의 배관이 돌아 들어가는 곳에 둥근 물탱크와 모서리가 경사진 뚜껑을 얹는다.
  const x = 25.04, z = -10.946;
  drum(m, x, z, 1.68, 1.68, y - .04, 29.33, ledge, { sides: 22, cap: false });
  drum(m, x, z, 1.68, 1.284, 29.33, 29.597, ledge, { sides: 22 });
  if (!m.fine) return;
  drum(m, x, z, .404, .404, 29.584, 29.806, sill, { sides: 14 });
  for (const h of [27.83, 28.45, 29.085]) drum(m, x, z, 1.701, 1.701, h, h + .031, lime, { sides: 22, cap: false });
  for (const { f, length, i } of edges(added)) {
    if (i !== 3 && i !== 4) continue;
    m.slab(f, 0, length, y + .918, y + 1, -.219, -.136, sill, 'fblrtu');
    const count = Math.round(length / 1.96);
    m.leaf(f, [[0, y, -.183], [length, y, -.183], [length, y + .93, -.183], [0, y + .93, -.183]],
      '#a8b7b3', { rough: .27, metal: .19 });
    for (let j = 0; j <= count; j++) {
      const u = j * length / count;
      m.slab(f, u - .024, u + .024, y - .01, y + .927, -.217, -.161, sill, 'fblr');
    }
  }
  // 가운데 설비실의 창과 실외기, 두 번 꺾이는 배관.
  const f = edges(centre).find(e => e.i === 2).f;
  m.slab(f, 2.16, 3.962, 29.72, 30.186, -.061, .062, sill, 'flrtu');
  for (const u of [2.749, 3.359]) m.slab(f, u - .029, u + .029, 29.72, 30.186, .056, .103, ledge, 'f');
  m.slab(f, 4.3, 5.11, 27.678, 29.12, -.094, .638, ledge, 'flrtu');
  for (let j = 0; j < 9; j++) m.slab(f, 4.375, 5.025, 27.84 + j * .121, 27.89 + j * .121, .601, .667, lime, 'f');
  const path = [[18.13, 28.3, -16.97], [18.13, 27.95, -15.319], [19.02, 27.95, -15.319], [19.02, 27.95, -10.81], [23.481, 27.95, -10.81]];
  for (let i = 1; i < path.length; i++) {
    m.parts.bar(m.place(path[i - 1]), m.place(path[i]), .107, '#d2d6cc', { ...metal, sides: 8 });
  }
  for (const [a, b] of [[7.642, 11.116], [19.143, 22.729]]) {
    m.box(a, b, 28.205, 29.787, -27.938, -27.52, sill);
    for (let u = a + .544; u < b; u += .651) m.box(u, u + .048, 28.22, 29.76, -27.54, -27.47, lime, 'flr');
  }
}

export function kepcoMyeongdong(lib, place = {}) {
  const m = new Mason(lib, place);
  const s = {
    brick: m.finish('long-brick', '#bcae9f', .27, .39),
    ledge: m.finish('stone-large', '#dfdbd5', .32, .39),
    sill: m.finish('stone', '#81786a', .48, .51),
    frame: m.finish('metal-cassette', '#3f3933', .44, .46),
    lime: m.finish('concrete', '#b4ada4', .41, .38),
    lip: m.finish('metal-cassette', '#769782', .32, .41),
  };
  const roof = 21.194, side = ({ i }) => i === 4 || i === 6;
  for (const e of edges(block)) if (side(e)) powerWall(m, e, e.i === 6, s);
  walls(m, block, -2.06, 5.007, s.ledge, { skip: side });
  walls(m, block, 5.007, roof - .079, s.brick, { skip: side });
  belt(m, block, 4.682, 5.007, .213, s.ledge);
  belt(m, block, 18.679, 18.883, .281, s.ledge);
  belt(m, block, roof - .819, roof - .594, .354, s.ledge);
  belt(m, block, roof - .274, roof, .657, s.ledge, undefined, roof - .079);
  cornice(m, roof, s.ledge);
  cover(m, block, roof - .079, '#697e6a');
  for (const e of edges(added)) if (e.i === 3 || e.i === 4) addedWall(m, e, e.i === 4, s);
  walls(m, added, roof - .106, 27.696, s.brick, { skip: ({ i }) => i === 3 || i === 4 });
  top(m, s);
  return m.build('Korea Electric Power Corporation on Namdaemun-ro');
}
