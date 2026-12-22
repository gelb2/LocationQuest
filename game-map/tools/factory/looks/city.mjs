// 정본: [명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
// Load one immutable set of audit functions. Never re-open an entry script midway through a branch switch.
import { audit } from './audit.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inZone, tileAt } from '../landmarks/zone-items.mjs';
import { mapZones } from '../zone-tiles.mjs';
import { F, writeJson } from './lib.mjs';
import { fileStamp, reportPath, stamp } from './proof.mjs';

export function countRoster(roster, reports, names = Object.keys(mapZones)) {
  const units = new Map(), photos = new Map(), seen = new Set(), placeIds = new Set();
  const unassigned = [], errors = [], zones = {}, reasons = {};
  const counts = { names: 0, linked: 0, guided: 0, lost: 0, inside: 0, models: 0, passed: 0 };
  const owners = names.map(zone => [zone, inZone(zone)]);
  const expected = new Map(names.map(zone => [zone, new Set()]));
  for (const item of roster) {
    if (!['building', 'gate'].includes(item.kind)) continue;
    counts.names++;
    if (!item.id || placeIds.has(item.id)) errors.push('명소 번호 누락·중복 ' + item.id);
    placeIds.add(item.id);
    const matches = owners.filter(([, owns]) => owns(item));
    if (matches.length === 1) expected.get(matches[0][0]).add(item.id);
    else {
      const hasCoords = Number.isFinite(item.lon) && Number.isFinite(item.lat);
      unassigned.push({ id: item.id, name: item.name, zone: item.zone, tile: hasCoords ? tileAt(item.lon, item.lat) : null,
        why: matches.length ? '여러 구역에 배정' : hasCoords ? '지도 조각 밖' : '좌표 없음' });
    }
  }
  if (!counts.names) errors.push('명소 명단이 비어 있음');
  for (const zone of names) {
    const report = reports.get(zone);
    if (!report) { errors.push(zone + ' 검사 미실행'); continue; }
    const { digest, ...body } = report;
    if (body.zone !== zone || body.partial !== false || body.v !== 1 || digest !== stamp(body)
        || !Array.isArray(body.rows) || body.rows.length !== body.expected) {
      errors.push(zone + ' 전체 검사 기록 누락·변경');
      continue;
    }
    if (mapZones[zone] && stamp(Object.keys(body.tiles ?? {}).sort()) !== stamp([...mapZones[zone]].sort()))
      errors.push(zone + ' 지도 조각 누락');
    const { total, guided, lost, rows, status } = body;
    const ids = [...guided.map(x => x.id), ...lost.map(x => x.id), ...rows.flatMap(x => x.ids)];
    const required = expected.get(zone);
    if (ids.length !== total || total !== required.size || ids.some(id => !required.has(id))) errors.push(zone + ' 명단 불일치');
    for (const id of ids) {
      if (seen.has(id)) errors.push('명소 중복 ' + id);
      seen.add(id);
    }
    for (const row of rows) {
      if (units.has(row.key)) errors.push('건물 키 중복 ' + row.key);
      units.set(row.key, zone);
      if (row.photo) {
        if (photos.has(row.photo)) errors.push('서로 다른 건물이 사진을 공유 ' + row.key);
        photos.set(row.photo, row.key);
      }
      for (const reason of row.reasons) reasons[reason] = (reasons[reason] ?? 0) + 1;
    }
    const entry = { linked: rows.reduce((n, r) => n + r.ids.length, 0), guided: guided.length, lost: lost.length,
      inside: lost.filter(r => r.host).length, models: rows.length,
      passed: rows.filter(r => r.status === 'passed' && r.photo && !r.reasons.length).length };
    for (const [key, value] of Object.entries(entry)) counts[key] += value;
    zones[zone] = { status, total, tiles: Object.keys(body.tiles ?? {}).length, ...entry, digest };
  }
  const complete = seen.size === placeIds.size && !errors.length && !unassigned.length &&
    Object.values(zones).every(z => z.status === 'passed') && !counts.lost && counts.models === counts.passed;
  return { v: 1, status: complete ? 'passed' : 'failed', counts, unassigned, errors, reasons, zones };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) throw Error('서울 전수 검사는 일부 명소나 외부 수집 옵션을 받지 않습니다.');
  delete process.env.LQ_LOOKS_TILES;
  delete process.env.LQ_LOOKS_SELECTION;
  process.env.LQ_FACTORY_ALLOW_CLAUDE = '0';
  const input = join(F, 'landmarks/list.json'), before = fileStamp(input);
  const map = fileURLToPath(new URL('../../../public/cities/seoul/tiles/index.json', import.meta.url));
  const fingerprints = () => stamp(Object.fromEntries(Object.entries(JSON.parse(readFileSync(map)).tiles)
    .map(([key, tile]) => [key, [tile.center, tile.layers.structures]])));
  const structures = fingerprints();
  const raw = JSON.parse(readFileSync(input)), reports = new Map(), errors = [];
  const file = reportPath('city');
  writeJson(file, { v: 1, status: 'running', before });
  for (const zone of Object.keys(mapZones).sort()) {
    try {
      const report = audit(zone);
      reports.set(zone, report);
      writeJson(reportPath(zone + '-city'), report);
      console.log(zone, report.status, report.rows.length, report.rows.filter(r => r.status !== 'passed').length);
    } catch (error) {
      errors.push({ zone, error: String(error.message).slice(0, 160) });
      console.error(zone, error.message);
    }
  }
  const summary = countRoster(Array.isArray(raw) ? raw : raw.items ?? raw.landmarks ?? Object.values(raw), reports);
  if (before !== fileStamp(input)) errors.push('실행 중 명단 변경');
  if (structures !== fingerprints()) errors.push('실행 중 건물 층 변경');
  summary.structures = structures;
  summary.source = before;
  summary.errors.push(...errors);
  if (summary.errors.length) summary.status = 'failed';
  writeJson(file, { ...summary, digest: stamp(summary) });
  console.log(JSON.stringify({ status: summary.status, ...summary.counts, unassigned: summary.unassigned.length, errors: summary.errors }));
  if (summary.status !== 'passed') process.exitCode = 1;
}
