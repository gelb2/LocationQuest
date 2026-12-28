// 정본: [촬영 지점의 모습](../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 2D 전용 건물 벽 무늬(wall-print.js, solid-picture.js, landmarks.js, part-models.js)의 UV 래핑, 위아래 방향, 색 단위, 두 세모 이음매, 밤 창문, 그림판을 검증한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ink } from './pixel-real/inks.js';
import { layFaces } from './pixel-real/landmarks.js';
import { wallPatterns } from './pixel-real/part-models.js';
import { rise, steps } from './pixel-real/projection.js';
import { drawSolid, glows, inkFor, solidPicture } from './pixel-real/solid-picture.js';
import { linearToSrgb, sampleWallLinear, srgbByteToLinear, wallPrints } from './pixel-real/wall-print.js';
import { KINDS } from './world-real/factory/texture-synth.js';

const step = steps.at(-1);
const lamplight = ink('#ffcf7a', true);

/** 제너레이터를 끝까지 실행한다. */
function runAll(generator) {
  while (!generator.next().done);
}

/** 그림의 모든 화소를 `(col, row) -> { at, ink, tone, glow }` 맵으로 모은다. */
function pixelMap(picture) {
  const out = new Map();
  for (const { left, top, spots, at, inks, tones, glows: lamps } of picture.pages()) {
    for (let i = 0; i < spots.length; i++) {
      const col = left + (spots[i] % 128), row = top + (spots[i] >> 7);
      out.set(col + ',' + row, { col, row, at: at[i], ink: inks[i], tone: tones[i] / 16, glow: lamps[i] });
    }
  }
  return out;
}

/** 정면(남쪽을 향한 수직) 가짜 벽 메시. 두 세모(대각선 선택 가능)로 사각형을 만든다. */
function fakeWallMesh({ x0 = 0, x1 = 4, y0 = 0, y1 = 4, z = 0, u0 = 0, u1 = 1, v0 = 0, v1 = 1, slot = 0, color = [1, 1, 1], flipDiag = false, withUv = true, withSlot = true, finishZ } = {}) {
  const geometry = new THREE.BufferGeometry();
  // 꼭짓점 0: 왼쪽 아래(y0, v1), 1: 오른쪽 아래(y0, v1), 2: 오른쪽 위(y1, v0), 3: 왼쪽 위(y1, v0)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    x0, y0, z,
    x1, y0, z,
    x1, y1, z,
    x0, y1, z,
  ], 3));
  if (withUv) {
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
      u0, v1,
      u1, v1,
      u1, v0,
      u0, v0,
    ], 2));
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute([
    ...color, ...color, ...color, ...color,
  ], 3));
  if (withSlot) {
    geometry.setAttribute('slot', new THREE.Float32BufferAttribute([
      slot, 0, 0, 0,
      slot, 0, 0, 0,
      slot, 0, 0, 0,
      slot, 0, 0, 0,
    ], 4));
  }
  if (finishZ !== undefined) {
    geometry.setAttribute('finish', new THREE.Float32BufferAttribute([
      0, 0, finishZ,
      0, 0, finishZ,
      0, 0, finishZ,
      0, 0, finishZ,
    ], 3));
  }
  geometry.setIndex(flipDiag ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  mesh.updateMatrixWorld(true);
  return mesh;
}

test('가짜 벽의 UV 래핑은 음수와 1 이상의 좌표에서도 4m 주기로 같은 선형광을 돌려준다', () => {
  const colors = Array.from({ length: 16 }, (_, idx) => {
    const col = idx % 4, row = Math.floor(idx / 4);
    return ((col * 60 + 20) << 16) | ((row * 60 + 20) << 8) | 0x40;
  });
  const prints = wallPrints(['fake'], { size: 4, repeatM: 4, colors: { fake: colors } });
  const texels = prints.layer(0), a = new Float32Array(3), b = new Float32Array(3);
  for (const [u, v] of [[.125, .375], [.5, .25], [.875, .625], [0, 0]]) {
    sampleWallLinear(texels, 4, u, v, a);
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1], [3, -2], [-4, 5]]) {
      sampleWallLinear(texels, 4, u + du, v + dv, b);
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(a[c] - b[c]) < 1e-6, `wrap (${u + du}, ${v + dv}) ch ${c}`);
    }
  }

  // 음수~양수 네 주기(-0.5..3.5, 가로 16m)를 덮는 벽에서 12m(3주기 = 40화소) 떨어진 화소는 같은 잉크와 명암을 갖는다.
  const stripe = Array.from({ length: 16 }, (_, idx) => (idx % 4 < 2 ? 0xc8262e : 0x2a4f9c));
  const striped = wallPrints(['stripe'], { size: 4, repeatM: 4, colors: { stripe } });
  const picture = solidPicture();
  const mesh = fakeWallMesh({ x0: 0, x1: 16, y0: 0, y1: 4, u0: -.5, u1: 3.5, v0: 0, v1: 1 });
  runAll(layFaces(picture, mesh, mesh.geometry, [0, 0], striped));
  const map = pixelMap(picture);
  const shiftCols = Math.round(12 / step);
  let checked = 0;
  for (const p of map.values()) {
    const twin = map.get((p.col + shiftCols) + ',' + p.row);
    if (!twin) continue;
    assert.equal(p.ink, twin.ink, `col ${p.col} vs ${twin.col}`);
    assert.ok(Math.abs(p.tone - twin.tone) < .1, `tone ${p.col} vs ${twin.col}`);
    checked++;
  }
  assert.ok(checked > 50, '래핑 비교 화소가 충분하다');
});

test('위아래 방향은 uv(0, 0)이 원본의 왼쪽 위(flipY = false)로 놓인다', () => {
  const red = 0xc8262e, blue = 0x2a4f9c;
  // 위 두 줄(j = 0, 1 -> v < 0.5)은 빨강, 아래 두 줄(j = 2, 3 -> v >= 0.5)은 파랑.
  const grid = Array.from({ length: 16 }, (_, idx) => (Math.floor(idx / 4) < 2 ? red : blue));
  const prints = wallPrints(['vert'], { size: 4, repeatM: 4, colors: { vert: grid } });
  const texels = prints.layer(0), topSample = new Float32Array(3), bottomSample = new Float32Array(3);
  sampleWallLinear(texels, 4, .5, .125, topSample);
  sampleWallLinear(texels, 4, .5, .875, bottomSample);
  assert.ok(topSample[0] > topSample[2] * 3, 'v = 0.125 는 빨강(위쪽)');
  assert.ok(bottomSample[2] > bottomSample[0] * 3, 'v = 0.875 는 파랑(아래쪽)');

  // 수직 벽(y1=6 위쪽에 v=0, y0=0 아래쪽에 v=1):
  // 모든 화소를 투영·선형광 쌍선형 보간(RepeatWrapping, flipY = false)의 독립 수식과 비교하고, 위아래 순색 안쪽을 강제한다.
  const picture = solidPicture();
  const mesh = fakeWallMesh({ x0: 0, x1: 6, y0: 0, y1: 6, u0: 0, u1: 1, v0: 0, v1: 1 });
  runAll(layFaces(picture, mesh, mesh.geometry, [0, 0], prints));
  const pixels = [...pixelMap(picture).values()];
  assert.ok(pixels.length > 0);
  const toLinear = byte => {
    const c = byte / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  };
  const toSrgb = value => (value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055);
  const redLin = [toLinear((red >> 16) & 255), toLinear((red >> 8) & 255), toLinear(red & 255)];
  const blueLin = [toLinear((blue >> 16) & 255), toLinear((blue >> 8) & 255), toLinear(blue & 255)];
  const redInk = inkFor([0xc8 / 255, 0x26 / 255, 0x2e / 255]).ink;
  const blueInk = inkFor([0x2a / 255, 0x4f / 255, 0x9c / 255]).ink;
  assert.notEqual(redInk, blueInk);
  const topY = -6 * rise / step, bottomY = 0;
  let pureTop = 0, pureBottom = 0, wrapped = 0;
  for (const p of pixels) {
    const v = (p.row + .5 - topY) / (bottomY - topY);
    const fy = v * 4 - .5;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    const y0 = ((iy % 4) + 4) % 4;
    const y1 = (y0 + 1) % 4;
    const c0 = y0 < 2 ? redLin : blueLin;
    const c1 = y1 < 2 ? redLin : blueLin;
    const expected = inkFor([
      toSrgb(c0[0] * (1 - ty) + c1[0] * ty),
      toSrgb(c0[1] * (1 - ty) + c1[1] * ty),
      toSrgb(c0[2] * (1 - ty) + c1[2] * ty),
    ]);
    assert.equal(p.ink, expected.ink, `row ${p.row} col ${p.col} (v=${v.toFixed(4)}) 잉크`);
    if (v >= .125 && v <= .375) {
      assert.equal(p.ink, redInk, `위쪽 순색 구간 row ${p.row} col ${p.col}은 빨강 잉크`);
      pureTop++;
    } else if (v >= .625 && v <= .875) {
      assert.equal(p.ink, blueInk, `아래쪽 순색 구간 row ${p.row} col ${p.col}은 파랑 잉크`);
      pureBottom++;
    } else if (v < .125 || v > .875) {
      wrapped++;
    }
  }
  assert.ok(pureTop >= 40 && pureBottom >= 40 && wrapped >= 20, `순색 위(${pureTop})·아래(${pureBottom})와 반복 경계(${wrapped}) 화소가 충분하다`);
});

test('색 단위는 0xRRGGBB(sRGB)를 선형광으로 풀어 보간하고 꼭짓점 색을 곱한 뒤 sRGB와 2D 잉크로 맞춘다', () => {
  // 1. 채널 자리(R, G, B)와 sRGB <-> 선형광 변환 정확도.
  const prints = wallPrints(['rgb', 'bw'], {
    size: 2,
    repeatM: 4,
    colors: {
      rgb: [0xff0000, 0x00ff00, 0x0000ff, 0x808080],
      bw: [0x000000, 0xffffff, 0x000000, 0xffffff],
    },
  });
  const out = new Float32Array(3);
  sampleWallLinear(prints.layer(0), 2, .25, .25, out);
  assert.deepEqual([...out].map(v => Math.round(v * 1000) / 1000), [1, 0, 0]);
  sampleWallLinear(prints.layer(0), 2, .75, .25, out);
  assert.deepEqual([...out].map(v => Math.round(v * 1000) / 1000), [0, 1, 0]);
  sampleWallLinear(prints.layer(0), 2, .25, .75, out);
  assert.deepEqual([...out].map(v => Math.round(v * 1000) / 1000), [0, 0, 1]);
  sampleWallLinear(prints.layer(0), 2, .75, .75, out);
  const midLinear = srgbByteToLinear(0x80);
  assert.ok(midLinear > .21 && midLinear < .22, 'sRGB 128은 선형광 약 0.216');
  assert.ok(Math.abs(out[0] - midLinear) < 1e-6);
  assert.ok(Math.abs(linearToSrgb(midLinear) - 0x80 / 255) < 1e-4);

  // 2. 검정(0)과 흰색(1)의 50:50 보간은 선형광 0.5 -> sRGB 약 0.735(감마 공간 평균 0.5와 다르다).
  sampleWallLinear(prints.layer(1), 2, .5, .25, out);
  assert.ok(Math.abs(out[0] - .5) < 1e-6);
  const halfSrgb = linearToSrgb(out[0]);
  assert.ok(Math.abs(halfSrgb - .73535) < 1e-3, `선형광 0.5 -> sRGB ${halfSrgb}`);

  // 3. 흰 무늬에 선형 꼭짓점 색을 곱한 결과가 2D inkFor와 맞는다.
  const white = wallPrints(['w'], { size: 2, repeatM: 4, colors: { w: [0xffffff, 0xffffff, 0xffffff, 0xffffff] } });
  const tintLinear = [.6, .12, .05];
  const picture = solidPicture();
  const mesh = fakeWallMesh({ x0: 0, x1: 4, y0: 0, y1: 4, color: tintLinear });
  runAll(layFaces(picture, mesh, mesh.geometry, [0, 0], white));
  const want = inkFor(tintLinear.map(linearToSrgb));
  const pixels = [...pixelMap(picture).values()];
  assert.ok(pixels.length > 50);
  for (const p of pixels) assert.equal(p.ink, want.ink);
});

test('두 세모 이음매는 빈틈 없이 이어지고 대각선 방향을 바꿔도 같은 무늬를 그린다', () => {
  // 왼쪽 절반 노랑, 오른쪽 절반 초록인 4x4 무늬.
  const half = Array.from({ length: 16 }, (_, idx) => (idx % 4 < 2 ? 0xd8a52c : 0x2f6b5a));
  const prints = wallPrints(['half'], { size: 4, repeatM: 4, colors: { half } });
  const picA = solidPicture(), picB = solidPicture();
  const meshA = fakeWallMesh({ x0: 0, x1: 6, y0: 0, y1: 6, flipDiag: false });
  const meshB = fakeWallMesh({ x0: 0, x1: 6, y0: 0, y1: 6, flipDiag: true });
  runAll(layFaces(picA, meshA, meshA.geometry, [0, 0], prints));
  runAll(layFaces(picB, meshB, meshB.geometry, [0, 0], prints));
  const mapA = pixelMap(picA), mapB = pixelMap(picB);
  assert.equal(mapA.size, mapB.size);
  assert.ok(mapA.size > 100);
  const cols = [...mapA.values()].map(p => p.col), rows = [...mapA.values()].map(p => p.row);
  const [minCol, maxCol, minRow, maxRow] = [Math.min(...cols), Math.max(...cols), Math.min(...rows), Math.max(...rows)];
  // 사각형 안쪽 화소는 대각선 이음매를 포함해 하나도 비지 않고, 두 대각선 분할이 같은 잉크와 명암을 낸다.
  for (let r = minRow + 1; r < maxRow; r++) for (let c = minCol + 1; c < maxCol; c++) {
    const key = c + ',' + r, pa = mapA.get(key), pb = mapB.get(key);
    assert.ok(pa && pb, `이음매 화소 누락: ${key}`);
    assert.equal(pa.ink, pb.ink, `대각선 차이 잉크: ${key}`);
    assert.ok(Math.abs(pa.tone - pb.tone) < .1, `대각선 차이 명암: ${key}`);
  }
});

test('밤 창문과 slot/uv 없는 지붕·간판·가느다란 면은 기존 동작을 보존한다', () => {
  const prints = wallPrints(['wall'], { size: 2, repeatM: 4, colors: { wall: [0xc8262e, 0xc8262e, 0xc8262e, 0xc8262e] } });

  // 1. 밤 창문(finish.z > 0.17): 해 진 뒤 lamplight와 tone 9로 빛난다.
  const winPic = solidPicture();
  const winMesh = fakeWallMesh({ x0: 0, x1: 3, y0: 0, y1: 3, withUv: false, withSlot: false, color: [.1, .15, .2], finishZ: .5 });
  runAll(layFaces(winPic, winMesh, winMesh.geometry, [0, 0], prints));
  const winPixels = [...pixelMap(winPic).values()];
  assert.ok(winPixels.length > 20);
  assert.ok(winPixels.every(p => p.glow === glows.window));
  const dayDrawn = [], duskDrawn = [];
  const makeSheet = (dusk, out) => ({ metres: step, dusk, project: (x, z, y) => [x / step, (z - y * rise) / step], put: (x, y, at, color, tone) => out.push({ x, y, at, color, tone }) });
  for (const page of winPic.pages()) {
    drawSolid(makeSheet(false, dayDrawn), page);
    drawSolid(makeSheet(true, duskDrawn), page);
  }
  assert.ok(duskDrawn.length > 20);
  assert.ok(duskDrawn.every(p => p.color === lamplight && p.tone === 9));
  assert.ok(dayDrawn.every(p => p.color !== lamplight));

  // 2. 유효하지 않은 UV(NaN)나 범위 밖 slot, slot 없는 지붕은 단색 기존 경로로 안전하게 그려진다.
  const badUvMesh = fakeWallMesh({ x0: 0, x1: 3, y0: 0, y1: 3, u0: Number.NaN, color: [.2, .4, .8] });
  const badSlotMesh = fakeWallMesh({ x0: 0, x1: 3, y0: 0, y1: 3, slot: 99, color: [.2, .4, .8] });
  const noSlotMesh = fakeWallMesh({ x0: 0, x1: 3, y0: 0, y1: 3, withSlot: false, color: [.2, .4, .8] });
  for (const mesh of [badUvMesh, badSlotMesh, noSlotMesh]) {
    const pic = solidPicture();
    runAll(layFaces(pic, mesh, mesh.geometry, [0, 0], prints));
    const px = [...pixelMap(pic).values()];
    assert.ok(px.length > 20);
    const inks = new Set(px.map(p => p.ink));
    assert.equal(inks.size, 1, '단색 기존 경로는 한 가지 잉크만 쓴다');
  }

  // 3. 가느다란 면(sliver)은 기존 선분 그리기 경로로 그려진다.
  const sliverPic = solidPicture();
  const sliverMesh = fakeWallMesh({ x0: 0, x1: .05, y0: 0, y1: 6, color: [.8, .8, .8] });
  runAll(layFaces(sliverPic, sliverMesh, sliverMesh.geometry, [0, 0], prints));
  assert.ok(pixelMap(sliverPic).size >= 5, '가느다란 면도 끊기지 않고 그려진다');
});

test('그림판은 가장 가까운 0.3m에 한 번 칠하고 모든 확대 단계와 깊이 가림을 공유하며 wall-inks 24종을 읽는다', () => {
  const nearPrint = wallPrints(['near', 'far'], {
    size: 2,
    repeatM: 4,
    colors: {
      near: [0xc8262e, 0xc8262e, 0xc8262e, 0xc8262e],
      far: [0x2a4f9c, 0x2a4f9c, 0x2a4f9c, 0x2a4f9c],
    },
  });
  const picture = solidPicture();
  // 같은 화면 위치에 놓이지만 앞(y=12)과 뒤(y=3)인 두 수평 벽.
  const quad = (y, slot) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, y, y * rise,
      6, y, y * rise,
      6, y, 6 + y * rise,
      0, y, 6 + y * rise,
    ], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    g.setAttribute('slot', new THREE.Float32BufferAttribute([slot, 0, 0, 0, slot, 0, 0, 0, slot, 0, 0, 0, slot, 0, 0, 0], 4));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    mesh.updateMatrixWorld(true);
    return mesh;
  };
  const nearMesh = quad(12, 0), farMesh = quad(3, 1);
  runAll(layFaces(picture, nearMesh, nearMesh.geometry, [0, 0], nearPrint));
  runAll(layFaces(picture, farMesh, farMesh.geometry, [0, 0], nearPrint));
  const pages = picture.pages();
  const nearInk = inkFor([0xc8 / 255, 0x26 / 255, 0x2e / 255]).ink;
  assert.ok(pages.length > 0);
  for (const page of pages) {
    assert.ok(page.at.every(y => Math.abs(y - 12) < 1e-3), '앞선 면의 깊이만 남는다');
    assert.ok(page.inks.every(value => value === nearInk), '앞선 면의 무늬만 남는다');
  }
  // 0.3m에 한 번 그린 페이지를 모든 확대 단계(steps)에 공유해 그린다.
  for (const metres of steps) {
    let count = 0;
    const sheet = { metres, dusk: false, project: (x, z, y) => [x / metres, (z - y * rise) / metres], put: () => { count++; } };
    for (const page of pages) drawSolid(sheet, page);
    assert.ok(count > 0, `확대 단계 ${metres}m 공유 그리기`);
  }

  // 실제 wall-inks.json 24종 마감 적재 확인.
  assert.equal(wallPatterns.size, 16);
  assert.equal(wallPatterns.repeatM, 4);
  assert.equal(wallPatterns.layers.length, KINDS.length);
  for (let i = 0; i < KINDS.length; i++) {
    const texels = wallPatterns.layer(i);
    assert.ok(texels instanceof Float32Array && texels.length === 16 * 16 * 3, KINDS[i].id);
  }
});
