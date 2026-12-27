// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 자경전의 무늬전돌. 선을 맞물려 담에 놓고 잎과 열매는 가운데를 높여 얕은 돋을새김으로 만든다.
import { face } from '../mason.js';
import { flat, pane, range } from './timber-palace.js';

function relief(m, f, ox, oy, depth, tone, light, raised = .009) {
  const place = (x, y, h = 0) => m.on(f, x + ox, y + oy, depth + h);
  const line = (points, width = .018) => {
    for (let j = 1; j < points.length; j++) {
      const [a, b] = points[j - 1], [x, y] = points[j];
      const r = width * .5 / Math.hypot(x - a, y - b), u = (y - b) * r, v = (a - x) * r;
      flat(m, [place(a + u, b + v), place(a - u, b - v), place(x - u, y - v), place(x + u, y + v)], tone);
    }
  };
  const petal = (x, y, w, h, lean = 0, n = 6) => {
    const ring = range(n, j => {
      const a = j * 2 * Math.PI / n, u = w * Math.cos(a), v = h * Math.sin(a);
      return place(x + u * Math.cos(lean) - v * Math.sin(lean), y + v * Math.cos(lean) + u * Math.sin(lean), .002);
    });
    for (let j = 0; j < n; j++) flat(m, [ring[j], ring[(j + 1) % n], place(x, y, raised)], tone, { upper: light });
  };
  return { line, petal };
}

// 동물의 등과 목을 따로 놓아 발이 닿는 방향을 구별한다.
function animal(r, x, y, s, kind) {
  const leg = (x1, h1, x2, h2, width) => r.line([[x + x1 * s, y + h1], [x + x2 * s, y + h2]], width);
  const crane = kind === 'crane', low = kind === 'turtle', deer = kind === 'deer';
  const head = low ? .035 : deer ? .093 : crane ? .197 : .026;
  for (const t of [-1, 1]) {
    const offset = crane ? .022 : .058;
    leg(t * offset, 0, t * (offset + .014), low ? -.044 : crane ? -.148 : -.083, .014);
  }
  r.petal(x, y, .096, low ? .035 : .05, 0, 8);
  leg(.055, .002, .113, head, crane ? .015 : .037);
  r.petal(x + s * .12, y + head, .035, .023);
  if (crane) {
    leg(.14, head, .21, head - .013, .012);
    r.petal(x - s * .031, y + .009, .097, .035, s * -.27);
  } else if (deer) {
    for (const t of [.083, .098]) {
      leg(t + .013, head + .01, t, head + .087, .011);
      leg(t, head + .058, t - .025, head + .07, .009);
    }
  } else if (!low) {
    r.petal(x - s * .105, y + .026, .024, .052, s * .21);
    r.petal(x + s * .106, y + .016, .043, .055, s * -.15);
  }
}

function pine(r) {
  r.line([[-1.16, .032], [-1.14, .39], [-1.214, .559], [-1.123, .76]], .049);
  for (const [x, y, sx, sy] of [[-1.36, .272, -1.15, .21], [-.989, .43, -1.147, .274], [-1.045, .621, -1.186, .54],
    [-1.351, .636, -1.208, .515], [-1.393, .731, -1.345, .62], [-1.087, .746, -1.181, .651]]) {
    r.line([[sx, sy], [x, y]], .024);
    for (const s of [-1, 0, 1]) r.petal(x + s * .054, y + .052 - .024 * Math.abs(s), .061, .042, s * -.29);
  }
  for (const x of [-1.36, -1.246, -1.123, -1.058]) r.line([[-1.16, .063], [x, .024]], .026);
}

// 굴뚝 벽의 무늬 구획은 3.03 × 0.88m다. 학과 대나무가 오른쪽, 해와 사슴·거북이 가운데에 있다.
export function longevity(m) {
  const f = face(0, 0, 0, 1), y = .717;
  pane(m, f, -1.563, 1.563, y - .041, y + .921, .333, '#975c3b');
  pane(m, f, -1.515, 1.515, y, y + .88, .339, '#dcb78d');
  const r = relief(m, f, 0, y, .352, '#795340', '#d6aa76', .016);
  pine(r);
  for (let i = 0; i < 5; i++) {
    const x = -.788 + i * .277, h = [.11, .161, .137, .196, .111][i];
    r.line([[x, .024], [x + .024, h]]);
    for (const t of [-1, 1]) r.petal(x + .027 + t * .034, h - .012, .052, .019, -.31 * t);
  }
  r.petal(-.06, .77, .081, .081, 0, 11);
  for (let i = 0; i < 3; i++) {
    const x = -.87 + .23 * i, h = [.655, .731, .69][i];
    r.line([[x, .528], [x + .079, h], [x + .177, .56]], .029);
    r.petal(x + .065, .806, .105, .029);
  }
  for (const s of [-1, 1]) {
    r.petal(.21 + s * .061, .771 + s * .018, .079, .022);
    r.line([[-.198, .523], [-.198 + s * .055, .603], [-.198 + s * .103, .621]], .027);
  }
  for (const x of [.344, .431, .518]) {
    r.line([[x, .031], [x + .021, .702]], .021);
    for (const t of [-1, 1]) for (let i = 0; i < 3; i++) r.petal(x + t * .046, .241 + .209 * i, .063, .017, t * .59, 4);
  }
  for (const x of [.619, .99, 1.22, 1.356]) {
    const h = x < 1 ? .742 : .505;
    r.line([[x - .037, .013], [x + .032, .27], [x, h]], .02);
    r.petal(x, h, .074, .039);
    for (const s of [-1, 1]) r.petal(x + s * .056, h + .017, .056, .028, s * .717);
  }
  for (let i = 0; i < 9; i++) r.petal(.716 + i * .084, .066 + .036 * (i % 3), .037, .079, (i % 3 - 1) * .41);
  for (let i = 0; i < 13; i++) {
    const x = -.94 + i * .099;
    r.petal(x, .066 + i % 3 * .038, .059, .026, (i % 5 - 2) * .461);
    if (i % 2) r.petal(x, .461 + i % 4 * .039, .039, .02);
  }
  for (let j = 0; j < 3; j++) {
    const v = .087 * j;
    r.line([[1.226 + v, .026], [1.287 + v, .139], [1.316 + v, .174]], .019);
    r.line([[-1.497, .17 - .054 * j], [-1.438, .09 - .024 * j], [-1.397, .04 - .009 * j]], .019);
  }
  animal(r, -.633, .361, -1, 'deer');
  animal(r, -.232, .293, 1, 'turtle');
  animal(r, .098, .426, -1, 'crane');
  animal(r, .795, .381, 1, 'crane');
  for (const t of [-1, 0, 1]) {
    const u = t * 1.086, w = t ? .176 : .234, high = t ? .124 : .162;
    pane(m, f, u - w, u + w, 1.903 - high, 1.903 + high, .341, '#ac8870');
    const top = relief(m, f, u, 1.895, .352, '#785b49', '#d7ad79');
    if (t) {
      top.line([[t * .14, .082], [0, -.052], [-t * .084, .031], [-t * .143, -.031]], .022);
      top.petal(.03 * t, .009, .091, .031, .67 * t);
      top.petal(-.027 * t, .021, .087, .029, -.89 * t);
      const x = t * .838;
      pane(m, f, x - .295, x + .295, .147, .614, .341, '#8f6347');
      pane(m, f, x - .251, x + .251, .18, .569, .348, '#ac8870');
      const low = relief(m, f, x, .361, .367, '#74503a', '#dfc295');
      animal(low, 0, .01, -t, 'beast');
      for (const side of [-1, 1]) low.line([[0, -.031], [side * .145, -.081], [side * .205, -.137]], .039);
    } else {
      for (const s of [-1, 1]) {
        top.line([[s * .192, -.086], [s * .077, -.04], [s * .031, .006], [s * .137, .115]], .037);
        top.petal(s * .042, .041, .047, .061, s * .214);
      }
      top.petal(0, -.031, .068, .038);
    }
  }
}

// 서쪽에서 보면 그림은 왼쪽 매화부터 오른쪽 대나무까지 이어진다.
function stems(m, f, x, y, kind) {
  pane(m, f, x - .432, x + .432, y - .513, y + .513, .23, '#dec39d');
  const r = relief(m, f, x, y, .244, '#674337', '#ae7658', .016);
  if (kind === 6) {
    for (const s of [-1, 1]) {
      r.line([[s * .073, -.479], [s * .068, -.21], [s * .092, .14], [s * .114, .423]], .034);
      for (let j = 0; j < 4; j++) {
        const v = -.298 + j * .192 + s * .027;
        r.line([[s * .079, v], [s * .208, v + .094]]);
        for (const t of [-1, 0, 1]) r.petal(s * .28, v + .091 + t * .056, .1, .022, t * s * .6, 4);
      }
    }
    return;
  }
  if (!kind) {
    r.petal(.107, .358, .103, .103, 0, 10);
    r.line([[.048, -.472], [.286, -.355], [.294, -.243], [.12, -.192], [-.027, .02], [-.131, .21], [-.28, .451]], .077);
    r.line([[-.063, .122], [-.013, .243], [-.052, .402]], .034);
    r.line([[-.11, .05], [-.31, .163], [-.356, .32]], .034);
    r.petal(-.15, -.212, .083, .045, .19);
    r.petal(-.087, -.159, .036, .037);
  } else {
    r.line([[0, -.486], [.013, -.031], [.09, .123], [.028, .38]], .026);
    r.petal(.003, -.443, .23, .054);
  }
  const angles = [-.855, -.331, .192, .715, 1.239, 1.762];
  for (let j = 0; j < 5; j++) {
    const s = (j % 2) * 2 - 1;
    const u = s * (.16 + (kind + j * 3) % 5 * .026);
    const v = -.223 + j * .146 + Math.sin(j * 3 + kind) * .054;
    const stem = kind ? s * .038 : .12 - v * .475;
    r.line([[stem, v - .142], [.64 * u, v - .088], [u, v]], kind ? .024 : .017);
    for (const t of [-1, 1]) r.petal(.61 * u + t * .055, v - .049, .069, .028, t * .891, 4);
    if (kind === 1 || kind === 3) {
      r.petal(u, v, .062 + .004 * j, .086, .152 * s, 8);
      r.petal(u - .013, v + .082, .027, .024, .35, 4);
    } else {
      const w = [.036, 0, .056, 0, .05, .045][kind];
      for (const a of angles) r.petal(u + Math.cos(a * 2) * w, v + Math.sin(a * 2) * w, w * .746, w * .496, a * 2, 4);
    }
  }
}

function keyBand(m, f, a, b, y) {
  const n = Math.round((b - a) / .535), w = (b - a) / n;
  const r = relief(m, f, a, y, .229, '#dca983');
  for (let i = 0; i < n; i++) {
    const x = i * w;
    r.line([[x, .122], [x + w * .68, .122], [x + w * .68, -.02], [x + w * .43, -.02],
      [x + w * .43, .052]], .03);
    r.line([[x, .122], [x, -.122], [x + w * .84, -.122], [x + w * .84, .057], [x + w, .057]], .03);
  }
}

export function flowerWall(m) {
  const f = face(0, 0, 0, 1);
  for (const y of [1.274, 2.634]) keyBand(m, f, -23.63, 7.31, y);
  const start = -22.986, step = 1.217, y = 1.956, w = .504;
  const flowers = [0, 3, 6, 9, 12, 17, 20];
  for (let i = 0; i < 25; i++) {
    const x = start + step * i;
    const k = flowers.indexOf(i);
    if (k >= 0) {
      stems(m, f, x, y, k);
      continue;
    }
    if (i === 14 || i === 15 || i === 22 || i === 23) continue;
    const r = relief(m, f, x, y, .229, '#dcb089');
    r.line([[-w, -w], [-w, w], [w, w], [w, -w], [-w, -w]], .034);
    for (const s of [1, -1]) {
      if (i === 18 || i === 2) {
        r.line([[.041 * s, -.372], [.041 * s, .372]], .03);
        r.line([[.273 * s, .376], [-.28 * s, .376]], .029);
        r.line([[.273 * s, -.376], [-.28 * s, -.376]], .029);
        for (const t of [-1, 1]) {
          r.line([[s * .495, t * .033], [s * .073, t * .033], [s * .073, t * .191]], .028);
          r.line([[s * .412, t * .451], [s * .412, t * .13], [s * .155, t * .13], [s * .155, t * .29]], .029);
          r.line([[s * .315, t * .113], [s * .315, t * .332]], .029);
          r.line([[s * .311, t * .248], [s * .214, t * .248]], .029);
        }
      } else if (i === 19 || i === 7) {
        r.line([[.05 * s, -.433], [.05 * s, -.03], [.404 * s, -.03]], .03);
        r.line([[s * .27, .443], [s * .27, .289], [-s * .27, .289]], .029);
        r.line([[s * .411, .163], [-s * .411, .163]], .029);
        for (let j = 0; j < 4; j++) {
          const v = -.115 - j * .084, a = s * (j % 2 ? .403 : .072);
          r.line([[a, v], [a + .221 * s * (j % 2 ? -1 : 1), v]], .034);
        }
      } else if (i === 11 || i === 24) {
        for (const u of [-.231, .231]) r.line(range(7, j => [u + .207 * Math.sin(j * Math.PI / 3), .23 * s + .207 * Math.cos(j * Math.PI / 3)]), .034);
      } else if (i % 3 === 1 && i < 14) {
        for (const t of [1, -1]) r.line([[.037 * s, .072 * t], [.382 * s, .072 * t], [.382 * s, .38 * t], [.038 * s, .38 * t],
          [.038 * s, .253 * t], [.245 * s, .253 * t]], .038);
      } else {
        for (const t of [1, -1]) r.line([[-.022 * t, .44 * s], [.407 * t, 0], [.052 * t, -.365 * s]], .033);
        r.line([[-.422, .196 * s], [-.197, .426 * s]], .033);
        r.line([[.422, .196 * s], [.197, .426 * s]], .033);
      }
    }
  }
}

export function chimneyWall(m, a, b) {
  const f = face(0, 0, 0, 1);
  const y = 1.918;
  for (const h of [1.304, 2.489]) keyBand(m, f, a, b, h);
  const r = relief(m, f, 0, y, .231, '#eec295');
  for (let x = a + .24; x < b - .2; x += .424) for (const t of [1, -1]) {
    r.line([[x - .226, t * .362], [x + .221, t * -.076]], .038);
    r.line([[x - .226, t * -.076], [x + .221, t * .362]], .038);
  }
}
