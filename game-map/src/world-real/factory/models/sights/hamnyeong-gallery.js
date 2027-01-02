// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 함녕전의 동쪽을 돌아 앞마당으로 이어지는 행각. 함녕전 지도 윤곽의 가운데가 원점이다.
import { Mason, face } from '../mason.js';
import { beam, cloister, PAINT, pane, stairs } from './parts-palace.js';

const x = 18.92, z = 33.71, end = -20.06, half = 3.48, wall = 2.218;
const bay = (x - wall - end) / 12, axis = x - wall - bay * 5.5, floor = .462;
const paint = { ...PAINT, door: '#667c70', lattice: '#728577', panel: '#526054', paper: '#c6bfac', earth: '#ab9d86' };

// 치중문은 지붕을 솟을대문처럼 들어 올리지 않는다. 바깥 기둥과 안쪽 기둥의 문간을 맞춘다.
function passage(m, f, u) {
  const [a, , b] = m.on(f, u, 0, 0);
  return Math.abs(f.nz) > .99 && b > 28 && Math.abs(a - axis) < bay * 1.39;
}

function gate(m) {
  const f = face(axis, z, 0, 1);
  const post = paint.post, black = '#3e3732', plank = '#773f32';
  beam(m, f, -bay * 1.5, bay * 1.5, floor + 2.448, floor + 2.695, -.125, .125, post, 'fbulr');
  for (const d of [-1, 1]) {
    for (const i of [.5, 1.5]) {
      const u = d * bay * i;
      beam(m, f, u - .154, u + .154, floor, floor + 2.966, -.154, .154, post, 'fblr');
      if (m.fine) beam(m, f, u - .118, u + .118, floor + 2.61, floor + 2.82, -wall, wall, paint.beam, 'ulr');
    }
    // 어칸 두 짝은 안으로 열고 협칸은 닫는다. 문짝 뒤의 띠장과 앞면 철물은 다른 깊이에 둔다.
    const side = d * (bay * .5 - .161);
    beam(m, f, side - .047, side + .047, floor + .047, floor + 2.442, -1.31, -.018, plank, 'flrb');
    for (const i of [-1, 1]) {
      const mid = d * bay + i * (bay * .25 - .075), width = bay * .25 - .084;
      beam(m, f, mid - width, mid + width, floor + .024, floor + 2.44, -.055, .055, plank, 'fblr');
      if (!m.fine) continue;
      for (const h of [.38, 1.19, 2.077]) {
        beam(m, f, mid - width + .032, mid + width - .032, floor + h, floor + h + .101, -.115, -.051, post, 'brlt');
        for (const a of [-.45, 0, .45]) pane(m, f, mid + a - .028, mid + a + .028, floor + h + .019, floor + h + .075, .071, black);
      }
      for (const a of [-.32, 0, .32]) pane(m, f, mid + a - .009, mid + a + .009, floor + .038, floor + 2.438, .063, '#522e23');
    }
  }
  const breadth = bay * 1.5 - .15;
  stairs(m, face(axis, z + wall + .55, 0, 1), -breadth, breadth, floor, -.439, { count: 4, tread: .352, curb: .176 });
  stairs(m, face(axis, z - wall - .55, 0, -1), -breadth, breadth, floor, -.395, { count: 4, tread: .343, curb: .173 });
}

export function hamnyeongGallery(lib, place) {
  const m = new Mason(lib, place);
  // 북쪽에서 남동 모서리까지 낮아졌다가 서쪽 덕홍전 쪽으로 높아지는 기단이다.
  cloister(m, [[-3.02, -18.27], [x, -18.27], [x, z], [end, z]], {
    half, eave: half - wall, h: 3.125, rise: 1.846, innerBays: [7, 18, 12], r: .156, pitch: .518,
    left: ['oddwddw', 'wddoh', 'oddw'], right: ['bjbb', 'cbbj', 'bjbb'],
    paint, leaves: 4, transom: .386, bayAt: passage, courses: [[1.427], [1.427, .944, .476, .019], [.019, floor, .898]],
  });
  // 남행각 서쪽 끝에서 이어지는 복도. 벽의 칸은 추정이다.
  cloister(m, [[-20.16, 31.4], [-49.4, 31.25]], { half: 3, eave: .85, h: 2.7, rise: 1.6, bay: 3, r: .156, pitch: .518, left: 'sd', right: 'b', paint, courses: [[1.14, 1.5, 1.86]] });
  gate(m);
  return m.build('hamnyeong-gallery');
}
