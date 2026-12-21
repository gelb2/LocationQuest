// 항목(item)의 모양과 검사. 사진에 안 보이는 값은 null이고, 검사에 걸린 값은 버린다(버린 이유를 돌려준다).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO } from './lib.mjs';

const factory = join(REPO, 'game-map/src/world-real/factory');
export const FINISHES = JSON.parse(readFileSync(join(factory, 'finishes.json'), 'utf8')).filter(f => !f.roof).map(f => f.id).filter(id => !/^roof/u.test(id));
export const WINDOWS = ['pair', 'ribbon', 'curtain', 'tall', 'punch', 'grid', 'slit', 'balcony', 'corridor', 'lattice', 'arch'];
export const OPS = JSON.parse(readFileSync(join(factory, 'ops.json'), 'utf8'));
export const ITEMS = ['wallFinish', 'wallColor', 'window', 'floors', 'ground', 'roof', 'entrance', 'sign', 'feature'];
export const ITEM_LABEL = { wallFinish: '벽 재료', wallColor: '벽 색', window: '창 모양·수', floors: '층수·높이', ground: '1층', roof: '지붕', entrance: '출입구', sign: '간판', feature: '특징 부위' };
export const STEPS = { 1: '그 건물 정면 사진', 2: '그 건물 다른 사진', 3: '같은 단지·캠퍼스·기관의 사진', 4: '항공 사진', 5: '정본 기록', 6: '가까운 비슷한 명소', 7: '종류 클래스' };
export const BASE_KINDS = ['glass', 'shops', 'stone', 'piloti'], ROOFS = ['flat', 'gable', 'hip', 'shed', 'pyramid', 'dome', 'barrel'], ENTRANCES = ['glass', 'canopy', 'arch', 'door', 'steps', 'gate', 'stairs-down'];
const hex = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }, str = { type: 'string' }, num = { type: 'number' }, nullable = s => ({ ...s, type: [s.type, 'null'] });
const point = { type: 'array', items: num, minItems: 3, maxItems: 3 };
export const EXTRA_OP = { type: 'object', properties: { op: { type: 'string', enum: ['bevel', 'rod', 'ball', 'turn', 'loft', 'wall'] }, at: point, from: point, to: point, size: point, radius: num, soft: num, turn: num, color: hex, sides: num, profile: { type: 'array', items: { type: 'array', items: num, minItems: 2, maxItems: 2 } }, path: { type: 'array', items: point }, u0: num, u1: num, y0: num, y1: num, w0: num, w1: num, finish: { type: 'string', enum: FINISHES } }, required: ['op'] };
const valueSchemas = {
  wallFinish: { type: 'string', enum: FINISHES },
  wallColor: { type: 'object', properties: { wall: hex, trim: hex, frame: hex, glass: hex, bands: { type: 'array', items: { type: 'object', properties: { from: num, to: num, color: hex }, required: ['from', 'to', 'color'] } } }, required: ['wall'] },
  window: { type: 'object', properties: { kind: { type: 'string', enum: WINDOWS }, perFloor: { type: 'integer' } }, required: ['kind'] },
  floors: { type: 'integer' },
  ground: { type: 'object', properties: { color: hex, kind: { type: 'string', enum: BASE_KINDS } }, required: ['kind'] },
  roof: { type: 'object', properties: { shape: { type: 'string', enum: ROOFS }, color: hex }, required: ['shape'] },
  entrance: { type: 'object', properties: { kind: { type: 'string', enum: ENTRANCES }, note: str }, required: ['kind'] },
  sign: { type: 'object', properties: { text: str, color: hex, back: nullable(hex), where: { type: 'string', enum: ['top', 'canopy', 'side'] } }, required: ['text'] },
  feature: { type: 'object', properties: { text: str, extra: { type: 'array', items: EXTRA_OP } }, required: ['text'] },
};
export const itemSchema = name => ({ type: ['object', 'null'], properties: { value: valueSchemas[name], photo: { type: 'integer', description: '근거가 된 사진 번호(0부터), 항공 사진이면 0' }, evidence: str }, required: ['value', 'photo'] });
export const itemsSchema = (only = ITEMS) => ({ type: 'object', properties: Object.fromEntries(only.map(name => [name, itemSchema(name)])), required: [] });

const isHex = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/u.test(v), finite = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
const triple = (p, reach = 40) => Array.isArray(p) && p.length === 3 && p.every(v => finite(v, -reach, reach + 60));
/** 부품 목록 검사: 60개까지, 좌표는 건물 정면 둘레 ±40m 안(높이는 100m까지). 삼각형 6만 개 한도는 partsModel이 다시 막는다. */
export function cleanExtra(list) {
  const out = [], drop = [];
  for (const op of (Array.isArray(list) ? list : []).slice(0, 60)) {
    const bad = (() => {
      if (!OPS.ops[{ bevel: 'bevel', rod: 'rod', ball: 'ball', turn: 'turn', loft: 'loft', wall: 'wall' }[op?.op]] && op?.op !== 'wall') return '모르는 부품';
      if (op.color !== undefined && !isHex(op.color)) return '색이 #rrggbb가 아니다';
      switch (op.op) {
        case 'bevel': case 'ball': return triple(op.at) && triple(op.size, 120) && op.size.every(v => v > 0 && v <= 60) ? null : '위치나 크기가 범위 밖이다';
        case 'rod': return triple(op.from) && triple(op.to) ? null : '끝점이 범위 밖이다';
        case 'turn': return triple(op.at) && Array.isArray(op.profile) && op.profile.length >= 2 && op.profile.length <= 24 && op.profile.every(p => finite(p[0], 0, 40) && finite(p[1], -5, 100)) ? null : '단면이 범위 밖이다';
        case 'loft': return Array.isArray(op.path) && op.path.length >= 2 && op.path.length <= 16 && op.path.every(p => triple(p)) ? null : '경로가 범위 밖이다';
        case 'wall': return [op.u0, op.u1].every(v => finite(v, -40, 140)) && op.u1 > op.u0 && finite(op.y0, -5, 100) && finite(op.y1, -5, 100) && op.y1 > op.y0 && finite(op.w0 ?? 0, -10, 40) && finite(op.w1 ?? .3, -10, 40) ? null : '범위 밖이다';
        default: return '모르는 부품';
      }
    })();
    if (bad) drop.push(`${op?.op}: ${bad}`); else out.push(op);
  }
  return { extra: out, drop };
}

/** 항목 값 하나를 검사한다. 돌려주는 값: {value, drop[]}; 쓸 수 없으면 value가 null. */
export function cleanItem(name, value) {
  const drop = [], v = value;
  if (v === null || v === undefined) return { value: null, drop };
  switch (name) {
    case 'wallFinish': return FINISHES.includes(v) ? { value: v, drop } : { value: null, drop: ['모르는 마감 ' + v] };
    case 'wallColor': { if (!isHex(v?.wall)) return { value: null, drop: ['벽 색이 #rrggbb가 아니다'] }; const out = { wall: v.wall }; for (const k of ['trim', 'frame', 'glass']) if (isHex(v[k])) out[k] = v[k]; const bands = (v.bands ?? []).filter(b => finite(b.from, 0, 1) && finite(b.to, 0, 1) && b.to > b.from && isHex(b.color)); if (bands.length) out.bands = bands.slice(0, 6); return { value: out, drop }; }
    case 'window': { if (!WINDOWS.includes(v?.kind)) return { value: null, drop: ['모르는 창 ' + v?.kind] }; const out = { kind: v.kind }; if (Number.isInteger(v.perFloor) && v.perFloor >= 1 && v.perFloor < 60) out.perFloor = v.perFloor; else if (v.perFloor !== undefined) drop.push('perFloor 범위 밖'); return { value: out, drop }; }
    case 'floors': return Number.isInteger(v) && v >= 1 && v <= 80 ? { value: v, drop } : { value: null, drop: ['층수 범위 밖 ' + v] };
    case 'ground': { if (!BASE_KINDS.includes(v?.kind)) return { value: null, drop: ['모르는 1층 ' + v?.kind] }; return { value: { kind: v.kind, ...(isHex(v.color) ? { color: v.color } : {}) }, drop }; }
    case 'roof': return ROOFS.includes(v?.shape) ? { value: { shape: v.shape, ...(isHex(v.color) ? { color: v.color } : {}) }, drop } : { value: null, drop: ['모르는 지붕'] };
    case 'entrance': return ENTRANCES.includes(v?.kind) ? { value: { kind: v.kind, ...(v.note ? { note: String(v.note).slice(0, 80) } : {}) }, drop } : { value: null, drop: ['모르는 출입구'] };
    case 'sign': { const text = String(v?.text ?? '').trim().slice(0, 18); if (!text) return { value: null, drop: ['간판 글자가 없다'] }; return { value: { text, ...(isHex(v.color) ? { color: v.color } : {}), back: v.back === null ? null : isHex(v.back) ? v.back : undefined, ...(['top', 'canopy', 'side'].includes(v.where) ? { where: v.where } : {}) }, drop }; }
    case 'feature': { const text = String(v?.text ?? '').trim().slice(0, 200); if (!text) return { value: null, drop: ['특징이 비었다'] }; const { extra, drop: d } = cleanExtra(v.extra); return { value: { text, ...(extra.length ? { extra } : {}) }, drop: d }; }
    default: return { value: null, drop: ['모르는 항목 ' + name] };
  }
}

/** 항목 값들 → looks.json 한 건물의 모양(landmarks/instances.mjs와 landmark.js가 읽는다). 층수는 지도 값과 다를 때만 넣는다. */
export function lookFromItems(items, { mapFloors } = {}) {
  const get = n => items[n]?.step === 7 ? undefined : items[n]?.value, look = {};
  if (get('wallFinish')) look.finish = get('wallFinish');
  if (get('wallColor')) { const c = get('wallColor'); Object.assign(look, { wall: c.wall, trim: c.trim, frame: c.frame, glass: c.glass }); if (c.bands) look.bands = c.bands; }
  if (get('window')) look.window = get('window');
  if (get('floors') && get('floors') !== mapFloors && ['1', '2'].includes(String(items.floors.step))) look.floors = get('floors');
  // 사진에서 읽은 지붕색(1~3단계)은 항공 사진의 낮은 해상도 값보다 먼저다.
  if (get('roof')?.color && items.roof.step <= 3) look.roof = get('roof').color;
  if (get('ground')) look.base = { kind: get('ground').kind, color: get('ground').color ?? '#a39e92' };
  if (get('sign')) look.sign = { text: get('sign').text, color: get('sign').color ?? '#f4f4f0', back: get('sign').back === undefined ? '#33424c' : get('sign').back, where: get('sign').where ?? 'top' };
  if (get('feature')) { look.feature = get('feature').text; if (get('feature').extra) look.extra = get('feature').extra; }
  for (const k of Object.keys(look)) if (look[k] === undefined) delete look[k];
  return look;
}
