// 건물 장부(설계 21절 3·4, 21.1): 명소 하나에 걸리는 모든 자료마다 읽은 값과 쓴 곳 또는 안 쓴 근거가 있어야 만들기를 부른다.
// 장부는 landmarks의 dossier.py가 낸다: F/landmarks/dossier/<구역>.json = {v, inputs, items:[{id, name, class, zone, sources:[{source, group, files, rowsSearched, read, compared, used|notUsed|pending, photos?}]}]}.
// 빈칸(안 읽음, 사진 열어 보는 중)이나 반려(참고할 데이터 없음 외의 이유, 형식 위반)가 하나라도 있으면 만들기를 부르지 않고 작업 지시를 낸다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { F, OUT } from './paths.mjs';

/** 장부에 있어야 하는 자료 열한 가지(설계 21절 3). */
export const REQUIRED = ['register', 'vworld', 'ngii-building', 'ngii-facility', 'osm', 'shops', 'entrances', 'photos', 'evidence', 'canon', 'stopped', 'user'];
/** 작업 지시가 돌아가는 담당 모듈. */
export const OWNER = { register: 'facts', vworld: 'facts', 'ngii-building': 'facts', 'ngii-facility': 'facts', osm: 'facts', shops: 'facts', entrances: 'facts', photos: 'landmarks', evidence: 'landmarks', canon: 'landmarks', stopped: 'landmarks', user: 'landmarks' };

const WEAK = /^(관련 없음|불필요|중복|해당 없음|필요 없음|쓰지 않음)\.?$/;
const ZERO = /(^|[^0-9])0\s*(행|개|건|곳|장|채|줄)|일치 0/;

/** landmarks/dossier.py의 check_reason과 같은 형식 검사. 문제가 있으면 문장을, 없으면 null. */
export function reasonProblem(rec) {
  if (!('notUsed' in rec)) return null;
  const text = rec.notUsed ?? '';
  if (WEAK.test(text.trim()) || text.length < 24) return '근거 문장이 짧거나 값이 없다';
  if (!/\d/.test(text) && !rec.read) return '읽은 값(숫자·이름)이 없다';
  if (!rec.compared) return '비교한 다른 자료의 값이 없다';
  if (rec.rowsSearched === 0 && !text.includes('조회')) return '행이 0이면 범위와 센 방법을 적어야 한다';
  return null;
}

/** 안 쓴다고 할 수 있는 이유는 `참고할 데이터 없음`(그 건물에 걸리는 행이 0) 하나뿐이다. 그 밖의 이유는 반려(21.1). */
export function notUsedProblem(rec) {
  if (!('notUsed' in rec)) return null;
  const format = reasonProblem(rec);
  if (format) return `형식 위반: ${format}`;
  if (!ZERO.test(rec.notUsed)) return '참고할 데이터 없음(그 건물에 걸리는 행 0) 외의 이유';
  return null;
}

export function dossierPath(zone) { return process.env.LQ_DOSSIER ?? join(F, 'landmarks/dossier', `${zone}.json`); }

export function loadDossier(zone) {
  const path = dossierPath(zone);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** 명소 하나의 장부를 검사한다. 돌려주는 값: {ok, blanks, rejected, orders, rows} */
export function gate(entry) {
  const orders = [], bySource = new Map((entry?.sources ?? []).map(rec => [rec.source, rec]));
  for (const source of REQUIRED) {
    const rec = bySource.get(source);
    if (!rec) { orders.push({ source, kind: 'blank', why: '장부에 줄이 없다', to: OWNER[source] }); continue; }
    if (source === 'photos') {
      const pending = (rec.photos ?? []).filter(p => p.status === 'pending');
      if (pending.length) orders.push({ source, kind: 'blank', why: `사진 ${pending.length}장을 아직 열어 보지 않았다`, ids: pending.map(p => p.id), to: OWNER[source] });
      if ('pending' in rec && !(rec.photos ?? []).length) orders.push({ source, kind: 'blank', why: '사진 0장: 7단계 검색 결과가 없다', to: OWNER[source] });
      for (const photo of rec.photos ?? []) if (photo.status === 'notUsed' && !photo.reason) orders.push({ source, kind: 'rejected', why: `사진 ${photo.id} 안 쓴 이유가 없다`, to: OWNER[source] });
      continue;
    }
    if ('used' in rec) continue;
    if ('notUsed' in rec) {
      const problem = notUsedProblem(rec);
      if (problem) orders.push({ source, kind: 'rejected', why: problem, text: rec.notUsed, to: OWNER[source] });
      continue;
    }
    orders.push({ source, kind: 'blank', why: '쓴 곳도 안 쓴 근거도 없다(읽는 중)', to: OWNER[source] });
  }
  return { ok: orders.length === 0, blanks: orders.filter(o => o.kind === 'blank').length, rejected: orders.filter(o => o.kind === 'rejected').length, orders, rows: entry?.sources?.length ?? 0 };
}

/** 장부 한 건을 지시문에 넣는 글자로. 자료마다 읽은 값, 비교한 값, 쓴 곳 또는 안 쓴 근거. */
export function ledgerText(entry) {
  return JSON.stringify({ id: entry.id, name: entry.name, class: entry.class, sources: entry.sources.map(({ source, files, rowsSearched, read, compared, used, notUsed, photos }) => ({ source, files, rowsSearched, read, compared, used, notUsed, photos })) }, null, 1);
}

/** 작업 지시를 F/agents/orders/<명소>.json에 쓴다(실행기가 담당 모듈에 되돌린다). */
export function writeOrders(landmark, zone, result, reason) {
  const dir = join(OUT, 'orders');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${landmark}.json`);
  writeFileSync(file, JSON.stringify({ v: 1, zone, landmark, reason, at: new Date().toISOString(), orders: result.orders }, null, 1));
  return file;
}
