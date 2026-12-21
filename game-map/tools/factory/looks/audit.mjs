// 정본: [명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { mapZones } from '../zone-tiles.mjs';
import { F, LOOKS, readJson, safe } from './lib.mjs';
import { approvedRows, fileStamp, stamp, verifyPhoto } from './proof.mjs';
import { buildUnits } from './units.mjs';
import { ITEMS, lookFromItems } from './schema.mjs';
import { fromClass, fromGroup, fromLedger, fromNeighbors, loadLedger } from './ladder.mjs';
import { ledgerCheck, wrongItems } from './compare.mjs';
import { instances } from '../landmarks/instances.mjs';
import { partsModel } from '../../../src/world-real/factory/index.js';
import { dedupeRing } from '../../../src/mapped/building-settings.js';


export function selectUnits(units, options) {
  const names = options.only ? String(options.only).split(',') : null;
  let selected = units;
  if (names) {
    const match = (u, id) => u.ids.includes(id) || u.key === id;
    if (!names.every(id => units.some(u => match(u, id)))) throw Error('없는 명소·건물 키');
    selected = selected.filter(u => names.some(id => match(u, id)));
  }
  if ('limit' in options) {
    if (!/^[1-9][0-9]*$/.test(options.limit)) throw Error('양의 정수 개수를 입력하세요.');
    selected = [...selected].sort((a, b) => (a.generic - b.generic) || (a.rank - b.rank) || b.areaM2 - a.areaM2).slice(0, Number(options.limit));
  }
  return selected;
}

// Regenerate the report from the current list, photos, claims, geometry and model.
// Only the offline audit is replayed. It cannot collect, request, save or alter evidence.
export function audit(zone, options = {}) {
  if (!Object.hasOwn(mapZones, zone)) throw Error('서울 구역 이름 오류');
  const partial = 'only' in options || 'limit' in options;
  const stateFile = join(LOOKS, zone + '.state.json');
  const state = readJson(stateFile, { zone, records: {} });
  if (state.zone !== zone || !state.records) throw Error('다른 구역의 사진 기록');
  const { units, lost, total, guided, tiles } = buildUnits(zone);
  const selected = selectUnits(units, options);
  const files = {};
  const pin = path => { files[path] ??= fileStamp(path); };
  for (const path of ['landmarks/list.json', 'landmarks/roofs.json', 'landmarks/eye.json']) {
    const source = join(F, path);
    if (existsSync(source)) pin(source);
  }
  if (existsSync(stateFile)) pin(stateFile);
  for (const tile of Object.keys(tiles)) for (const dir of ['shape', 'facts']) pin(join(F, dir, tile + '.json.gz'));
  const ledger = loadLedger(zone, units);
  const peers = units.map(unit => {
    const cached = state.records[unit.id], fits = cached?.key === unit.key && cached.id === unit.id;
    // No previous neighbour or type defaults can become new observations on the next pass.
    const source = fits ? cached.photoItems ?? cached.items ?? {} : {};
    const items = Object.fromEntries(Object.entries(source).filter(([, x]) => x && [1, 2].includes(x.step)));
    return { unit, record: { ...fits ? structuredClone(cached) : {}, items: structuredClone(items) }, cached };
  });
  for (const { unit, record } of peers) {
    fromGroup(unit, record, peers);
    for (const [name, value] of Object.entries(record.aerialItems ?? {})) if (value.step === 4) record.items[name] ??= value;
    fromLedger(unit, record, ledger.get(unit.key));
  }
  for (const { unit, record } of peers) fromNeighbors(unit, record, peers);
  for (const { unit, record } of peers) fromClass(unit, record);
  const selectedKeys = new Set(selected.map(u => u.key));
  const work = peers.filter(({ unit }) => selectedKeys.has(unit.key));
  const looks = Object.fromEntries(work.map(({ unit, record }) =>
    [unit.key, lookFromItems(record.items, { mapFloors: unit.floors })]));
  const { made, index } = instances(zone, { looks });
  if (stamp(index.tiles) !== stamp(tiles)) throw Error('검사 중 건물 조각이 바뀜');
  const rows = [], owners = new Map();
  for (const { unit, record, cached } of work) {
    const { key, id, ids, tile, name } = unit, m = made.get(key);
    const reasons = [];
    if (!cached) reasons.push('기존 대조 기록 없음');
    else if (cached.key !== key || cached.id !== id) reasons.push('건물 연결 변경');
    if (record.suspect || record.wrong) reasons.push('연결 의심');
    if (wrongItems(record).length || ledgerCheck(unit, record).length) reasons.push('다름');
    if (unit.floors > 0 && record.items.floors?.value !== unit.floors) reasons.push('원본 층수와 다름');
    const steps = Object.fromEntries(ITEMS.map(n => [n, record.items[n]?.step ?? 0]));
    if (Object.values(steps).some(n => !Number.isInteger(n) || n < 1 || n > 7)) reasons.push('단계 근거 누락');
    if (!m) reasons.push('모형 없음');
    if (m && (m.building.sourceId ?? m.building.id) !== key) reasons.push('외곽 건물 키 불일치');
    let model, photo;
    if (m) {
      model = stamp({ ...m.model, landmarks: m.landmarks });
      const problem = cached && cached.key === key && cached.id === id ? verifyPhoto(unit, record, m.model) : null;
      if (problem) reasons.push(problem);
      else if (cached?.key === key && cached.id === id) {
        const { proof } = record.compare;
        photo = proof.photo.sha256;
        for (const part of ['photo', 'render', 'pair']) pin(join(LOOKS, proof[part].path));
        pin(join(LOOKS, safe(id), 'meta.json'));
        const other = owners.get(proof.photo.sha256);
        if (other && other.key !== key) {
          other.reasons.push('여러 건물에 같은 사진');
          reasons.push('여러 건물에 같은 사진');
        } else owners.set(proof.photo.sha256, { key, reasons });
      }
      const b = m.building;
      try {
        const ctx = { outlines: [dedupeRing(b.ring)], holes: b.holes, heightM: b.heightM, floors: b.floors, year: b.year, use: b.use };
        for (const fine of [true, false]) {
          const built = partsModel(m.model, { ...ctx, fine });
          for (const g of [built.wall, built.parts]) {
            if (g && !g.attributes.position.array.every(Number.isFinite)) throw Error('좌표 손상');
            g?.dispose?.();
          }
        }
      } catch (error) { reasons.push('모형 생성 실패 ' + error.message.slice(0, 120)); }
    }
    rows.push({ key, id, ids, tile, name, steps, model, photo, reasons, look: looks[key] });
  }
  const statuses = {};
  for (const row of rows) {
    row.status = row.reasons.length ? 'failed' : 'passed';
    row.reasons = [...new Set(row.reasons)];
    if (row.reasons.length) delete row.look;
    for (const reason of row.reasons) statuses[reason] = (statuses[reason] ?? 0) + 1;
  }
  const failed = rows.filter(row => row.reasons.length).length;
  const accounted = units.reduce((n, u) => n + u.ids.length, 0) + guided.length + lost.length;
  const unique = new Set([...units.flatMap(u => u.ids), ...guided.map(g => g.id), ...lost.map(l => l.id)]);
  const ok = unique.size === total && !failed && !lost.length && accounted === total && (!partial || rows.length > 0);
  const body = { v: 1, zone, partial, tiles, total, expected: units.length, guided, lost, files, rows, statuses,
    status: ok ? 'passed' : 'failed' };
  return { ...body, digest: stamp(body) };
}

export function readApproved(zone) {
  return approvedRows(zone, () => audit(zone));
}
