// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 기종과 거리 단계마다 그릴 삼각형. 보이지 않는 면을 빼고 이웃 정점을 모은 목록을 미리 구워(tools/unit-factory/slim) 두고, 로딩에서 지은 부품에 입힌다.
import { BufferAttribute, BufferGeometry } from 'three';
import { zonesOf } from './skin.js';

/** 구운 정점의 눈금(1m를 나눈 수). */
const grid = 2000;
/** 둥근 면에서 이웃의 방향을 함께 재는 각(cos 40도). */
const crease = .766;

/** 구울 목록을 글자로 적는다. `spots` 는 정점의 자리(m)를 이은 배열, `tris` 는 [원래 삼각형, 정점 셋]을 이은 배열이고 원래 삼각형의 차례로 놓는다. */
export function pack({ base, spots, tris }) {
  const bytes = [], put = value => { for (; value > 127; value >>>= 7) bytes.push(value & 127 | 128); bytes.push(value); }, signed = value => put((value << 1 ^ value >> 31) >>> 0);
  put(base); put(spots.length / 3); put(tris.length / 4);
  const last = [0, 0, 0];
  spots.forEach((value, i) => { const now = Math.round(value * grid); signed(now - last[i % 3]); last[i % 3] = now; });
  let from = 0, corner = 0;
  tris.forEach((value, i) => { if (i % 4) { signed(value - corner); corner = value; } else { put(value - from); from = value; } });
  return btoa(bytes.map(byte => String.fromCharCode(byte)).join(''));
}
export function unpack(text) {
  const bytes = Uint8Array.from(atob(text), letter => letter.charCodeAt(0));
  let at = 0;
  const next = () => { let value = 0, shift = 0, byte; do { byte = bytes[at++]; value |= (byte & 127) << shift; shift += 7; } while (byte & 128); return value; }, signed = () => { const value = next(); return value >>> 1 ^ -(value & 1); };
  const base = next(), spots = new Float32Array(next() * 3), tris = new Uint32Array(next() * 4), last = [0, 0, 0];
  for (let i = 0; i < spots.length; i++) spots[i] = (last[i % 3] += signed()) / grid;
  let from = 0, corner = 0;
  for (let i = 0; i < tris.length; i++) tris[i] = i % 4 ? corner += signed() : from += next();
  return { base, spots, tris };
}

/** 줄이는 부품의 차례. 새기기만 하는 부품은 빼고, 궤도 띠는 맨 뒤에 둔다. */
export const piecesOf = yard => [...yard.parts.filter(part => !part.ink).map(part => ({ part, geo: part.geo })), ...(yard.bands ?? []).map(band => ({ geo: band.index ? band.toNonIndexed() : band }))];

/** 삼각형마다 [방향 x, y, z, 넓이, 평평한지]. 방향은 원래 삼각형의 세 정점 방향을 고르게 한 것이다. */
function facesOf(pieces, starts, { spots, tris }) {
  const out = new Float32Array(tris.length / 4 * 5);
  let k = 0;
  for (let i = 0; i < tris.length; i += 4) {
    while (tris[i] >= starts[k + 1]) k++;
    const n = pieces[k].geo.attributes.normal.array, o = (tris[i] - starts[k]) * 9, sum = [0, 1, 2].map(j => n[o + j] + n[o + 3 + j] + n[o + 6 + j]), long = Math.hypot(...sum) || 1;
    const [a, b, c] = [1, 2, 3].map(j => spots.subarray(tris[i + j] * 3, tris[i + j] * 3 + 3)), u = [0, 1, 2].map(j => b[j] - a[j]), v = [0, 1, 2].map(j => c[j] - a[j]);
    out.set([...sum.map(value => value / long), Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), long > 2.9995 ? 1 : 0], i / 4 * 5);
  }
  return out;
}
/** 정점의 방향. 평평한 면은 원래 방향을, 둥근 면은 같은 정점에 모인 이웃과 고르게 한 방향을 쓴다. */
function normalsOf({ spots, tris }, faces) {
  const count = tris.length / 4, first = new Int32Array(spots.length / 3).fill(-1), next = new Int32Array(count * 3), out = new Float32Array(count * 9);
  for (let t = 0; t < count; t++) for (let k = 0; k < 3; k++) { const spot = tris[t * 4 + 1 + k]; next[t * 3 + k] = first[spot]; first[spot] = t * 3 + k; }
  for (let t = 0; t < count; t++) for (let k = 0; k < 3; k++) {
    const f = t * 5; let [x, y, z] = faces.subarray(f, f + 3);
    if (!faces[f + 4]) {
      const [nx, ny, nz] = [x, y, z]; x = y = z = 0;
      for (let e = first[tris[t * 4 + 1 + k]]; e >= 0; e = next[e]) { const g = Math.floor(e / 3) * 5; if (faces[g] * nx + faces[g + 1] * ny + faces[g + 2] * nz > crease) { const w = faces[g + 3] + 1e-9; x += faces[g] * w; y += faces[g + 1] * w; z += faces[g + 2] * w; } }
      const long = Math.hypot(x, y, z) || 1; x /= long; y /= long; z /= long;
    }
    out.set([x, y, z], t * 9 + k * 3);
  }
  return out;
}
/** 원래 삼각형의 무늬를 옮긴 정점까지 늘린다. 궤도 띠에 쓴다. */
function stretched(geo, from, position) {
  const p = geo.attributes.position.array, uv = geo.attributes.uv.array, out = new Float32Array(position.length / 3 * 2);
  from.forEach((t, i) => {
    const at = (j, k) => p[t * 9 + j * 3 + k], u = [0, 1, 2].map(k => at(1, k) - at(0, k)), v = [0, 1, 2].map(k => at(2, k) - at(0, k)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], uu = dot(u, u), uvw = dot(u, v), vv = dot(v, v), det = uu * vv - uvw * uvw || 1;
    for (let c = 0; c < 3; c++) { const w = [0, 1, 2].map(k => position[i * 9 + c * 3 + k] - at(0, k)), wu = dot(w, u), wv = dot(w, v), a = (wu * vv - wv * uvw) / det, b = (wv * uu - wu * uvw) / det; for (let k = 0; k < 2; k++) out[(i * 3 + c) * 2 + k] = uv[t * 6 + k] * (1 - a - b) + uv[t * 6 + 2 + k] * a + uv[t * 6 + 4 + k] * b; }
  });
  return out;
}
/** 지은 모형에 구운 목록을 입힌다. 구울 때와 삼각형의 수가 다르면 지은 그대로 쓴다. */
export function slimYard(yard, sheet, text) {
  if (!text) return yard;
  const pieces = piecesOf(yard), starts = [0]; for (const { geo } of pieces) starts.push(starts.at(-1) + geo.attributes.position.count / 3);
  const baked = unpack(text), { spots, tris } = baked;
  if (baked.base !== starts.at(-1)) return yard;
  const normals = normalsOf(baked, facesOf(pieces, starts, baked)), parts = [], bands = [];
  for (let i = 0, k = 0; i < tris.length; k++) {
    const { part, geo } = pieces[k], head = i, from = []; for (; i < tris.length && tris[i] < starts[k + 1]; i += 4) from.push(tris[i] - starts[k]);
    if (!from.length) continue;
    const position = new Float32Array(from.length * 9), made = new BufferGeometry();
    for (let t = 0; t < from.length; t++) for (let c = 0; c < 3; c++) position.set(spots.subarray(tris[head + t * 4 + 1 + c] * 3, tris[head + t * 4 + 1 + c] * 3 + 3), t * 9 + c * 3);
    made.setAttribute('position', new BufferAttribute(position, 3)); made.setAttribute('normal', new BufferAttribute(normals.slice(head / 4 * 9, i / 4 * 9), 3));
    if (part) { const zones = sheet && zonesOf(part, sheet); parts.push({ ...part, geo: made, views: zones && from.map(t => zones[t]) }); }
    else { made.setAttribute('uv', new BufferAttribute(stretched(geo, from, position), 2)); bands.push(made); }
  }
  return { ...yard, parts, bands: yard.bands && bands };
}
