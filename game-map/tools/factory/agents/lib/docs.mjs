// 지시문에 본문을 넣는 문서를 파일에서 직접 뽑는다(설계 10.4: 읽으라고 부탁하지 않고 프로그램이 이어 붙인다).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { locate } from './paths.mjs';

export const sha256 = data => createHash('sha256').update(data).digest('hex');

/** 제목 줄(`## ` 또는 `### ` …)로 시작하는 절을 같은 단계나 더 높은 단계의 다음 제목 앞까지 뽑는다. */
export function sectionOf(text, prefix) {
  const lines = text.split('\n'), at = lines.findIndex(line => line.startsWith(prefix));
  if (at < 0) throw new Error(`절을 찾지 못했다: ${prefix}`);
  const level = /^#+/.exec(lines[at])[0].length;
  let end = lines.length;
  for (let i = at + 1; i < lines.length; i++) {
    const m = /^(#+) /.exec(lines[i]);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return lines.slice(at, end).join('\n');
}

/** 문서 한 건: `{name, file, lines?:[처음, 끝], section?}` → `{name, source, from, lines, sha256, bytes, text}`. 파일이 없거나 절이 없으면 던진다. */
export function loadDoc(spec) {
  const found = locate(spec.file);
  const whole = readFileSync(found.path, 'utf8');
  let text = whole, part = 'whole';
  if (spec.section) { text = sectionOf(whole, spec.section); part = `section ${spec.section.trim()}`; }
  else if (spec.lines) { text = whole.split('\n').slice(spec.lines[0] - 1, spec.lines[1]).join('\n'); part = `lines ${spec.lines[0]}-${spec.lines[1]}`; }
  if (!text.trim()) throw new Error(`본문이 비었다: ${spec.name}`);
  return { name: spec.name, source: spec.file, from: found.from, part, sha256: sha256(text), bytes: Buffer.byteLength(text), text };
}

export const loadDocs = specs => specs.map(loadDoc);

/** 지시문에 붙이는 글자. 문서마다 이름·자리·해시를 머리에 둔다. */
export function renderDocs(docs) {
  return docs.map(doc => `<<<문서 ${doc.name} · ${doc.source} (${doc.part}) · sha256 ${doc.sha256.slice(0, 12)}>>>\n${doc.text}\n<<<문서 끝>>>`).join('\n\n');
}

/** 호출 기록에 남기는 문서 목록(본문 없이). */
export const docRefs = docs => docs.map(({ name, source, from, part, sha256: hash, bytes }) => ({ name, source, from, part, sha256: hash, bytes }));
