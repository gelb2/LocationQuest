// 정본: [윤동주문학관](../../../../../../design/landmarks/MODERN-CANON.md#윤동주문학관)
import { face } from '../mason.js';
import { metal } from './parts-modern.js';

const landing = .135, start = 11.698, z = 2.509, foot = 14.322, bottom = -1.772;
const low = .664, high = 3.112, threshold = -.179;
// 대로 쪽 난간은 보행로를 따라 비스듬하다. 매표창 앞은 좁고, 계단 위 참은 넓다.
const gradient = (z - 1.088) / (start - low), scale = Math.hypot(1, gradient);
const line = x => x < start ? z + gradient * (x - start) : z;
const ramp = x => threshold + (landing - threshold) * (x - low) / (high - low);
const rail = '#363b3e';

function pipes(m, x0, x1, y0, y1, count) {
  const sample = (i, h) => m.place([x0 + (x1 - x0) * i / count, y0 + (y1 - y0) * i / count + h, line(x0 + (x1 - x0) * i / count)]);
  const pipe = (a, b, r) => m.parts.bar(a, b, r, rail, { ...metal, sides: 6 });
  for (let i = 1; i <= count; i++) pipe(sample(i, -.152), sample(i, .916), .017);
  for (const h of [.117, .381, .64, .898]) pipe(sample(0, h), sample(count, h), h === .898 ? .019 : .011);
}

function rampWay(m, s) {
  const a = [low, threshold, line(low) + .028];
  const b = [high, landing, line(high) + .028];
  const c = [start, landing, line(start) + .028];
  for (const [l, r, mat] of [[a, b, s.dusk], [b, c, s.iron]]) {
    const back = p => [p[0], p[1], -.017];
    const down = p => [p[0], -2.921, p[2]];
    m.poly([back(l), l, r, back(r)], mat, [0, 1, 0]);
    m.poly([l, down(l), down(r), r], s.slate, [-gradient, 0, 1]);
    m.poly([back(l), down(back(l)), down(back(r)), back(r)], s.slate, [0, 0, -1]);
    m.poly([back(r), r, down(r), down(back(r))], s.slate, [1, 0, 0]);
    if (!m.fine) continue;
    const edge = p => m.place([p[0], p[1] - .05, p[2]]);
    m.parts.bar(edge(l), edge(r), .063, rail, { sides: 4, ...metal });
  }
  if (!m.fine) return;
  const p = h => m.place([low, threshold + h, line(low)]);
  m.parts.bar(p(-.051), p(.912), .017, rail, { sides: 6, ...metal });
  pipes(m, low, high, threshold, landing, 3);
  pipes(m, high, start, landing, landing, 5);
}

// 매표창 옆에서 비탈을 타고 올라가는 돌계단과 경사로 아랫참.
function sideSteps(m, s) {
  const n = m.fine ? 15 : 6, step = 4.67 / n;
  m.box(-1.646, low + .004, -2.931, threshold, -.086, line(low) + .031, s.slate, 'flrt');
  for (let i = 0; i < n; i++) {
    const q = .052 - i * step, x = -.004 - q * .069;
    const h = threshold + 1.939 * (i + 1) / n;
    m.box(x - 1.64, x + .068, -2.902, h, q - step - .011, q, s.dusk, 'flrt');
    if (m.fine) m.box(x - 1.638, x + .043, h - .029, h + .005, q - .046, q + .011, s.slate, 'flt');
  }
}

// 계단 안쪽은 돌벽, 바깥쪽은 철난간이다. 맨 아래 디딤판은 지도에서 낮아진 지면까지 내린다.
function streetStairs(m, s) {
  const n = m.fine ? 11 : 6, tread = (foot - start) / n, rise = (landing - bottom) / n;
  m.box(start - .04, 16.205, -2.976, .116, .403, .752, s.slate, 'frt');
  for (let i = 0; i < n; i++) {
    const a = start + tread * i, h = landing - rise * (i + 1);
    m.box(a - .003, a + tread + .002, -2.979, h, .748, z + .018, s.iron, 'frt');
    if (m.fine) m.box(a + tread - .041, a + tread + .012, h - .02, h + .005, .757, z, s.edge, 'frt');
  }
  if (!m.fine) return;
  pipes(m, start, foot, landing, bottom, 3);
  const strip = (x, h) => [[x, h, z + .036], [x, h - .13, z + .036]];
  const [a, b] = strip(start, landing), [c, d] = strip(foot, bottom);
  m.poly([a, c, d, b], s.iron, [0, 0, 1]);
  const plaque = m.finish('metal-cassette', '#ad9255', .32, .24);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
    const x = 15.13 + i * .384, h = -.991 + j * .224;
    if (i === 0 && j === 0) continue;
    m.box(x, x + .33, h, h + .192, .73, .784, plaque, 'flrtu');
  }
}

// 잘게 쪼갠 판석을 층마다 어긋나게 쌓는다. 돌마다 앞선과 윗면 높이가 조금씩 다르다.
function courses(m, s) {
  const colors = ['#4e4d4d', '#414040', '#575955', '#6d6863', '#393834'].map(c => m.finish('stone', c, .55, .38));
  for (const [a, b, f, ratio] of [
    [low, start, face(0, line(0) + .032, -gradient / scale, 1 / scale), scale],
    [start + .024, 16.203, face(0, .755, 0, 1), 1],
  ]) {
    for (let i = 0; i < 29; i++) {
      const y = -.092 - .084 * i;
      for (let x = a, j = 0; x < b - .013; j++) {
        const end = Math.min(b, x + .279 + .121 * ((i * 13 + j * 11 + i * j) % 6));
        if (x >= high || ramp(x) > y + .045) {
          const tone = (i * 7 + j + i * j * 7) % colors.length;
          m.slab(f, x * ratio, end * ratio - .006, y - .074, y + .002, -.021, .018 + .006 * tone, colors[tone], 'frt');
        }
        x = end;
      }
    }
  }
}

export function terrace(m, s) {
  sideSteps(m, s);
  rampWay(m, s);
  streetStairs(m, s);
  if (m.fine) courses(m, s);
}
