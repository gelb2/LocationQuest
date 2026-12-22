// 정본: [명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { ITEMS } from './schema.mjs';
import { LOOKS, safe } from './lib.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const stamp = value => hash(JSON.stringify(value));
export const fileStamp = file => hash(readFileSync(file));
export const identity = ({ id, ids, key, tile, made, floors, heightM }) =>
  stamp({ id, ids, key, tile, floors, heightM, building: made.building });

function localFile(root, file) {
  const base = realpathSync(root), path = realpathSync(resolve(root, file));
  if (!path.startsWith(base + sep) || !lstatSync(path).isFile()) throw Error('사진 폴더 밖의 파일');
  return path;
}

function image(root, path) {
  const file = localFile(root, path), bytes = readFileSync(file);
  if (bytes.length < 4 || bytes.readUInt16BE() !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9)
    throw Error('JPEG 원본 불일치 ' + path);
  return { path: relative(realpathSync(root), file), sha256: hash(bytes) };
}

export function comparisonProof(unit, ref, model, renderFile, pairFile, verdicts, only, root = LOOKS) {
  const id = safe(unit.id), folder = join(root, id);
  const photo = image(root, ref.file), render = image(root, renderFile), pair = image(root, pairFile);
  if (ref.kind !== '그 건물 사진' || !photo.path.startsWith(id + sep)) throw Error('다른 건물 사진');
  const meta = JSON.parse(readFileSync(localFile(root, join(folder, 'meta.json'))));
  const source = meta.photos.find(p => photo.path === join(id, p.file));
  if (meta.id !== unit.id || !source?.source || !(source.url || source.page || source.path)) throw Error('촬영 출처 누락');
  if (new Set([photo.sha256, render.sha256, pair.sha256]).size !== 3) throw Error('원본·화면·대조 그림 중복');
  return { v: 1, id: unit.id, key: unit.key, binding: identity(unit), model: stamp(model), source: stamp(source),
    photo, render, pair, only, verdicts: stamp(verdicts) };
}

export function verifyPhoto(unit, record, model, root = LOOKS) {
  if (record?.id !== unit.id || record.key !== unit.key) return '건물 연결 변경';
  if (record.suspect || record.wrong) return '연결 의심';
  const { proof, verdicts, ref } = record.compare ?? {};
  if (!verdicts?.length) return '미대조';
  if (verdicts.some(v => v.ok !== true)) return '다름';
  if (!proof?.photo?.path || !proof.render?.path || !proof.pair?.path || ref !== '그 건물 사진') return '사진·모형 해시 근거 없음';
  const matching = record.photos?.find(p => p.same === 'yes' && p.exterior === true && p.role !== 'rendering' &&
    proof.photo.path === join(safe(unit.id), p.file));
  if (!matching) return '그 건물 외관 사진 미확인';
  const judged = new Set(verdicts.map(x => x.item));
  if (!proof.only?.length || judged.size !== verdicts.length || proof.only.length !== judged.size ||
      !proof.only.every(item => judged.has(item)) || !['wallFinish', 'wallColor', 'window'].some(n => judged.has(n)))
    return '외관 항목 대조 미완';
  try {
    const now = comparisonProof(unit, { kind: ref, file: proof.photo.path }, model, proof.render.path,
      proof.pair.path, verdicts, proof.only, root);
    return stamp(now) === stamp(proof) ? null : '원본·모형·판정 변경';
  } catch (error) { return error.message; }
}

export function reportPath(zone, root = LOOKS) {
  if (!/^[a-z0-9_-]+$/.test(zone)) throw Error('구역 이름 오류');
  return join(process.env.LQ_LOOKS_REPORT ?? join(root, 'reviews'), zone + '.json');
}

// The whole-zone certificate is checked again at model writing and at the final map writer.
export function approvedRows(zone, replay, root = LOOKS) {
  const { digest, ...body } = JSON.parse(readFileSync(reportPath(zone, root)));
  if (digest !== stamp(body) || body.zone !== zone || body.v !== 1 || body.partial !== false || body.status !== 'passed' ||
      !Object.keys(body.files).length || body.lost.length || body.rows.some(r => r.status !== 'passed' || r.reasons.length) ||
      body.rows.length !== body.expected || body.rows.reduce((n, r) => n + r.ids.length, body.guided.length) !== body.total)
    throw Error(zone + ' 명소 사진 검증 미통과');
  // Re-read from the known zone folders. Never use paths supplied by a report as inputs.
  const { digest: current, ...fresh } = replay();
  if (current !== digest || stamp(fresh) !== digest) throw Error(zone + ' 검증 뒤 입력·판정 변경');
  const rows = new Map(body.rows.map(r => [r.key, r]));
  if (rows.size !== body.expected) throw Error('명소 모형 키 중복');
  return rows;
}

export function checkModels(rows, models) {
  const seen = new Set();
  for (const model of models) {
    const row = rows.get(model.building);
    if (!row || seen.has(model.building) || row.model !== stamp(model))
      throw Error('대조한 모형과 발행 모형이 다름 ' + model.building);
    seen.add(model.building);
  }
  if (seen.size !== rows.size) throw Error('대조한 모형 누락');
}

export function ledgerCheck(unit, record) {
  const bad = [], n = record.items.floors?.value, h = unit.heightM;
  if (Number.isInteger(n) && h && (h / n < 2.2 || h / n > 7.5)) bad.push({ item: 'floors', note: `층수 ${n}과 높이 ${h}m가 엇갈린다(층당 ${(h / n).toFixed(1)}m)` });
  return bad;
}
export const wrongItems = record => ITEMS.filter(n => record.items[n]?.compare && !record.items[n].compare.ok);
