// 정본: [윤동주문학관](../../../../../../design/landmarks/MODERN-CANON.md#윤동주문학관)
import { front } from '../mason.js';
import { letters } from '../letters.js';
import { metal } from './parts-modern.js';

// 입구 판의 작은 구멍. 어깨와 옷깃, 눈썹과 머리선을 따라 구멍의 크기를 달리한다.
function profile(x, y) {
  const e = (u, v, a, b) => ((x - u) / a) ** 2 + ((y - v) / b) ** 2;
  if (y < .98) {
    const u = x - .233 * (.91 - y);
    if (e(.225, .048, .637, .98) > 1 || u < -.434 || Math.abs(u - .268) < .11 * y) return 0;
    return u < .004 ? .61 : .29;
  }
  const u = x + .185 * (y - 1.45);
  if (e(-.04, 1.78, .552, .684) < 1 && (y > 2.012 + .226 * x || u < -.309)) return .96;
  if (e(.021, 1.669, .48, .64) > 1) return 0;
  if (e(.106, 1.826, .133, .043) < 1 || e(-.18, 1.791, .088, .027) < 1) return .86;
  if (e(.144, 1.426, .099, .028) < 1 || e(.088, 1.563, .035, .071) < 1) return .62;
  if (u < -.134 || y < 1.238 - .397 * x) return .58;
  return u < 0 ? .246 : 0;
}

function cutouts(m) {
  const dot = (x, y, a, b) => m.leaf(front, [[x - a, y, .203], [x, y - b, .203], [x + a, y, .203], [x, y + b, .203]], '#5d5955', metal);
  for (let row = 0; row < 78; row++) {
    const v = .03 + .03 * row;
    for (let col = 0; col < 39; col++) {
      const u = -.672 + col * .033 + row % 2 * .016;
      const r = profile(u, v) * .019;
      if (r) dot(11.159 + u, .131 + v, r, r * .91);
    }
  }
  // 글자는 머리 위의 간판보다 작다. 실제 열마다 다른 글줄의 길이를 점과 짧은 획으로 표시한다.
  for (const [i, count] of [5, 8, 9, 11, 9, 8, 13].entries()) {
    for (let j = 0; j < count; j++) {
      const x = 9.975 - .177 * i, y = 1.817 - j * .091 - (i ? 0 : .137);
      dot(x, y, .025, .014);
      dot(x + .019, y + .024, .013, j % 2 ? .018 : .012);
      dot(x - .018, y + .018, .011, j % 3 ? .021 : .008);
    }
  }
}

function doors(m, s) {
  const a = 3.425, b = 8.236;
  m.leaf(front, [[a, .111, .118], [b, .111, .118], [b, 2.535, .118], [a, 2.535, .118]], '#758788', { rough: .13, metal: .27, glow: -.056 });
  m.box(a - .067, b + .02, 2.471, 2.587, .086, .233, s.iron, 'flru');
  m.box(a - .04, b + .03, .125, .183, .079, .295, s.edge, 'flrt');
  if (!m.fine) return;
  for (const u of [a, 4.879, 6.402, b]) {
    m.box(u - .038, u + .038, .167, 2.497, .063, .244, s.iron, 'flr');
    m.box(u + .011, u + .038, .17, 2.495, .229, .248, s.edge, 'f');
  }
  m.bar(front, 5.824, 1.244, .168, [4.83, .049, .014], '#d4d7d3', { rough: .61 });
  for (const u of [4.972, 6.311]) m.box(u - .017, u + .017, 1.102, 1.463, .111, .27, s.iron);
  for (const u of [3.862, 5.363, 7.074]) m.bar(front, u, 1.316, .166, [.24, .031, .012], '#dddcd5', metal);
}

export function entrance(m, s) {
  m.box(3.145, 16.2, 2.606, 5.483, -.107, .436, s.white, 'fu');
  m.box(11.774, 16.2, .111, 2.614, -.078, .436, s.white, 'fl');
  m.box(2.932, 3.425, .111, 2.642, -.115, .119, s.white, 'flr');
  m.box(3.424, 11.793, 2.509, 2.628, -.121, .169, s.iron, 'fu');
  m.box(2.918, 11.869, 2.616, 2.646, .061, .642, s.edge, 'flrtu');
  doors(m, s);
  m.box(8.218, 11.778, .127, 2.556, .05, .185, s.white, 'flr');
  if (!m.fine) return;
  cutouts(m);
  m.box(8.195, 11.792, .127, .153, .106, .246, s.edge, 'flt');
  m.box(3.061, 3.237, 2.089, 2.338, .11, .131, m.finish('panel', '#b94135', .24, .17));
  letters(m, front, '윤동주문학관', 10.38, 2.721, .474, .217, '#565550', { thick: .109, gap: .098, finish: metal });
}
