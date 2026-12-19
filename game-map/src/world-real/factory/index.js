// 서울 건물 제작기 · 재질과 부품의 공개 함수(설계 1.8). 지도, 편집기, 제작기, 전용 모형이 같은 함수를 부른다.
import * as THREE from 'three';
import { Parts } from '../parts.js';
import { chiseled, lofted, turnedProfile } from '../mesh-utils.js';
import { envelope, faces, flat, grid, offset, panel, tower } from '../jongno/facade-kit.js';

import { Soup, mergeParts } from './soup.js';
import { KINDS, layerOf } from './texture-synth.js';
import { buildLibrary, sharpen } from './material-library.js';
import { exteriorOf, presetIndex, roofShape, windows, wearOf } from './exterior.js';
import { models } from './models/index.js';
import ops from './ops.json' with { type: 'json' };

export { ops, buildLibrary, exteriorOf, presetIndex, roofShape, wearOf, windows };
export { paletteOf, skinOf, styleOf, presets, finishes } from './exterior.js';

let shared;
/** 모든 건물이 함께 쓰는 마감 배열 재질 하나. 처음 부를 때 한 번 만든다. */
export function facadeLibrary(options) {
  if (shared) return shared;
  // 브라우저에서는 32px 무늬로 바로 열고 본래 크기는 작업자가 그려 넣는다. Node(시험, 제작기)는 한 번에 그린다.
  const later = typeof Worker === 'function' && typeof document !== 'undefined';
  shared = buildLibrary(later ? { ...options, size: 32 } : options);
  if (later) sharpen(shared, options?.size);
  return shared;
}
export function facadeMaterial(options) { return facadeLibrary(options).material; }

const ringOf = (context, ref) => { const outline = context.outlines[ref?.outline ?? 0]; return ref?.inset ? offset(outline, ref.inset) : outline; };
const edgeOf = (context, op) => { const list = faces(context.outlines[op.ring?.outline ?? 0]); return op.face === 'front' || op.face == null ? list.reduce((b, e) => e.length > b.length ? e : b, list[0]) : list[op.face]; };

/**
 * 부품 모형 JSON(설계 1.7)을 지오메트리로. context = { outlines: [[[x,z]...]], lib?: 마감 라이브러리, fine?: false면 멀리서 보는 모형 }.
 * 돌려주는 값: { parts: Parts 지오메트리(재질 하나), wall: 마감 배열의 벽 지오메트리, triangles, trees: 지도의 나무 모형(makeTrees)으로 그릴 줄 }. ops 4000개, 삼각형 60000개를 넘으면 던진다.
 */
export function partsModel(json, context) {
  if (json.v !== 1) throw new Error('v는 1이어야 한다');
  if ((json.ops?.length ?? 0) > ops.limits.ops) throw new Error('ops가 ' + ops.limits.ops + '개를 넘는다');
  const lib = context.lib ?? facadeLibrary(), tiles = lib.tileSize.map(v => [v.x, v.y]), parts = new Parts(), wall = new Soup(tiles), trees = [];
  const run = (op, shift = [0, 0, 0]) => {
    switch (op.op) {
      case 'wall': {
        const ring = ringOf(context, op.ring), layer = layerOf[op.finish ?? 'stucco'], w = wearOf({ year: context.year, use: context.use, kind: op.finish ?? 'stucco' });
        const tint = lib.tintFor(op.finish ?? 'stucco', op.color ?? '#cfcfcf', .3, 7);
        for (const e of faces(ring)) wall.poly([[e.a[0], op.y0, e.a[1]], [e.b[0], op.y0, e.b[1]], [e.b[0], op.y1, e.b[1]], [e.a[0], op.y1, e.a[1]]], { layer, tint, wear: w.wear, dirt: w.dirt, hint: [e.nx, 0, e.nz], off: [-(e.a[0] * e.nz - e.a[1] * e.nx), 0], part: 'wall' });
        break;
      }
      case 'envelope': envelope(parts, { ring: ringOf(context, op.ring) }, flat(op.y0), flat(op.y1), op.wall, op.roof ?? null, { stone: { rough: .86 }, metal: { rough: .42, metal: .55 }, glass: { rough: .12, metal: .55, glow: .35 } }[op.finish ?? 'stone']); break;
      case 'tower': tower(parts, ringOf(context, op.ring), op.y0, op.y1, { glassColor: op.glass, frame: op.frame, bay: op.bay, storey: op.storey }); break;
      case 'grid': grid(parts, edgeOf(context, op), op.y0, op.y1, op.bay, op.storey, op.color, { depth: op.depth }); break;
      case 'panel': panel(parts, edgeOf(context, op), op.along, op.y, op.width, op.height, op.color, { stone: { rough: .86 }, metal: { rough: .42, metal: .55 } }[op.finish ?? 'stone'], { depth: op.depth }); break;
      case 'loft': { const curve = new THREE.CatmullRomCurve3(op.path.map(p => new THREE.Vector3(...p))); parts.add(lofted(curve, op.radius), undefined, op.color); break; }
      case 'turn': parts.add(turnedProfile(op.profile, op.sides ?? 24), op.at, op.color); break;
      case 'stone': parts.add(chiseled(...op.size, op.seed ?? 1), op.at, op.color); break;
      case 'bevel': parts.box(op.size, op.at.map((v, i) => v + shift[i]), op.color, { soft: Math.max(.008, op.soft ?? .008), turn: op.turn ? [0, op.turn, 0] : undefined, ...op.finish }); break;
      case 'rod': parts.bar(op.from.map((v, i) => v + shift[i]), op.to.map((v, i) => v + shift[i]), op.radius, op.color); break;
      case 'ball': parts.ball(op.size, op.at.map((v, i) => v + shift[i]), op.color); break;
      case 'skin': parts.skin(op.grid, op.color); break;
      case 'repeat': {
        const inner = json.ops[op.op], e = edgeOf(context, op), count = Math.min(ops.limits.repeat, Math.floor((op.to - op.from) / op.step) + 1);
        for (let k = 0; k < count; k++) { const u = op.from + k * op.step; run(inner, [e.a[0] + e.tx * u, 0, e.a[1] + e.tz * u]); }
        break;
      }
      case 'module':
        if (!Object.hasOwn(models, op.id)) throw new Error('모르는 전용 모형: ' + op.id);
        models[op.id](lib, { at: op.at.map((v, i) => v + shift[i]), turn: op.turn ?? 0, args: op.args, building: { ring: context.outlines[0], holes: context.holes ?? [], height: context.heightM, floors: context.floors ?? Math.max(1, Math.round((context.heightM ?? 3.2) / 3.4)), year: context.year }, fine: context.fine !== false, wall, parts, trees });
        break;
      case 'roof': case 'entrance': case 'rooftop': case 'plate': break; // 건물 조립(parts-mesh.js)이 그린다.
      default: throw new Error('모르는 op: ' + op.op);
    }
  };
  for (const op of json.ops) if (!op.hidden) run(op);
  const geometry = parts.index.length ? parts.build() : undefined, wallGeometry = wall.geometry('wall');
  const triangles = (geometry?.index.count ?? 0) / 3 + wall.count;
  if (triangles > ops.limits.triangles) throw new Error(`삼각형 ${triangles}개가 한도 ${ops.limits.triangles}개를 넘는다`);
  return { parts: geometry, wall: wallGeometry, triangles, trees };
}

export { Soup, mergeParts, KINDS, layerOf };
export const windowKind = id => windows.find(w => w.id === id) ?? windows[1];
