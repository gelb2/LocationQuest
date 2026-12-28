// 정본: [촬영 지점의 모습](../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 경기 광주 세 건물(종합터미널, 참조은병원, GA타워)의 2D 간판이 3D 원본의 글자·색·UV·위치를 공유하고,
// DOM 없는 작업 스레드와 캔버스 미지원 환경에서 각각 올바르게 동작·해제되는지 검증한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { fileFetch } from './file-fetch.js';
import { loadTileIndex } from './mapped/load-tiles.js';
import { tileFrame, tileName, tileOf } from './mapped/tile-index.js';
import { cityReader } from './pixel-real/city-tiles.js';
import { paintStreetLetters, paintUVQuads } from './pixel-real/street-letters.js';
import { streetColors, streetModels } from './pixel-real/street-models.js';
import { GeometryBatch } from './world-real/geometry.js';
import { hospitalMaterials } from './world-real/street-buildings/chamjoeun-hospital.js';
import { face, wallFrame } from './world-real/street-buildings/exterior-geometry.js';
import { gaTowerMaterials } from './world-real/street-buildings/ga-tower-materials.js';
import { streetSigns } from './world-real/street-buildings/street-letters.js';
import { shopSignUV, terminalMaterials } from './world-real/street-buildings/terminal-materials.js';

const hexToRgb = hex => {
  const value = new THREE.Color(hex).getHex(THREE.SRGBColorSpace);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/** 3D와 2D의 캔버스 그리기 호출을 같은 형식으로 기록하는 가짜 2D 컨텍스트. */
function recordingCanvas(log) {
  return class RecordingCanvas {
    constructor(width = 0, height = 0) { this.width = width; this.height = height; }
    getContext() {
      const state = { fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '', globalAlpha: 1, lineWidth: 1 };
      const snap = (op, args) => log.push({ op, width: this.width, height: this.height, ...state, args });
      return new Proxy(state, {
        get(target, prop) {
          if (prop in target) return target[prop];
          if (prop === 'getImageData') return () => ({ width: this.width, height: this.height, data: new Uint8ClampedArray(this.width * this.height * 4) });
          return (...args) => { snap(String(prop), args); };
        },
        set(target, prop, value) { target[prop] = value; return true; },
      });
    }
  };
}

/** DOM 없이 OffscreenCanvas 역할을 하는 순수 JS 래스터 캔버스. 생성된 인스턴스의 해제를 함께 추적한다. */
function makeRasterCanvas(created = []) {
  return class RasterCanvas {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      created.push(this);
    }
    getContext() {
      const { width, height } = this;
      const data = new Uint8ClampedArray(width * height * 4);
      let path;
      const blend = (x, y, rgb, alpha) => {
        if (x < 0 || x >= width || y < 0 || y >= height || alpha <= 0) return;
        const at = (y * width + x) * 4;
        const dstA = data[at + 3] / 255, outA = alpha + dstA * (1 - alpha);
        if (outA <= 0) return;
        for (let c = 0; c < 3; c++) data[at + c] = Math.round((rgb[c] * alpha + data[at + c] * dstA * (1 - alpha)) / outA);
        data[at + 3] = Math.round(outA * 255);
      };
      const ctx = {
        fillStyle: '#000000',
        strokeStyle: '#000000',
        font: '700 40px sans-serif',
        textAlign: 'left',
        textBaseline: 'middle',
        globalAlpha: 1,
        lineWidth: 1,
        fillRect(x, y, w, h) {
          const rgb = hexToRgb(ctx.fillStyle), alpha = ctx.globalAlpha ?? 1;
          const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(width, Math.ceil(x + w));
          const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(height, Math.ceil(y + h));
          for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) blend(px, py, rgb, alpha);
        },
        fillText(text, x, y, maxWidth) {
          const size = Number(String(ctx.font).match(/(\d+(?:\.\d+)?)px/)?.[1] ?? 40);
          const span = Math.min(maxWidth ?? width * .8, Math.max(size * .7, String(text).length * size * .6));
          const tall = size * .75;
          const left = ctx.textAlign === 'center' ? x - span / 2 : x;
          ctx.fillRect(left, y - tall / 2, span, tall);
        },
        beginPath() { path = undefined; },
        ellipse(cx, cy, rx, ry) { path = { kind: 'ellipse', cx, cy, rx, ry }; },
        arc(cx, cy, r) { path = { kind: 'arc', cx, cy, r }; },
        stroke() {
          if (path?.kind !== 'ellipse') return;
          const rgb = hexToRgb(ctx.strokeStyle), alpha = ctx.globalAlpha ?? 1;
          const { cx, cy, rx, ry } = path, band = (ctx.lineWidth || 1) / Math.min(rx, ry);
          const x0 = Math.max(0, Math.floor(cx - rx - ctx.lineWidth)), x1 = Math.min(width, Math.ceil(cx + rx + ctx.lineWidth));
          const y0 = Math.max(0, Math.floor(cy - ry - ctx.lineWidth)), y1 = Math.min(height, Math.ceil(cy + ry + ctx.lineWidth));
          for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
            const norm = ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2;
            if (Math.abs(norm - 1) <= band) blend(px, py, rgb, alpha);
          }
        },
        fill() {
          if (path?.kind !== 'arc') return;
          const rgb = hexToRgb(ctx.fillStyle), alpha = ctx.globalAlpha ?? 1;
          const { cx, cy, r } = path;
          const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(width, Math.ceil(cx + r));
          const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(height, Math.ceil(cy + r));
          for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
            if ((px - cx) ** 2 + (py - cy) ** 2 <= r * r) blend(px, py, rgb, alpha);
          }
        },
        getImageData: () => ({ width, height, data }),
      };
      return ctx;
    }
  };
}

function distinctColors(geometry) {
  const color = geometry.attributes.color;
  const set = new Set();
  if (!color) return set;
  for (let i = 0; i < color.count; i++) {
    set.add(`${color.getX(i).toFixed(2)},${color.getY(i).toFixed(2)},${color.getZ(i).toFixed(2)}`);
  }
  return set;
}

function disposeGroup(group) {
  const shapes = new Set();
  group.traverse(({ geometry }) => { if (geometry) shapes.add(geometry); });
  group.clear();
  for (const geometry of shapes) geometry.dispose();
}

test('3D 간판 재질과 2D 간판 정의의 키·글자·색·그리기 호출이 누락·중복 없이 일치한다', t => {
  const prevDoc = globalThis.document;
  t.after(() => { globalThis.document = prevDoc; });

  const by3D = {};
  const map = new THREE.Texture(), normalMap = new THREE.Texture();
  const builders = [
    ['hospital', () => hospitalMaterials({ map, normalMap })],
    ['gaTower', () => gaTowerMaterials({ map, normalMap })],
    ['terminal', () => terminalMaterials({ concrete: map })],
  ];

  assert.deepEqual(Object.keys(streetSigns).sort(), ['gaTower', 'hospital', 'terminal']);

  for (const [name, build] of builders) {
    const logs = [];
    globalThis.document = {
      createElement() {
        const log = [];
        logs.push(log);
        const Canvas = recordingCanvas(log);
        return new Canvas();
      },
    };
    const made = build();
    const canvasKeys = Object.entries(made).filter(([, material]) => material.map?.isCanvasTexture).map(([key]) => key);
    assert.deepEqual(Object.keys(streetSigns[name]).sort(), [...canvasKeys].sort(), `${name} 간판 키 누락/중복 없음`);
    assert.equal(logs.length, canvasKeys.length, `${name} 3D 캔버스 생성 수 일치`);
    by3D[name] = Object.fromEntries(canvasKeys.map((key, index) => [key, logs[index]]));
  }

  // DOM을 완전히 제거한 상태에서 2D 공유 그리기 함수가 3D와 동일한 호출을 내는지 검증한다.
  globalThis.document = undefined;
  const allTexts = new Set();
  for (const [name, signs] of Object.entries(streetSigns)) {
    for (const [key, sign] of Object.entries(signs)) {
      assert.equal(streetColors[name][key], sign.background, `${name}.${key} 바탕색은 단일 정의를 공유한다`);
      const log2D = [];
      const Canvas = recordingCanvas(log2D);
      const canvas = new Canvas(sign.width, sign.height);
      sign.draw(canvas.getContext('2d'), sign.width, sign.height);
      assert.deepEqual(log2D, by3D[name][key], `${name}.${key} 2D·3D 그리기 호출 완전 일치`);
      for (const entry of log2D) if (entry.op === 'fillText') allTexts.add(entry.args[0]);
    }
  }

  // 광주 세 건물 간판과 누락됐던 터미널 상가·GA타워 병원·매장 글자가 모두 포함됐는지 확인한다.
  for (const label of [
    '참조은병원', '+',
    'OLIVE', 'YOUNG',
    '소리숲 이비인후과', '오라클피부과의원', '365매일 한방병원', '경희체화담한의원',
    '광주시원비뇨의학과', '미켈란젤로병원', '톤즈의원 피부과', '광주웰니스내과의원',
    'ASHLEY QUEENS 2F', '블리비의원',
    'emart', '이프라자', 'e', '7-ELEVEN', '신한은행', 'COMPOSE COFFEE',
  ]) {
    assert.ok(allTexts.has(label), `간판 글자 '${label}' 포함`);
  }
});

test('paintUVQuads는 plain UV와 아틀라스 UV의 좌우·상하 방향과 경계 상자를 3D와 동일하게 보존한다', () => {
  // 4사분면 색이 다른 테스트 이미지: 좌상(빨강), 우상(초록), 좌하(파랑), 우하(노랑)
  const width = 40, height = 40, data = new Uint8ClampedArray(width * height * 4);
  const quadColor = (x, y) => y < height / 2 ? (x < width / 2 ? '#e02020' : '#20c020') : (x < width / 2 ? '#2040e0' : '#e0d020');
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    data.set([...hexToRgb(quadColor(x, y)), 255], (y * width + x) * 4);
  }
  const picture = { width, height, data };

  // face()의 기본 plain UV: from(x=0)이 u=1(오른쪽), to(x=6)이 u=0(왼쪽), top(y=6)이 v=1(위), bottom(y=0)이 v=0(아래).
  const wall = wallFrame([0, 0], [6, 0]);
  const batch = new GeometryBatch();
  face(batch, wall, 0, 6, 0, 6, 0);
  const source = batch.mesh(new THREE.MeshBasicMaterial()).geometry;
  const painted = paintUVQuads(source, picture);
  assert.ok(painted);

  const wantedBox = new THREE.Box3().setFromBufferAttribute(source.attributes.position);
  const gotBox = new THREE.Box3().setFromBufferAttribute(painted.attributes.position);
  for (const end of ['min', 'max']) assert.ok(gotBox[end].distanceTo(wantedBox[end]) < 1e-5);

  const { position, color } = painted.attributes;
  const expectLinear = hex => new THREE.Color(hex);
  const near = (r, g, b, target) => Math.abs(r - target.r) < .02 && Math.abs(g - target.g) < .02 && Math.abs(b - target.b) < .02;
  let checked = 0;
  for (let at = 0; at < position.count; at += 6) {
    const cx = (position.getX(at) + position.getX(at + 2)) / 2;
    const cy = (position.getY(at) + position.getY(at + 2)) / 2;
    if (Math.abs(cx - 3) < .5 || Math.abs(cy - 3) < .5) continue;
    // from(cx < 3) = u > 0.5 (이미지 오른쪽), to(cx > 3) = u < 0.5 (이미지 왼쪽)
    const hex = cy > 3 ? (cx > 3 ? '#e02020' : '#20c020') : (cx > 3 ? '#2040e0' : '#e0d020');
    assert.ok(near(color.getX(at), color.getY(at), color.getZ(at), expectLinear(hex)), `cell (${cx},${cy}) -> ${hex}`);
    checked++;
  }
  assert.ok(checked > 20);
  source.dispose();
  painted.dispose();

  // shopSignUV 4개 행이 각 행의 색만 정확히 샘플링하는지 확인한다.
  const rows = ['#c02020', '#20a040', '#2050c0', '#d0a020'];
  const atlasH = 64 * rows.length, atlasData = new Uint8ClampedArray(64 * atlasH * 4);
  rows.forEach((hex, index) => {
    const rgb = hexToRgb(hex);
    for (let y = index * 64; y < (index + 1) * 64; y++) for (let x = 0; x < 64; x++) {
      atlasData.set([...rgb, 255], (y * 64 + x) * 4);
    }
  });
  const atlas = { width: 64, height: atlasH, data: atlasData };
  rows.forEach((hex, index) => {
    const rowBatch = new GeometryBatch();
    face(rowBatch, wall, 0, 3, 0, .6, 0, shopSignUV(index));
    const rowGeom = rowBatch.mesh(new THREE.MeshBasicMaterial()).geometry;
    const rowPainted = paintUVQuads(rowGeom, atlas);
    assert.ok(rowPainted);
    const target = expectLinear(hex);
    const c = rowPainted.attributes.color;
    for (let i = 0; i < c.count; i++) assert.ok(near(c.getX(i), c.getY(i), c.getZ(i), target), `shopSignUV(${index})`);
    rowGeom.dispose();
    rowPainted.dispose();
  });
});

test('광주 실제 조각에서 DOM 없이 OffscreenCanvas로 모든 간판을 그리고, 미지원 시 기존 바탕과 도형을 유지한다', async t => {
  const prevDoc = globalThis.document;
  t.after(() => { globalThis.document = prevDoc; });
  globalThis.document = undefined;

  const root = new URL('../public/', import.meta.url).href;
  const whole = await loadTileIndex(root, { fetcher: fileFetch });
  const targetIds = new Map([
    ['osm/way/750882342:0', 'hospital'],
    ['osm/way/1574990981:0', 'gaTower'],
    ['osm/way/280058713:0', 'terminal'],
  ]);
  const found = new Map();

  for (const region of Object.keys(whole.regions)) {
    const own = tileFrame(whole, region), [col, row] = tileOf(own.at(0, 0));
    const reader = cityReader({ base: root, index: whole, frame: own, fetcher: fileFetch });
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      const id = tileName(col + dc, row + dr);
      if (found.size === targetIds.size || !whole.tiles[id]) continue;
      const { data } = await reader(id);
      for (const model of streetModels(data, undefined)) {
        const name = targetIds.get(model.id);
        if (name && !found.has(name)) found.set(name, { data, id: model.id });
      }
    }
  }
  assert.deepEqual([...found.keys()].sort(), ['gaTower', 'hospital', 'terminal']);

  for (const [name, { data, id }] of found) {
    // 1) Canvas 미지원(undefined)과 2D 컨텍스트 실패(null)에서 기존 바탕과 도형을 유지한다.
    for (const unsupported of [undefined, class NullContextCanvas { getContext() { return null; } }]) {
      const fallbackGroup = new THREE.Group();
      const model = streetModels(data, unsupported).find(item => item.id === id);
      assert.ok(model);
      model.draw(fallbackGroup);
      const byPart = new Map();
      fallbackGroup.traverse(mesh => { if (mesh.isMesh) byPart.set(mesh.material.userData.part, mesh); });
      for (const [key, sign] of Object.entries(streetSigns[name])) {
        const mesh = byPart.get(key);
        assert.ok(mesh, `${name}.${key} 메시 존재`);
        assert.equal(mesh.material.visible, Boolean(sign.background), `${name}.${key} 미지원 시 가시성 유지`);
        assert.equal(mesh.geometry.attributes.color, undefined, `${name}.${key} 미지원 시 원본 도형 유지`);
      }
      disposeGroup(fallbackGroup);
    }

    // 2) DOM 없이 OffscreenCanvas로 모든 간판을 그리고 원본 geometry와 캔버스를 해제한다.
    const createdCanvases = [];
    const RasterCanvas = makeRasterCanvas(createdCanvases);
    const baseGroup = new THREE.Group();
    streetModels(data, undefined).find(item => item.id === id).draw(baseGroup);
    const disposed = new Map();
    const originalBoxes = new Map();
    baseGroup.traverse(mesh => {
      if (!mesh.isMesh) return;
      const part = mesh.material.userData.part;
      if (!streetSigns[name][part]) return;
      disposed.set(part, 0);
      originalBoxes.set(part, new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position));
      mesh.geometry.addEventListener('dispose', () => disposed.set(part, disposed.get(part) + 1));
    });

    paintStreetLetters(baseGroup, name, RasterCanvas);

    const paintedByPart = new Map();
    baseGroup.traverse(mesh => {
      if (!mesh.isMesh) return;
      const part = mesh.userData.part ?? mesh.material.userData.part;
      if (streetSigns[name][part]) paintedByPart.set(part, mesh);
    });

    for (const key of Object.keys(streetSigns[name])) {
      const mesh = paintedByPart.get(key);
      assert.ok(mesh, `${name}.${key} 간판 메시 존재`);
      assert.equal(mesh.material.visible, true, `${name}.${key} 간판 표시`);
      assert.ok(mesh.geometry.attributes.color, `${name}.${key} 꼭짓점 색 생성`);
      assert.ok(distinctColors(mesh.geometry).size >= 2, `${name}.${key} 바탕과 글자/도형 색 구분`);
      assert.equal(disposed.get(key), 1, `${name}.${key} 교체 전 원본 도형 1회 해제`);
      const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
      const orig = originalBoxes.get(key);
      // 투명 여백이 있는 alphaTest 간판(shopName)은 원본 경계 상자 안에 놓이고, 불투명 간판은 경계가 일치한다.
      if (key === 'shopName') {
        assert.ok(orig.clone().expandByScalar(1e-4).containsBox(box), `${name}.${key} 경계 포함`);
      } else {
        for (const end of ['min', 'max']) assert.ok(box[end].distanceTo(orig[end]) < 1e-4, `${name}.${key} 경계 일치`);
      }
    }

    assert.equal(createdCanvases.length, Object.keys(streetSigns[name]).length, `${name} 캔버스 1회씩 생성`);
    for (const canvas of createdCanvases) assert.deepEqual([canvas.width, canvas.height], [0, 0], `${name} 캔버스 메모리 해제`);
    disposeGroup(baseGroup);
  }
});
