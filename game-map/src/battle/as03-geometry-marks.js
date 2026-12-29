// AS-03 의 표식. 원본은 줄무늬 그림과 'AS-03' 이 적힌 장갑 그림을 따로 갖는다. 게임은 전차의 장갑 그림을 함께 쓰므로 새 그림을 만들지 않고 면을 갈라 같은 자리에 칠한다.
// 꼭짓점 하나는 [x, y, z, nx, ny, nz, u, v] 이고, 면은 볼록한 다각형이다.
import * as T from 'three';

const U = 6, V = 7, picture = 512;
/** 장갑 그림에서 글자가 차지하는 네모(화소, 왼쪽 아래가 0). 그 안을 `clear` 만큼 위의 빈 장갑판으로 옮겨 읽는다. */
const label = { left: 28, right: 114, low: 284, high: 312 }, clear = .1;
/** 글자의 획. 칸의 왼쪽 아래가 [0, 0], 오른쪽 위가 [1, 1] 이다. */
const strokes = [
  [[0, 0, .5, 1], [.5, 1, 1, 0], [.2, .35, .8, .35]],
  [[0, 0, 1, 0], [1, 0, 1, .5], [0, .5, 1, .5], [0, .5, 0, 1], [0, 1, 1, 1]],
  [[.15, .45, .85, .45]],
  [[0, 0, 1, 0], [1, 0, 1, 1], [0, 1, 1, 1], [0, 0, 0, 1]],
  [[0, 0, 1, 0], [0, .5, 1, .5], [0, 1, 1, 1], [1, 0, 1, 1]],
];
/** 원본의 26px 굵은 고정폭 글자: 시작하는 자리, 글자 사이, 획의 가운데가 차지하는 너비와 높이, 획 굵기의 반(화소). `lift` 는 면에서 띄우는 높이(원본의 단위)다. */
const type = { left: 34.5, base: 289.7, step: 15.65, wide: 9.5, tall: 15.6, half: 1.7, lift: .006 };
const lines = strokes.flatMap((list, i) => list.map(([a, b, c, d]) => {
  const x = type.left + i * type.step + a * type.wide, y = type.base + b * type.tall, dx = (c - a) * type.wide, dy = (d - b) * type.tall, long = Math.hypot(dx, dy);
  return { x, y, dx: dx / long, dy: dy / long, long };
}));

/** 다각형을 `side` 가 0 인 선에서 둘로 가른다. 앞의 것이 0 이상인 쪽이다. */
function halves(face, side) {
  const above = [], below = [];
  face.forEach((a, i) => {
    const b = face[(i + 1) % face.length], from = side(a), to = side(b);
    if (from >= 0) above.push(a);
    if (from <= 0) below.push(a);
    if (from * to < 0) { const t = from / (from - to), cut = a.map((value, k) => value + (b[k] - value) * t); above.push(cut); below.push(cut); }
  });
  return [above, below];
}
/** 다각형을 `value` 가 정수인 선마다 가른다. */
function bands(face, value) {
  const all = face.map(value), last = Math.ceil(Math.max(...all) - 1e-6), made = [];
  let rest = face;
  for (let k = Math.floor(Math.min(...all) + 1e-6) + 1; k < last && rest.length > 2; k++) { const [above, below] = halves(rest, at => value(at) - k); if (below.length > 2) made.push(below); rest = above; }
  if (rest.length > 2) made.push(rest);
  return made;
}
/** 다각형에서 `sides` 를 모두 만족하는 속과 나머지. 속이 없으면 가르지 않은 그대로 돌려준다. */
function carve(face, sides) {
  const rest = [];
  let inside = face;
  for (const side of sides) {
    const [above, below] = halves(inside, side);
    if (above.length < 3) return { rest: [face] };
    if (below.length > 2) rest.push(below);
    inside = above;
  }
  return { inside, rest };
}
const mean = (face, k) => face.reduce((sum, at) => sum + at[k], 0) / face.length;

function facesOf(geometry) {
  const { position: p, normal: n, uv } = geometry.attributes, { index } = geometry, corner = i => { const at = index ? index.getX(i) : i; return [p.getX(at), p.getY(at), p.getZ(at), n.getX(at), n.getY(at), n.getZ(at), uv.getX(at), uv.getY(at)]; };
  return Array.from({ length: (index ?? p).count / 3 }, (_, t) => [corner(t * 3), corner(t * 3 + 1), corner(t * 3 + 2)]);
}
function shapeOf(faces) {
  const corners = faces.flatMap(face => face.slice(2).flatMap((c, i) => [face[0], face[i + 1], c])), made = new T.BufferGeometry();
  for (const [name, from, size] of [['position', 0, 3], ['normal', 3, 3], ['uv', 6, 2]]) made.setAttribute(name, new T.Float32BufferAttribute(corners.flatMap(at => at.slice(from, from + size)), size));
  return made;
}

/** 원본의 256×64 줄무늬 그림대로 면을 가른다. [황색 도형, 검은 도형]을 준다. */
export function striped(geometry) {
  const sides = [[], []];
  for (const face of facesOf(geometry)) for (const column of bands(face, at => at[U])) for (const cell of bands(column, at => at[V])) {
    // 줄은 36화소마다 되풀이하고 18화소가 검다. 위로 가면서 24화소 눕는다. 그림의 경계에서는 무늬가 새로 시작한다.
    const left = Math.floor(mean(cell, U)), low = Math.floor(mean(cell, V)), row = at => (256 * (at[U] - left) - 24 * (at[V] - low) + 64) / 18;
    for (const stripe of bands(cell, row)) sides[Math.floor(stripe.reduce((sum, at) => sum + row(at), 0) / stripe.length) % 2 ? 0 : 1].push(stripe);
  }
  return sides.map(shapeOf);
}
/** 장갑 그림의 전차 글자가 비치는 자리를 빈 장갑판으로 바꾼 도형 `clean` 과, 그 자리에 놓을 'AS-03' 의 도형 `letters`. 글자가 걸리지 않으면 받은 도형을 그대로 준다. */
export function lettered(geometry) {
  const kept = [], letters = [];
  let touched = false;
  for (const face of facesOf(geometry)) {
    const range = k => { const all = face.map(at => at[k]); return [Math.floor(Math.min(...all)), Math.floor(Math.max(...all))]; }, [[u0, u1], [v0, v1]] = [range(U), range(V)];
    let faces = [face];
    for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
      const x = at => (at[U] - u) * picture, y = at => (at[V] - v) * picture, frame = [at => x(at) - label.left, at => label.right - x(at), at => y(at) - label.low, at => label.high - y(at)];
      faces = faces.flatMap(each => {
        const { inside, rest } = carve(each, frame);
        if (!inside) return rest;
        touched = true;
        for (const { x: left, y: low, dx, dy, long } of lines) {
          const along = at => (x(at) - left) * dx + (y(at) - low) * dy, across = at => (y(at) - low) * dx - (x(at) - left) * dy;
          const { inside: ink } = carve(inside, [at => along(at) + type.half, at => long + type.half - along(at), at => across(at) + type.half, at => type.half - across(at)]);
          if (ink) letters.push(ink.map(at => at.map((value, k) => k < 3 ? value + at[k + 3] * type.lift : value)));
        }
        kept.push(inside.map(at => at.map((value, k) => k === V ? value + clear : value)));
        return rest;
      });
    }
    kept.push(...faces);
  }
  return touched ? { clean: shapeOf(kept), letters: letters.length ? shapeOf(letters) : undefined } : { clean: geometry };
}
