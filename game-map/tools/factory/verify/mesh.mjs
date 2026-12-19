// 완성된 메시를 꺼낸다(설계 8.1). 브라우저 없이 지도의 생성 함수를 불러 건물 하나의 부위별 면을 모은다.
//   일반 건물과 편집기 설정: materials의 buildParts(부품 메쉬 조립)를 건물 하나로. 면마다 부위 이름이 붙은 채 모은다.
//   코드 모형: 등록표(building-use.js의 modelRegistry)에 올라 있는 draw(parts, shells, ground).
//   부품 모형: partsModel(json, context).
import * as THREE from 'three';
import { FACTORY_DIR, SETTINGS_DIR, USE_DIR, GAME_MAP, load } from './paths.mjs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { distToSegment } from './geom.mjs';

let kit;
/** 모듈을 한 번만 불러오고 Soup의 poly에 부위 기록기를 건다. materials의 코드는 고치지 않는다. */
export async function useKit() {
  if (kit) return kit;
  const [soup, library, parts, spec, factory, checks, assemble, settings, use, partsJs] = await Promise.all([
    load(FACTORY_DIR, 'soup.js'), load(FACTORY_DIR, 'material-library.js'), load(FACTORY_DIR, 'parts-mesh.js'), load(FACTORY_DIR, 'spec-from-record.js'),
    load(FACTORY_DIR, 'index.js'), load(FACTORY_DIR, 'checks.js'), load(FACTORY_DIR, 'assemble.js'),
    load(SETTINGS_DIR, 'building-settings.js'), load(USE_DIR, 'building-use.js'), load(USE_DIR, 'parts.js'),
  ]);
  const record = { on: false, polys: [] };
  const original = soup.Soup.prototype.poly;
  soup.Soup.prototype.poly = function (points, options = {}) {
    if (record.on) record.polys.push({ part: options.part ?? 'body', layer: options.layer ?? 0, pts: points.map(p => [p[0], p[1], p[2]]), tint: options.tint, hint: options.hint });
    return original.call(this, points, options);
  };
  kit = { THREE, record, lib: library.buildLibrary({ size: 64 }), kinds: (await load(FACTORY_DIR, 'texture-synth.js')).KINDS, buildParts: parts.buildParts, specFromRecord: spec.specFromRecord, inspectBuilding: checks.inspectBuilding,
    applyBuildingSettings: settings.applyBuildingSettings, modelRegistry: use.modelRegistry, Parts: partsJs.Parts, factory, assemble };
  return kit;
}

/** 면 하나의 법선(길이 1)과 넓이. */
export function normalOf(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const s = Math.hypot(nx, ny, nz);
  return { n: s ? [nx / s, ny / s, nz / s] : [0, 0, 0], area: s / 2 };
}

/** Soup.poly처럼 hint(바깥 방향)와 반대로 향한 법선은 뒤집는다. */
function outward(p) {
  if (p.hint && p.n[0] * p.hint[0] + p.n[1] * p.hint[1] + p.n[2] * p.hint[2] < 0) p.n = [-p.n[0], -p.n[1], -p.n[2]];
  return p;
}

/**
 * 일반 건물 하나: item(지도의 건물 값. 설정이 걸려 있음) → { spec, built, polys, error }.
 * polys는 { part, pts }(건물 가운데 기준 좌표에 기단 높이 0)이고, 좌표에 spec.origin을 더하면 조각 좌표다.
 */
export async function meshGeneral(item) {
  const k = await useKit();
  k.record.polys = []; k.record.on = true;
  try {
    const spec = k.specFromRecord(item, k.lib);
    bridgeEntrance(spec, item);
    const built = k.buildParts(spec, k.lib);
    return { spec, built, polys: k.record.polys.map(p => outward({ ...p, ...normalOf(p.pts) })), inspection: k.inspectBuilding(built, spec), error: null };
  } catch (error) {
    return { spec: null, built: null, polys: [], inspection: null, error: String(error?.message ?? error).slice(0, 200) };
  } finally { k.record.on = false; k.record.polys = []; }
}

/**
 * 설정의 입구(item.__entrance의 점)를 materials의 spec 입력(spec.fronts: 문을 내는 벽의 번호)으로 옮긴다. 점에서 가장 가까운 변을 고른다.
 * materials가 설정을 직접 읽게 되면 같은 값을 다시 쓰는 것이 된다.
 */
function bridgeEntrance(spec, item) {
  const e = item.__entrance;
  if (!e) return;
  if (e.type === 'none') { spec.fronts = []; return; }
  if (!e.point) return;
  const p = [e.point[0] - spec.origin[0], e.point[1] - spec.origin[1]], r = spec.ring;
  let best = -1, bestD = Infinity;
  for (let i = 0; i + 1 < r.length; i++) {
    const d = distToSegment(p, [r[i], r[i + 1]]);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best >= 0) spec.fronts = [best];
}

/** 부품 모형: json과 건물 윤곽들 → { parts, wall, triangles } 지오메트리의 면 목록. */
export async function meshParts(json, rings, context = {}) {
  const k = await useKit();
  try {
    const made = k.factory.partsModel(json, { outlines: rings, lib: k.lib, year: context.year, use: context.use });
    return { geometries: [made.parts, made.wall].filter(Boolean), triangles: made.triangles, error: null };
  } catch (error) { return { geometries: [], triangles: 0, error: String(error?.message ?? error).slice(0, 200) }; }
}

/** 코드 모형: 등록표의 draw를 불러 면을 모은다. 등록표에 없으면 null. */
export async function meshCode(key, items, ground = () => 0) {
  const k = await useKit();
  const model = k.modelRegistry.get(key);
  if (!model) return null;
  const parts = new k.Parts(), shells = items.map(item => ({ ring: item.ring, baseY: item.baseY ?? 0, heightM: item.heightM, sourceId: item.sourceId }));
  try {
    const made = model.draw(parts, shells, ground);
    const geometry = (made && made.isBufferGeometry ? made : (parts.index?.length ? parts.build() : null));
    return { geometries: geometry ? [geometry] : [], shells: made?.shells ?? shells, triangles: geometry ? geometry.index.count / 3 : 0, name: model.name ?? key, error: null };
  } catch (error) { return { geometries: [], shells, triangles: 0, name: model.name ?? key, error: String(error?.message ?? error).slice(0, 200) }; }
}

/** 지오메트리 목록 → 면 목록({ pts, n, area }). 인덱스가 없으면 세 점씩. */
export function trianglesOf(geometries) {
  const out = [];
  for (const g of geometries) {
    const p = g.attributes.position, index = g.index?.array ?? [...Array(p.count).keys()];
    for (let t = 0; t + 2 < index.length; t += 3) {
      const pts = [0, 1, 2].map(j => [p.getX(index[t + j]), p.getY(index[t + j]), p.getZ(index[t + j])]);
      out.push({ part: g.userData?.part ?? 'model', pts, ...normalOf(pts) });
    }
  }
  return out;
}
export { pathToFileURL, join, GAME_MAP };
