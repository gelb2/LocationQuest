// 정본: [건물에 가린 것은 보내지 않는다](../../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
// 건물 뒤에 완전히 가려 화소가 하나도 나오지 않는 것을 고른다. 종류마다 따로 만들지 않고 모두 `coveredByBuildings` 하나를 부른다.
// 한 장의 시작에 큰 건물 이백 채의 벽과 지붕을 작은 깊이 그림에 그리고, 물체의 네모를 그 그림과 견준다. GPU 에서 되읽지 않는다. 그 장의 카메라로 그 장에 답하므로 늦게 나타나는 것이 없다.
// 틀리면 보이는 것이 사라지므로 가리개는 줄이고 물체는 키운다.
import { drawRules } from './draw-rules.js';

/** 두 모드가 함께 쓰는 깊이 그림의 셈. 가리개를 몇 채까지 어디서 고르는지는 모드의 조건표(`reach.cover`)에 있다. `width` 와 `height` 는 깊이 그림의 칸 수, `shrink` 는 가리개를 줄이는 폭(m), `grow` 는 물체를 키우는 폭(m),
 * `texels` 는 움직이는 물체를 화면에서 넓히는 칸 수, `lead` 는 움직이는 물체를 앞서 키우는 시간(초), `least` 는 가리개가 덮은 넓이가 이보다 작은 장을 건너뛰는 몫이다. */
export const coverRules = { width: 256, height: 128, shrink: .35, grow: .3, texels: 1, lead: .05, least: .15 };

const { width, height, grow, texels, lead, least } = coverRules;
/** 어느 모드와 기기에서도 넘지 않는 가리개의 수. 배열은 이 크기로 한 번만 만든다. */
export const coverHouses = Math.max(...[false, true].flatMap(battle => [false, true].flatMap(touch => { const { houses, farHouses } = drawRules({ battle, touch }).reach.cover; return [houses, farHouses]; })));
/** 지붕 윗면의 꼭짓점 수의 상한. 가리개 하나는 벽 몇(하나에 일곱 값)과 지붕 하나(두 값과 꼭짓점마다 두 값)다. */
export const coverCorners = 12, coverSize = coverHouses * (7 * 3 + 2 + coverCorners * 2);
/** 깊이 그림과 절반씩 줄인 그림들. 값은 1/w 이고 클수록 가깝다. 0 은 가리개가 없는 칸이다. 줄인 그림의 한 칸은 네 칸 가운데 가장 먼 값이다. */
const levels = [];
for (let step = 0; height >> step >= 8; step++) levels.push(new Float32Array((width >> step) * (height >> step)));
const [picture] = levels, last = levels.length - 1;
const clip = new Float64Array(16), poly = new Float64Array(coverCorners * 3), cut = new Float64Array(coverCorners * 3 + 3), west = new Float64Array(coverCorners * 2 + 2), east = new Float64Array(coverCorners * 2 + 2);
let owner, near = .5, open = false, turn = 0, sx = 0, sy = 0, sz = 0;

/** 가리개 하나를 그리고 다음 가리개의 자리를 돌려준다. `faces` 의 `at` 에서 첫 값이 0이면 곧게 선 벽(두 끝의 x, z 와 아래, 위 높이), 아니면 그 수만큼 꼭짓점을 가진 평평한 지붕(높이와 꼭짓점의 x, z)이다.
 * 소수를 인자로 넘기면 넘길 때마다 객체가 생기므로 자리만 받는다. */
function put(faces, at) {
  const corners = faces[at], n = corners || 4;
  for (let i = 0; i < n; i++) {
    const k = corners ? at + 2 + i * 2 : at + (i === 0 || i === 3 ? 1 : 3), x = faces[k], z = faces[k + 1], y = corners ? faces[at + 1] : faces[at + (i < 2 ? 5 : 6)];
    poly[i * 3] = clip[0] * x + clip[4] * y + clip[8] * z + clip[12];
    poly[i * 3 + 1] = clip[1] * x + clip[5] * y + clip[9] * z + clip[13];
    poly[i * 3 + 2] = clip[3] * x + clip[7] * y + clip[11] * z + clip[15];
  }
  filled += fill(n);
  return at + (corners ? 2 + corners * 2 : 7);
}
let filled = 0, held = -1;

/** `poly` 의 평평한 도형을 그린다. 칸을 온전히 덮은 자리에만, 그 칸에서 가장 먼 깊이를 적는다. 새로 칠한 칸 수를 돌려준다. */
function fill(size) {
  // 카메라 뒤로 넘어간 곳을 잘라 낸다.
  let n = 0;
  for (let i = 0; i < size; i++) {
    const a = i * 3, b = (i + 1) % size * 3, wa = poly[a + 2], wb = poly[b + 2];
    if (wa >= near) { cut[n * 3] = poly[a]; cut[n * 3 + 1] = poly[a + 1]; cut[n * 3 + 2] = wa; n++; }
    if (wa >= near !== wb >= near) { const t = (near - wa) / (wb - wa); cut[n * 3] = poly[a] + (poly[b] - poly[a]) * t; cut[n * 3 + 1] = poly[a + 1] + (poly[b + 1] - poly[a + 1]) * t; cut[n * 3 + 2] = near; n++; }
  }
  if (n < 3) return 0;
  let area = 0, top = Infinity, end = -Infinity;
  for (let i = 0; i < n; i++) {
    const w = 1 / cut[i * 3 + 2];
    cut[i * 3] = (cut[i * 3] * w * .5 + .5) * width; cut[i * 3 + 1] = (.5 - cut[i * 3 + 1] * w * .5) * height; cut[i * 3 + 2] = w;
    if (cut[i * 3 + 1] < top) top = cut[i * 3 + 1]; if (cut[i * 3 + 1] > end) end = cut[i * 3 + 1];
  }
  // 1/w 는 화면에서 평평하게 변한다. 넓이가 가장 큰 세 점에서 기울기를 구한다.
  let gx = 0, gy = 0, most = 0;
  for (let i = 2; i < n; i++) {
    const ux = cut[i * 3 - 3] - cut[0], uy = cut[i * 3 - 2] - cut[1], uw = cut[i * 3 - 1] - cut[2], vx = cut[i * 3] - cut[0], vy = cut[i * 3 + 1] - cut[1], vw = cut[i * 3 + 2] - cut[2], cross = ux * vy - uy * vx;
    area += cross;
    if (Math.abs(cross) > most) { most = Math.abs(cross); gx = (uw * vy - vw * uy) / cross; gy = (vw * ux - uw * vx) / cross; }
  }
  if (most < 1) return 0;
  const side = area > 0 ? 1 : -1;
  let y = Math.max(0, Math.floor(top)), stop = Math.min(height - 1, Math.ceil(end)), lefts = 0, rights = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n * 3, a = (cut[i * 3 + 1] - cut[j + 1]) * side, b = (cut[j] - cut[i * 3]) * side;
    // 칸의 네 귀퉁이가 모두 안에 들게 반 칸만큼 안으로 민다. 줄마다 왼쪽 변은 `x >= 기울기 × y + 값`, 오른쪽 변은 `x <= 기울기 × y + 값` 이다.
    const inside = a * cut[i * 3] + b * cut[i * 3 + 1] + (Math.abs(a) + Math.abs(b)) * .5 - b * .5;
    if (a > 0) { west[lefts * 2] = -b / a; west[lefts++ * 2 + 1] = inside / a - .5; }
    else if (a < 0) { east[rights * 2] = -b / a; east[rights++ * 2 + 1] = inside / a - .5; }
    else if (b > 0) y = Math.max(y, Math.ceil(inside / b)); else if (b < 0) stop = Math.min(stop, Math.floor(inside / b));
  }
  const base = cut[2] - gx * cut[0] - gy * cut[1] - (Math.abs(gx) + Math.abs(gy)) * .5;
  let painted = 0;
  for (; y <= stop; y++) {
    let from = 0, to = width - 1;
    for (let i = 0; i < lefts * 2; i += 2) { const x = Math.ceil(west[i] * y + west[i + 1]); if (x > from) from = x; }
    for (let i = 0; i < rights * 2; i += 2) { const x = Math.floor(east[i] * y + east[i + 1]); if (x < to) to = x; }
    for (let x = from, at = y * width + from, w = base + gx * (from + .5) + gy * (y + .5); x <= to; x++, at++, w += gx) {
      const before = picture[at];
      if (w > before) { picture[at] = w; if (!before) painted++; }
    }
  }
  return painted;
}

/** 한 장에 한 번 부른다. 카메라와 조각이 정해진 뒤, 그릴 것을 고르기 전이다. 부르는 곳은 world-real/tile-world.js 하나다.
 * `faces` 는 가리개(world-real/occlusion-houses.js)를 이어 적은 값이고 `size` 는 그 값의 수다. 0 이면 아무것도 가렸다고 하지 않고 앞 카메라도 놓는다. 모드나 카메라가 바뀔 때도 0으로 불러 앞의 답을 버린다. */
export function drawBuildingCover(camera, faces, size) {
  // 가리개가 없는 장에는 그림을 지우지도 않는다. 비어 있던 답이 그대로면 `turn` 도 그대로다.
  if (!size) { if (open) turn++; open = false; held = 0; owner = undefined; return; }
  const p = camera.projectionMatrix.elements, v = camera.matrixWorldInverse.elements;
  let moved = owner !== camera;
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    const value = p[r] * v[c * 4] + p[r + 4] * v[c * 4 + 1] + p[r + 8] * v[c * 4 + 2] + p[r + 12] * v[c * 4 + 3];
    if (clip[c * 4 + r] !== value) { clip[c * 4 + r] = value; moved = true; }
  }
  const other = changed(faces, size);
  if (!moved && !other) return;
  owner = camera; sx = v[12]; sy = v[13]; sz = v[14]; near = Math.max(camera.near, .1); turn++;
  picture.fill(0);
  filled = 0;
  if (camera.isPerspectiveCamera) for (let at = 0; at < size;) at = put(faces, at);
  open = filled >= least * width * height;
  if (!open) return;
  for (let step = 1; step < levels.length; step++) {
    const from = levels[step - 1], to = levels[step], wide = width >> step, up = height >> step;
    for (let y = 0, at = 0, row = 0; y < up; y++, row += wide * 4) for (let x = 0, k = row; x < wide; x++, k += 2, at++) {
      let low = from[k];
      if (from[k + 1] < low) low = from[k + 1];
      if (from[k + wide * 2] < low) low = from[k + wide * 2];
      if (from[k + wide * 2 + 1] < low) low = from[k + wide * 2 + 1];
      to[at] = low;
    }
  }
}
const kept = new Float64Array(coverSize);
function changed(faces, size) {
  let other = held !== size;
  for (let i = 0; i < size; i++) if (kept[i] !== faces[i]) { kept[i] = faces[i]; other = true; }
  held = size;
  return other;
}

const asked = new Float64Array(7);

/** 축에 나란한 네모(세계 좌표, m)가 `camera` 의 그림에서 건물 뒤에 완전히 가렸으면 참이다. 조금이라도 보일 수 있으면 거짓이다. 여유는 이 안에서 두므로 물체의 네모를 그대로 준다.
 * 매 장 부르는 곳은 여섯 값 대신 `room`([minX, minY, minZ, maxX, maxY, maxZ, speed]) 하나를 `minX` 자리에 준다. 소수를 인자로 넘기며 생기는 객체가 없다. 멈춘 것은 speed 에 NaN 을 적거나 여섯 칸만 준다.
 * 본 카메라에만 답한다. 물의 거울, 그림자, 건카메라의 카메라를 주면 늘 거짓이다. 움직이는 것은 `speed`(m/초, 서 있어 0이어도)를 함께 주고, 멈춘 것은 주지 않는다. 새 객체를 만들지 않는다. */
export function coveredByBuildings(camera, minX, minY, minZ, maxX, maxY, maxZ, speed) {
  let room = minX;
  if (typeof minX === 'number') {
    asked[0] = minX; asked[1] = minY; asked[2] = minZ; asked[3] = maxX; asked[4] = maxY; asked[5] = maxZ; asked[6] = speed === undefined ? NaN : speed;
    room = asked;
  }
  if (!open || camera !== owner) return false;
  // 그림을 그린 뒤에 카메라가 움직였으면 앞 자리의 답이다.
  const v = camera.matrixWorldInverse.elements;
  if (v[12] !== sx || v[13] !== sy || v[14] !== sz) return false;
  const moving = room.length > 6 && !Number.isNaN(room[6]), more = moving ? grow + room[6] * lead : grow, spread = moving ? texels : 0, x0 = room[0] - more, y0 = room[1] - more, z0 = room[2] - more, dx = room[3] + more - x0, dy = room[4] + more - y0, dz = room[5] + more - z0;
  const cx = clip[0] * x0 + clip[4] * y0 + clip[8] * z0 + clip[12], cy = clip[1] * x0 + clip[5] * y0 + clip[9] * z0 + clip[13], cw = clip[3] * x0 + clip[7] * y0 + clip[11] * z0 + clip[15];
  const wx = clip[3] * dx, wy = clip[7] * dy, wz = clip[11] * dz, first = cw + Math.min(0, wx) + Math.min(0, wy) + Math.min(0, wz);
  // 카메라에 닿거나 뒤로 걸친 것은 가렸다고 하지 않는다.
  if (!(first >= near)) return false;
  let left = Infinity, far = -Infinity, top = Infinity, low = -Infinity;
  for (let i = 0; i < 8; i++) {
    const a = i & 1 ? dx : 0, b = i & 2 ? dy : 0, c = i & 4 ? dz : 0, w = 1 / (cw + (i & 1 ? wx : 0) + (i & 2 ? wy : 0) + (i & 4 ? wz : 0));
    const x = (cx + clip[0] * a + clip[4] * b + clip[8] * c) * w, y = (cy + clip[1] * a + clip[5] * b + clip[9] * c) * w;
    if (x < left) left = x; if (x > far) far = x; if (y < top) top = y; if (y > low) low = y;
  }
  const u0 = Math.max(0, Math.floor((left * .5 + .5) * width) - spread), u1 = Math.min(width - 1, Math.floor((far * .5 + .5) * width) + spread);
  const v0 = Math.max(0, Math.floor((.5 - low * .5) * height) - spread), v1 = Math.min(height - 1, Math.floor((.5 - top * .5) * height) + spread);
  if (u0 > u1 || v0 > v1) return false;
  const nearest = 1 / first, span = Math.max(u1 - u0, v1 - v0);
  // 넓은 것은 줄인 그림에서 먼저 본다. 거기에서 가렸으면 끝이고, 아니면 한 단계씩 자세히 본다.
  look: for (let level = Math.min(last, span > 64 ? 4 : span > 32 ? 3 : span > 16 ? 2 : span > 8 ? 1 : 0); level >= 0; level--) {
    const from = levels[level], row = width >> level, right = u1 >> level, end = v1 >> level;
    for (let y = v0 >> level; y <= end; y++) for (let at = y * row + (u0 >> level), stop = y * row + right; at <= stop; at++) if (!(from[at] > nearest)) continue look;
    return true;
  }
  return false;
}

/** 가리개의 그림이 바뀔 때마다 오르는 수. 그대로면 앞 장의 답도 그대로다. */
export const buildingCoverTurn = () => turn;
