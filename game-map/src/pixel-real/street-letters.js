// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 경기 광주 세 건물의 간판 메시를 3D 원본의 그리기 함수와 UV 그대로 작업 스레드의 OffscreenCanvas에 그려 꼭짓점 색 칸으로 옮긴다.
import * as THREE from 'three';
import { streetSigns } from '../world-real/street-buildings/street-letters.js';
import { average, cell, paintPicture } from './board-sheet.js';

const letterMaterial = new THREE.MeshBasicMaterial({ name: 'Street letters', vertexColors: true });
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const read3 = (attr, index) => [attr.getX(index), attr.getY(index), attr.getZ(index)];
const read2 = (attr, index) => [attr.getX(index), attr.getY(index)];
const same3 = (a, b) => Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5 && Math.abs(a[2] - b[2]) < 1e-5;
const same2 = (a, b) => Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5;
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const bilerp = (a, b, c, d, s, t) => (1 - s) * (1 - t) * a + s * (1 - t) * b + s * t * c + (1 - s) * t * d;

/** `face()` 가 만든 네모들(6꼭짓점, a-d-c / a-c-b)을 UV 자리에 맞춰 그림의 색 있는 칸으로 나눈다. */
export function paintUVQuads(geometry, picture, alphaTest = .5) {
  const { index, attributes: { position, uv } } = geometry;
  if (!position || !uv || !picture) return undefined;
  const corner = at => index ? index.getX(at) : at;
  const count = (index ?? position).count;
  const positions = [], colors = [], tone = new THREE.Color();
  for (let at = 0; at + 5 < count; at += 6) {
    const i0 = corner(at), i1 = corner(at + 1), i2 = corner(at + 2), i3 = corner(at + 3), i4 = corner(at + 4), i5 = corner(at + 5);
    const a = read3(position, i0), d = read3(position, i1), c = read3(position, i2), b = read3(position, i5);
    const uva = read2(uv, i0), uvd = read2(uv, i1), uvc = read2(uv, i2), uvb = read2(uv, i5);
    if (!same3(a, read3(position, i3)) || !same3(c, read3(position, i4)) || !same2(uva, read2(uv, i3)) || !same2(uvc, read2(uv, i4))) continue;
    const width = Math.max(dist(a, b), dist(d, c)), tall = Math.max(dist(a, d), dist(b, c));
    if (width <= 0 || tall <= 0) continue;
    const uSpan = Math.max(Math.abs(uvb[0] - uva[0]), Math.abs(uvc[0] - uvd[0])) * picture.width;
    const vSpan = Math.max(Math.abs(uvd[1] - uva[1]), Math.abs(uvc[1] - uvb[1])) * picture.height;
    const cols = Math.max(1, Math.min(Math.max(1, Math.round(uSpan)), Math.ceil(width / cell)));
    const rows = Math.max(1, Math.min(Math.max(1, Math.round(vSpan)), Math.ceil(tall / cell)));
    const spot = (s, t) => [0, 1, 2].map(axis => bilerp(a[axis], b[axis], c[axis], d[axis], s, t));
    const uAt = (s, t) => bilerp(uva[0], uvb[0], uvc[0], uvd[0], s, t);
    const vAt = (s, t) => bilerp(uva[1], uvb[1], uvc[1], uvd[1], s, t);
    for (let row = 0; row < rows; row++) {
      const t0 = row / rows, t1 = (row + 1) / rows;
      for (let col = 0; col < cols; col++) {
        const s0 = col / cols, s1 = (col + 1) / cols;
        const us = [uAt(s0, t0), uAt(s1, t0), uAt(s1, t1), uAt(s0, t1)];
        const vs = [vAt(s0, t0), vAt(s1, t0), vAt(s1, t1), vAt(s0, t1)];
        const x0 = clamp(Math.floor(Math.min(...us) * picture.width), 0, picture.width - 1);
        const x1 = clamp(Math.floor(Math.max(...us) * picture.width), x0 + 1, picture.width);
        const y0 = clamp(Math.floor((1 - Math.max(...vs)) * picture.height), 0, picture.height - 1);
        const y1 = clamp(Math.floor((1 - Math.min(...vs)) * picture.height), y0 + 1, picture.height);
        const rgb = average(picture, x0, y0, x1, y1, alphaTest);
        if (!rgb) continue;
        tone.setRGB(...rgb, THREE.SRGBColorSpace);
        const p00 = spot(s0, t0), p01 = spot(s0, t1), p11 = spot(s1, t1), p10 = spot(s1, t0);
        positions.push(...p00, ...p01, ...p11, ...p00, ...p11, ...p10);
        for (let vertex = 0; vertex < 6; vertex++) colors.push(tone.r, tone.g, tone.b);
      }
    }
  }
  if (!positions.length) return undefined;
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  made.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return made;
}

/** 건물의 간판 메시를 작업 스레드 캔버스 그림으로 바꾼다. 캔버스가 없거나 그리지 못하면 기존 바탕과 도형을 그대로 둔다. */
export function paintStreetLetters(group, name, Canvas = globalThis.OffscreenCanvas) {
  const signs = streetSigns[name];
  if (!signs || !Canvas) return;
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const key = mesh.material?.userData?.part, sign = key && signs[key];
    if (!sign) return;
    const picture = paintPicture(sign.width, sign.height, sign.draw, Canvas);
    const geometry = picture && paintUVQuads(mesh.geometry, picture, sign.alphaTest);
    if (!geometry) return;
    const previous = mesh.geometry;
    mesh.geometry = geometry;
    mesh.material = letterMaterial;
    mesh.userData.part = key;
    previous.dispose();
  });
}
