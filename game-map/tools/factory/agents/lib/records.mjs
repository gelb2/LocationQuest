// 판정 기록(설계 1.12), 같은 그림 돌려쓰기 검사(20절 13번), 명소별 상태.
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JUDGE_ITEMS } from './schemas.mjs';
import { OUT } from './paths.mjs';
import { MIN_CUES } from './subject.mjs';

export const JUDGEMENTS = () => join(OUT, 'judgements.jsonl');
export const readJudgements = () => existsSync(JUDGEMENTS()) ? readFileSync(JUDGEMENTS(), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : [];

/** 판정자의 말을 프로그램이 다시 센다: 같은 건물(둘 이상의 근거와 시선), 열세 항목이 모두 있고 모두 맞아야 통과. 판정자가 쓴 verdict는 믿지 않는다. */
export function decide(output) {
  const reasons = [];
  const same = output.sameBuilding ?? {};
  if (!same.ok) reasons.push('같은 건물이 아니다');
  if ((same.cues ?? []).length < MIN_CUES) reasons.push(`같은 건물의 근거가 ${MIN_CUES}개 미만이다`);
  if (same.sightFirst === false) reasons.push('사진의 시선이 이 건물에 먼저 닿지 않는다');
  const items = output.items ?? [];
  for (const name of JUDGE_ITEMS) if (!items.some(item => item.item === name)) reasons.push(`항목 빠짐: ${name}`);
  for (const item of items) if (!item.ok) reasons.push(`틀림: ${item.item}`);
  return { verdict: reasons.length ? 'fail' : 'pass', reasons };
}

const norm = text => String(text ?? '').replace(/\s+/g, ' ').trim();

/** 다른 명소의 판정에 같은 사진·같은 화면(해시)이나 같은 관찰문이 있으면 그 문장을 돌려준다. 같은 명소 안에서는 허용(다시 만든 뒤 같은 사진). */
export function duplicateOf(row, rows) {
  for (const other of rows) {
    if (other.landmark === row.landmark || other.trap) continue;
    for (const kind of ['photo', 'ours']) {
      const mine = row.images?.[kind]?.sha256;
      if (mine && other.images?.[kind]?.sha256 === mine) return `${kind} 그림이 ${other.landmark}의 판정과 같은 파일이다`;
    }
    const seen = new Set((other.items ?? []).flatMap(item => [norm(item.photo), norm(item.ours)]).filter(text => text.length >= 12));
    const same = (row.items ?? []).filter(item => seen.has(norm(item.photo)) || seen.has(norm(item.ours)));
    if (same.length >= 3) return `관찰문 ${same.length}개가 ${other.landmark}의 판정과 같다`;
  }
  return null;
}

/** 판정 한 줄을 쓴다. 돌려쓰기가 있으면 쓰지 않고 던진다. */
export function writeJudgement(row) {
  const dup = duplicateOf(row, readJudgements());
  if (dup) { const error = new Error(`판정 무효: ${dup}`); error.code = 'duplicate'; throw error; }
  if (row.maker && row.maker === row.judge) throw new Error('만든 호출과 판정한 호출의 번호가 같다');
  mkdirSync(OUT, { recursive: true });
  appendFileSync(JUDGEMENTS(), JSON.stringify(row) + '\n');
}

export const landmarkDir = id => join(OUT, 'landmarks', id);
export function readState(id) {
  const file = join(landmarkDir(id), 'state.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { v: 1, id, status: 'new', rounds: [] };
}
export function writeState(id, state) {
  mkdirSync(landmarkDir(id), { recursive: true });
  writeFileSync(join(landmarkDir(id), 'state.json'), JSON.stringify(state, null, 1));
}

const cachePath = file => file ? `cache:factory/agents/${String(file).replace(`${OUT}/`, '')}` : null;

/**
 * 판정 한 줄(설계 1.12 + 21.6): 항목 id는 audit/rubric.json의 아홉 id와 direction. 항목마다 `pass`와 `observed`(사진에서 본 것과 화면에서 본 것)를 더한다.
 * 사진, 우리 화면, 광주 그림은 경로와 해시를 따로 적는다(photoFile, oursFile, rivalFile).
 */
export function judgementRow({ landmark, zone, compare, settings, maker, judge, output, decided, extra = {} }) {
  const items = (output.items ?? []).map(({ item, ok, photo, ours, change }) => ({ item, id: item, ok, pass: ok, photo, ours, change, observed: `사진: ${photo} / 화면: ${ours}` }));
  return {
    comparison: randomUUID(), landmark, zone, against: 'photo', kind: extra.trap ? 'control' : 'real',
    image: cachePath(compare.compare.file), photoFile: cachePath(compare.photo.file), oursFile: cachePath(compare.ours.file), rivalFile: null,
    images: { photo: { file: cachePath(compare.photo.file), sha256: compare.photo.sha256 }, ours: { file: cachePath(compare.ours.file), sha256: compare.ours.sha256 }, gwangju: null },
    settings, maker, judge, verdict: decided.verdict, sameBuilding: output.sameBuilding, items, reasons: decided.reasons, at: new Date().toISOString(), ...extra,
  };
}
