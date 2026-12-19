// 8.2의 확인. 잰 값(measure.mjs)과 기준값(expected.mjs)을 문턱 파일(thresholds.json)의 값으로 견준다.
import { area, centroidOf, closed, dist, filled, nearestEdge, overlapRatio, ringSegments } from './geom.mjs';

const round = (v, n = 3) => (typeof v === 'number' ? +v.toFixed(n) : v);
const fail = (value, want, extra = {}) => ({ ok: false, value: round(value), want: round(want), ...extra });
const pass = (value, want, extra = {}) => ({ ok: true, value: round(value), want: round(want), ...extra });
/** 잴 수 없는 확인: 통과도 실패도 아니고 결과에 `skipped`로 센다. */
const skip = why => ({ ok: null, value: null, want: null, skipped: why });
const mark = (ok, value, want, extra) => (ok ? pass(value, want, extra) : fail(value, want, extra));

/** 기준 윤곽(원본 도형들과 구멍)의 선분. */
const referenceSegments = expected => [...ringSegments(expected.rings), ...ringSegments(expected.holes.flat(), true)];

const ROOF_FAMILY = { gable: ['gable', 'shed', 'hanok'], hip: ['hip', 'pyramid', 'hanok'], flat: ['flat'], dome: ['dome'], shed: ['shed'], hanok: ['gable', 'hip', 'hanok'], mansard: ['hip', 'gable'], pyramid: ['hip'] };

/** 일반 건물과 편집기 설정의 확인. */
export function checkGeneral(measured, expected, thresholds, context) {
  const checks = {};
  const t = thresholds;
  // V1: 벽 끝 높이.
  if (expected.height.want == null) checks.V1 = fail(measured.wallTop, null, { why: '채택 높이가 없다' });
  else { const diff = measured.wallTop - expected.height.want; checks.V1 = mark(Math.abs(diff) <= t.V1.generalM, measured.wallTop, expected.height.want, { diff: round(diff) }); }
  // V2: 그려진 층수.
  checks.V2 = floorsCheck(measured, expected);
  // V3: 윤곽.
  const refs = referenceSegments(expected);
  const iou = measured.footprint.length && refs.length ? overlapRatio(measured.footprint, refs, t.V3.scanLines) : 0;
  checks.V3 = mark(iou >= t.V3.general, iou, t.V3.general);
  // V4: 지붕.
  const want = expected.roof.want, got = measured.roof.shape;
  checks.V4 = want ? mark((ROOF_FAMILY[want] ?? [want]).includes(got), got, want, { basis: expected.roof.basis }) : fail(got, null, { why: '기준 지붕이 없다' });
  // V5: 출입구.
  checks.V5 = entranceCheck(measured, expected, context, t);
  // V6: 메시.
  checks.V6 = mark(measured.finite && measured.degenerate === 0, measured.degenerate, 0, { finite: measured.finite, triangles: measured.triangles });
  // M1: 벽 몸통의 마감이 기준 마감과 같다(재질).
  const finish = context.finish;
  checks.M1 = finish && measured.wallFinish ? mark(finish.want.includes(measured.wallFinish), measured.wallFinish, finish.want[0], { basis: finish.basis }) : { ok: null, value: measured.wallFinish, want: null, skipped: '기준 마감이 없다' };
  // T1~T5, T7: materials의 검사.
  for (const test of ['T1', 'T2', 'T3', 'T4', 'T5', 'T7']) {
    const bad = measured.problems.filter(p => p.test === test);
    checks[test] = bad.length ? { ok: false, value: bad.length, want: 0, why: bad.map(p => p.message).slice(0, 2).join(' / ') } : pass(0, 0);
  }
  return checks;
}

function floorsCheck(measured, expected) {
  const want = expected.floors.want;
  if (want == null) return fail(null, null, { why: '채택 층수가 없다' });
  if (want === 1) {
    return measured.multi ? fail(measured.windowRows + 1, 1, { why: '한 층 건물에 위층의 벽이 그려졌다' }) : pass(1, 1);
  }
  if (!measured.multi) return fail(1, want, { why: '위층의 벽이 그려지지 않았다' });
  if (measured.windowRows > 0) return mark(measured.windowRows + 1 === want, measured.windowRows + 1, want, { by: 'windows' });
  // 커튼월은 창 줄 대신 층띠로 센다. 그 밖의 위층 벽에 창 줄이 하나도 없으면 민무늬 벽이다.
  if (measured.curtain && measured.bandLines > 0) return mark(measured.bandLines + 1 === want, measured.bandLines + 1, want, { by: 'bands' });
  return fail(measured.bandLines > 0 ? measured.bandLines + 1 : null, want, { why: '위층 벽에 창 줄이 그려지지 않았다(민무늬 벽)' });
}

function entranceCheck(measured, expected, context, t) {
  if (!measured.doors) return fail(0, 1, { why: '문이 그려지지 않았다' });
  const e = expected.entrance;
  if (!e) return pass(measured.doors, 1, { note: '기준 출입구 없음' });
  const ring = expected.rings[0];
  if (e.data) {
    const near = Math.min(...measured.doorSpots.map(p => dist(p, e.point)));
    return mark(near <= t.V5.entranceDataM, near, t.V5.entranceDataM, { basis: 'data', from: e.from });
  }
  const want = nearestEdge(e.point, ring).i;
  const seen = measured.doorSpots.map(p => nearestEdge(p, ring).i);
  return mark(seen.includes(want), seen[0] ?? -1, want, { basis: 'wall', from: e.from });
}

/** V8: 명소는 `auto`로 그려지면 안 된다. 사용 기록 파일이 있으면 지도가 실제로 그린 값과 맞춘다. */
export function checkKind(kind, { landmark, use, judged }) {
  const checks = {};
  const needsModel = landmark && ['building', 'gate'].includes(landmark.kind);
  const fallback = use?.fallback ?? null;
  const mapKind = use?.kind ?? null;
  let ok = true, why;
  if (needsModel && kind === 'auto') { ok = false; why = '명소인데 일반 건물 코드로 그려진다'; }
  if (needsModel && kind === 'settings' && !judged) { ok = false; why = '명소의 설정이 사진 판정을 통과한 기록이 없다'; }
  if (fallback) { ok = false; why = `지도가 대신 그렸다(${fallback})`; }
  if (mapKind && mapKind !== kind) { ok = false; why = `지도가 그린 종류(${mapKind})와 검증한 종류(${kind})가 다르다`; }
  checks.V8 = { ok, value: mapKind ?? kind, want: needsModel ? 'model|settings' : 'auto|settings|model', ...(why ? { why } : {}), ...(landmark ? { landmark: landmark.id } : {}) };
  return checks;
}

/** 전용 모형(부품 모형, 코드 모형)의 확인. */
export function checkModel(model, expected, thresholds, context) {
  const t = thresholds, checks = {};
  const wantH = expected.height.want;
  if (wantH == null) checks.V1 = fail(model.bodyTop, null, { why: '채택 높이가 없다' });
  else { const diff = model.bodyTop - wantH, tol = Math.max(t.V1.modelM, wantH * t.V1.modelRatio); checks.V1 = mark(Math.abs(diff) <= tol, model.bodyTop, wantH, { diff: round(diff) }); }
  const wantF = expected.floors.want;
  checks.V2 = model.floors == null ? skip('모형 자료에 층수가 없다') : mark(model.floors === wantF, model.floors, wantF);
  const refs = referenceSegments(expected);
  const iou = model.outline.segments.length && refs.length ? overlapRatio(model.outline.segments, refs, t.V3.scanLines) : 0;
  const refCenter = filled(refs, t.V3.scanLines).center, off = model.outline.center && refCenter ? dist(model.outline.center, refCenter) : Infinity;
  checks.V3 = mark(iou >= t.V3.model && off <= t.V3.modelCenterM, iou, t.V3.model, { centerOffM: round(off) });
  const want = expected.roof.want;
  checks.V4 = want ? mark(!model.roof || (ROOF_FAMILY[want] ?? [want]).includes(model.roof), model.roof ?? '모형이 정함', want, { basis: expected.roof.basis }) : pass(model.roof ?? null, null);
  checks.V5 = model.doorsKnown === false ? skip('코드 모형의 문 자리가 등록표에 없다') : entranceCheck({ doors: model.doorSpots.length, doorSpots: model.doorSpots }, expected, context, t);
  checks.V6 = mark(model.finite && model.degenerate === 0 && model.triangles <= t.V6.modelTriangles, model.triangles, t.V6.modelTriangles, { degenerate: model.degenerate, finite: model.finite });
  // M1: 부품 모형의 벽 op 마감이 기준 마감과 같다. 벽 op가 없으면(envelope, tower만) 재질을 가를 수 없어 skipped.
  const finish = context.finish;
  checks.M1 = finish && model.wallFinish ? mark(finish.want.includes(model.wallFinish), model.wallFinish, finish.want[0], { basis: finish.basis }) : skip('모형에 벽 마감이 없거나 기준 마감이 없다');
  // 20절 15번: 높이가 다른 부위가 없으면(윤곽을 세워 올린 상자) 실패.
  checks.V9 = mark(model.tops >= 2, model.tops, 2, model.tops >= 2 ? {} : { why: '높이가 다른 부위가 없다(윤곽을 세워 올린 상자)' });
  return checks;
}
