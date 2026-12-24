// 서울 건물 제작기 · 장소별 마감(데칼) 중 간판 글자. 등록된 상호만 쓴다. 브라우저의 캔버스로 한 장에 모아 모든 건물이 함께 쓴다.
import * as THREE from 'three';
import { hashId } from '../../mapped/spatial.js';
import { paper, sizes } from '../picture-size.js';

const boards = [['#f4f1e6', '#1e5a3a'], ['#a63a2c', '#fbf0d8'], ['#33363c', '#f2e3d2'], ['#e0a526', '#3d2413'], ['#23518f', '#f1f4f8'],
  ['#2d7f9a', '#eef7f8'], ['#eceae2', '#9b2c24'], ['#2f7d4f', '#fdf6d6'], ['#55606a', '#f6e6a0'], ['#f7f5ee', '#27406b']];

/** 상호 목록으로 간판 한 장(가로 띠)과 돌출 간판(세로) 아틀라스. 캔버스가 없으면 undefined. */
export function makeSignAtlas(names, { cellW = 256, cellH = 48, bladeW = 56, bladeH = 220 } = {}) {
  if (typeof document === 'undefined' || !names.length) return undefined;
  const list = [...new Set(names)], columns = 8, rows = Math.ceil(list.length / columns), width = columns * cellW;
  const height = rows * cellH + bladeH * Math.ceil(list.length / Math.floor(width / bladeW)) ;
  const canvas = document.createElement('canvas');
  canvas.width = width * sizes.print; canvas.height = Math.ceil(height * sizes.print);
  const ctx = paper(canvas);
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const strip = new Map(), blade = new Map();
  list.forEach((name, i) => {
    const [bg, ink] = boards[hashId(name) % boards.length], x = i % columns * cellW, y = Math.floor(i / columns) * cellH;
    ctx.fillStyle = bg; ctx.fillRect(x, y, cellW, cellH);
    ctx.fillStyle = ink; ctx.font = `700 ${Math.min(30, 220 / Math.max(2, name.length) * 1.5)}px "Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
    ctx.fillText(name, x + cellW / 2, y + cellH / 2 + 2, cellW - 14);
    strip.set(name, { u0: (x + 2) / width, u1: (x + cellW - 2) / width, v0: 1 - (y + cellH - 2) / height, v1: 1 - (y + 2) / height });
  });
  const perRow = Math.floor(width / bladeW), top = rows * cellH;
  list.forEach((name, i) => {
    const [bg, ink] = boards[hashId(name + 'b') % boards.length], x = i % perRow * bladeW, y = top + Math.floor(i / perRow) * bladeH;
    ctx.fillStyle = bg; ctx.fillRect(x, y, bladeW, bladeH);
    ctx.fillStyle = ink; const step = Math.min(34, (bladeH - 12) / name.length); ctx.font = `700 ${Math.min(30, step)}px "Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
    [...name].forEach((ch, k) => ctx.fillText(ch, x + bladeW / 2, y + bladeH / 2 + (k - (name.length - 1) / 2) * step));
    blade.set(name, { u0: (x + 2) / width, u1: (x + bladeW - 2) / width, v0: 1 - (y + bladeH - 2) / height, v1: 1 - (y + 2) / height });
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ name: 'Factory signs', map, roughness: .55, metalness: .1 });
  return { texture: map, material, uvOf: name => strip.get(name), bladeUv: name => blade.get(name) };
}
