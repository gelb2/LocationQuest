// 건물 설정의 정의, 검사, 합치기, 건물키. 설계서 1.6.
// 지도(Vite), 서버(Next.js), 화면, 명령(Node)이 같은 파일을 쓴다. Node 내장 모듈과 바깥 패키지를 가져오지 않는다.

import {
  ENTRANCE_TYPES, FACADE_PRESET_NAMES, FINISHES, ROOF_MATERIALS, ROOF_PROPS, ROOF_SHAPES,
  SIGN_FACES, TRIM_LEVELS, WINDOWS,
} from './catalog.mjs';

export const SETTINGS_VERSION = 1;
export const MAX_SETTINGS_BYTES = 16384;
export const MAX_FLOORS = 130;
export const MIN_HEIGHT_M = 2.2;
export const MAX_HEIGHT_M = 560;

const COLOR = /^#[0-9a-f]{6}$/;
/** 지도 조각의 `sourceId`: GIS건물통합정보, OSM, 수치지도(건물의 UFID, UFID가 빈 도형은 `row`와 행 번호).
 *  수치지도의 판을 바꾸면 행 번호가 밀리므로 `ngii/row`로 저장한 설정을 새 번호로 옮긴다(design/TERRAIN-DATA-CANON.md). DB의 is_building_key와 같은 식이다. */
const BUILDING_KEY = /^(gis_buildings\/[0-9]{14}|osm\/(way|relation)\/[0-9]+|ngii\/(B0010000[0-9A-Z]{9}|row[0-9]+))$/;
const MODEL_ID = /^(code:[a-z0-9][a-z0-9_.-]{0,63}\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}|parts:[0-9a-f]{12})$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

export function isBuildingKey(value) {
  return typeof value === 'string' && BUILDING_KEY.test(value);
}

export function parseBuildingKey(value) {
  if (!isBuildingKey(value)) return null;
  const [source, a, b] = value.split('/');
  return b === undefined ? { source, id: a } : { source: `${source}/${a}`, id: b };
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isNum = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const isStep = (value, step) => Math.abs(value / step - Math.round(value / step)) < 1e-6;
const isDecimals2 = (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
const isColor = (value) => typeof value === 'string' && COLOR.test(value);
const isOneOf = (list) => (value) => typeof value === 'string' && list.includes(value);

class Report {
  constructor() { this.errors = []; }
  fail(path, code) { this.errors.push({ path, code }); }
}

// 허용한 키만 있는지 본다. 정의하지 않은 항목은 저장하지 않는다.
function keysOf(report, path, value, allowed) {
  if (!isObject(value)) { report.fail(path, 'type'); return false; }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) report.fail(`${path}.${key}`, 'unknown');
  }
  return true;
}

// null은 "자동값으로 돌린다"는 뜻이라 모든 항목에서 받는다.
function leaf(report, path, value, test, code = 'range') {
  if (value === undefined || value === null) return;
  if (!test(value)) report.fail(path, code);
}

function checkFacts(report, facts) {
  if (!keysOf(report, 'facts', facts, ['floors', 'heightM', 'outline', 'roofRiseM'])) return;
  leaf(report, 'facts.floors', facts.floors, (v) => isInt(v, 1, MAX_FLOORS));
  leaf(report, 'facts.heightM', facts.heightM, (v) => isNum(v, MIN_HEIGHT_M, MAX_HEIGHT_M) && isDecimals2(v));
  leaf(report, 'facts.roofRiseM', facts.roofRiseM, (v) => isNum(v, 0, 30));
  const outline = facts.outline;
  if (outline === undefined || outline === null) return;
  if (!Array.isArray(outline) || outline.length < 4 || outline.length > 400) { report.fail('facts.outline', 'range'); return; }
  for (const point of outline) {
    if (!Array.isArray(point) || point.length !== 2 || !isInt(point[0], -200000, 200000) || !isInt(point[1], -200000, 200000)) {
      report.fail('facts.outline', 'point');
      return;
    }
  }
  const first = outline[0];
  const last = outline[outline.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) report.fail('facts.outline', 'open');
}

function checkBase(report, base) {
  if (base === undefined || base === null) return;
  if (!keysOf(report, 'facade.base', base, ['finish', 'heightM', 'color'])) return;
  leaf(report, 'facade.base.finish', base.finish, isOneOf(FINISHES));
  leaf(report, 'facade.base.heightM', base.heightM, (v) => isNum(v, 0.2, 3));
  leaf(report, 'facade.base.color', base.color, isColor);
}

function checkLevels(report, levels, floors) {
  if (levels === undefined || levels === null) return;
  if (!Array.isArray(levels) || levels.length > 4) { report.fail('facade.levels', 'range'); return; }
  const top = Number.isInteger(floors) ? floors : MAX_FLOORS;
  const spans = [];
  levels.forEach((level, index) => {
    const path = `facade.levels[${index}]`;
    if (!keysOf(report, path, level, ['from', 'to', 'preset', 'finish', 'window', 'color'])) return;
    if (!isInt(level.from, 1, top)) report.fail(`${path}.from`, 'range');
    if (!isInt(level.to, 1, top)) report.fail(`${path}.to`, 'range');
    if (isInt(level.from, 1, top) && isInt(level.to, 1, top)) {
      if (level.from > level.to) report.fail(path, 'order');
      else spans.push([level.from, level.to]);
    }
    leaf(report, `${path}.preset`, level.preset, isOneOf(FACADE_PRESET_NAMES));
    leaf(report, `${path}.finish`, level.finish, isOneOf(FINISHES));
    leaf(report, `${path}.window`, level.window, isOneOf(WINDOWS));
    leaf(report, `${path}.color`, level.color, isColor);
  });
  spans.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < spans.length; i += 1) {
    if (spans[i][0] <= spans[i - 1][1]) { report.fail('facade.levels', 'overlap'); break; }
  }
}

function checkFacade(report, facade, floors) {
  const keys = ['preset', 'finish', 'color', 'trim', 'frame', 'window', 'bay', 'tone', 'wear', 'dirt', 'front', 'rear', 'base', 'levels'];
  if (!keysOf(report, 'facade', facade, keys)) return;
  leaf(report, 'facade.preset', facade.preset, isOneOf(FACADE_PRESET_NAMES));
  leaf(report, 'facade.finish', facade.finish, isOneOf(FINISHES));
  leaf(report, 'facade.window', facade.window, isOneOf(WINDOWS));
  for (const key of ['color', 'trim', 'frame']) leaf(report, `facade.${key}`, facade[key], isColor);
  leaf(report, 'facade.bay', facade.bay, (v) => isNum(v, 0.5, 2) && isStep(v, 0.05));
  leaf(report, 'facade.tone', facade.tone, (v) => isInt(v, 0, 15));
  leaf(report, 'facade.wear', facade.wear, (v) => isNum(v, 0, 1));
  leaf(report, 'facade.dirt', facade.dirt, (v) => isNum(v, 0, 1));
  leaf(report, 'facade.front', facade.front, (v) => isInt(v, 0, 359));
  leaf(report, 'facade.rear', facade.rear, isOneOf(['same', 'blank']));
  checkBase(report, facade.base);
  checkLevels(report, facade.levels, floors);
}

function checkDoor(report, path, door, withMore) {
  const keys = withMore ? ['type', 'wall', 'at', 'steps', 'canopy', 'more'] : ['type', 'wall', 'at', 'steps'];
  if (!keysOf(report, path, door, keys)) return;
  leaf(report, `${path}.type`, door.type, isOneOf(ENTRANCE_TYPES));
  leaf(report, `${path}.wall`, door.wall, (v) => isInt(v, 0, 398));
  leaf(report, `${path}.at`, door.at, (v) => isNum(v, 0, 1));
  leaf(report, `${path}.steps`, door.steps, (v) => isInt(v, 0, 12));
  if (withMore) {
    leaf(report, `${path}.canopy`, door.canopy, (v) => typeof v === 'boolean', 'type');
    const more = door.more;
    if (more === undefined || more === null) return;
    if (!Array.isArray(more) || more.length > 3) { report.fail(`${path}.more`, 'range'); return; }
    more.forEach((item, index) => checkDoor(report, `${path}.more[${index}]`, item, false));
  }
}

function checkRoof(report, roof) {
  if (!keysOf(report, 'roof', roof, ['shape', 'material', 'color', 'axis', 'parapetM', 'props'])) return;
  leaf(report, 'roof.shape', roof.shape, isOneOf(ROOF_SHAPES));
  leaf(report, 'roof.material', roof.material, isOneOf(ROOF_MATERIALS));
  leaf(report, 'roof.color', roof.color, isColor);
  leaf(report, 'roof.axis', roof.axis, (v) => isInt(v, 0, 179));
  leaf(report, 'roof.parapetM', roof.parapetM, (v) => isNum(v, 0, 3));
  const props = roof.props;
  if (props === undefined || props === null) return;
  if (!Array.isArray(props) || props.length > 6 || new Set(props).size !== props.length || !props.every(isOneOf(ROOF_PROPS))) {
    report.fail('roof.props', 'range');
  }
}

function checkTrims(report, trims) {
  if (!keysOf(report, 'trims', trims, [...TRIM_LEVELS, 'cornice', 'balcony', 'columns'])) return;
  for (const key of TRIM_LEVELS) leaf(report, `trims.${key}`, trims[key], (v) => v === 'auto' || isNum(v, 0, 1));
  leaf(report, 'trims.cornice', trims.cornice, (v) => typeof v === 'boolean', 'type');
  leaf(report, 'trims.balcony', trims.balcony, (v) => typeof v === 'boolean', 'type');
  leaf(report, 'trims.columns', trims.columns, (v) => isInt(v, 0, 24));
}

function checkSigns(report, signs, heightM) {
  if (signs === undefined || signs === null) return;
  if (!Array.isArray(signs) || signs.length > 6) { report.fail('signs', 'range'); return; }
  const top = typeof heightM === 'number' ? heightM : MAX_HEIGHT_M;
  signs.forEach((sign, index) => {
    const path = `signs[${index}]`;
    if (!keysOf(report, path, sign, ['text', 'face', 'along', 'y', 'size', 'ink', 'board', 'vertical'])) return;
    const length = typeof sign.text === 'string' ? [...sign.text].length : 0;
    if (length < 1 || length > 24 || CONTROL.test(sign.text)) report.fail(`${path}.text`, 'range');
    if (!isOneOf(SIGN_FACES)(sign.face)) report.fail(`${path}.face`, 'range');
    if (!isNum(sign.along, 0, 1)) report.fail(`${path}.along`, 'range');
    if (!isNum(sign.y, 0, top)) report.fail(`${path}.y`, 'range');
    if (!Array.isArray(sign.size) || sign.size.length !== 2 || !sign.size.every((v) => isNum(v, 0.2, 40))) report.fail(`${path}.size`, 'range');
    if (!isColor(sign.ink)) report.fail(`${path}.ink`, 'range');
    if (sign.board !== null && !isColor(sign.board)) report.fail(`${path}.board`, 'range');
    if (typeof sign.vertical !== 'boolean') report.fail(`${path}.vertical`, 'type');
  });
}

function checkModel(report, model) {
  if (model === undefined || model === null) return;
  if (!keysOf(report, 'model', model, ['id'])) return;
  if (typeof model.id !== 'string' || !MODEL_ID.test(model.id)) report.fail('model.id', 'range');
}

function byteLength(text) {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** 설정 하나를 검사한다. `{ok, errors:[{path, code}]}`. 코드는 type, unknown, range, point, open, order, overlap, size, version. */
export function checkSettings(settings) {
  const report = new Report();
  if (!isObject(settings)) { report.fail('', 'type'); return { ok: false, errors: report.errors }; }
  if (!keysOf(report, '', settings, ['v', 'facts', 'facade', 'entrance', 'roof', 'trims', 'signs', 'civic', 'model', 'part'])) {
    return { ok: false, errors: report.errors };
  }
  if (settings.v !== SETTINGS_VERSION) report.fail('v', 'version');
  const { facts, facade, entrance, roof, trims } = settings;
  if (facts !== undefined) checkFacts(report, facts);
  if (facade !== undefined) checkFacade(report, facade, isObject(facts) ? facts.floors : undefined);
  if (entrance !== undefined) checkDoor(report, 'entrance', entrance, true);
  if (roof !== undefined) checkRoof(report, roof);
  if (trims !== undefined) checkTrims(report, trims);
  checkSigns(report, settings.signs, isObject(facts) ? facts.heightM : undefined);
  leaf(report, 'civic', settings.civic, isOneOf(['auto', 'none']));
  checkModel(report, settings.model);
  // 다른 건물의 모형이 이 건물까지 대신한다: 지도는 이 건물을 세우지 않으므로 다른 값을 함께 적지 않는다.
  leaf(report, 'part', settings.part, isBuildingKey, 'type');
  if (settings.part && Object.keys(settings).some((key) => key !== 'v' && key !== 'part')) report.fail('part', 'overlap');
  if (report.errors.length === 0) {
    const text = JSON.stringify(settings);
    if (text === undefined || byteLength(text) > MAX_SETTINGS_BYTES) report.fail('', 'size');
  }
  return { ok: report.errors.length === 0, errors: report.errors };
}

/** 검사를 통과하지 못하면 던진다. */
export function assertSettings(settings) {
  const result = checkSettings(settings);
  if (!result.ok) {
    const error = new Error(`건물 설정이 올바르지 않습니다: ${result.errors.slice(0, 5).map((e) => `${e.path || '(전체)'} ${e.code}`).join(', ')}`);
    error.code = 'BUILDING_SETTINGS_INVALID';
    error.errors = result.errors;
    throw error;
  }
  return settings;
}

/** 저장 형식으로 맞춘다. 키 순서 고정, wear·dirt 1/15 단위, heightM 둘째 자리, bay 0.05 단위. */
export function normalizeSettings(settings) {
  const ORDER = ['v', 'facts', 'facade', 'entrance', 'roof', 'trims', 'signs', 'civic', 'model', 'part'];
  const round = (value, unit) => (typeof value === 'number' ? Math.round(value / unit) * unit : value);
  const fix = (value, digits) => (typeof value === 'number' ? Number(value.toFixed(digits)) : value);
  const copy = JSON.parse(JSON.stringify(settings));
  if (copy.facts && typeof copy.facts === 'object') copy.facts.heightM = fix(copy.facts.heightM, 2);
  if (copy.facade && typeof copy.facade === 'object') {
    copy.facade.wear = fix(round(copy.facade.wear, 1 / 15), 4);
    copy.facade.dirt = fix(round(copy.facade.dirt, 1 / 15), 4);
    copy.facade.bay = fix(round(copy.facade.bay, 0.05), 2);
  }
  return sortKeys(copy, ORDER);
}

function sortKeys(value, firstOrder) {
  if (Array.isArray(value)) return value.map((item) => sortKeys(item));
  if (!isObject(value)) return value;
  const keys = Object.keys(value);
  const rank = (key) => { const at = firstOrder ? firstOrder.indexOf(key) : -1; return at < 0 ? firstOrder ? 99 : 0 : at; };
  keys.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
  const out = {};
  for (const key of keys) out[key] = sortKeys(value[key]);
  return out;
}

/** 키 순서가 고정된 JSON 글자. 같은 내용이면 같은 글자가 나온다. 해시는 호출한 쪽에서 낸다. */
export function canonicalJson(value) {
  return JSON.stringify(sortKeys(value));
}

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/**
 * `mergeSettings(자동, 덮어쓰기)`. 항목 단위로 덮고 배열은 통째로 바꾼다. `null`은 자동값으로 돌린다.
 * 어느 쪽도 바꾸지 않고 새 객체를 돌려준다.
 */
export function mergeSettings(auto, override) {
  if (override === undefined) return clone(auto);
  if (Array.isArray(override) || !isObject(override)) return clone(override);
  const base = isObject(auto) ? auto : {};
  const out = clone(base) ?? {};
  for (const key of Object.keys(override)) {
    const next = override[key];
    if (next === null) continue;
    out[key] = isObject(next) && isObject(base[key]) ? mergeSettings(base[key], next) : clone(next);
  }
  return out;
}
