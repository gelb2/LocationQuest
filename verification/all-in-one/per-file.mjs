// node --test의 보고기. 시험 파일마다 통과·실패·건너뜀의 수와 실패한 이름을 JSON 한 벌로 적는다.
import { relative } from 'node:path';
export default async function* perFile(source) {
  const files = {};
  for await (const { type, data } of source) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const file = data.file ? relative(process.cwd(), data.file) : '?', row = files[file] ??= { pass: 0, fail: 0, skip: 0, bad: [] };
    if (data.details?.type === 'suite') continue;
    if (data.skip !== undefined || data.todo !== undefined) row.skip++; else if (type === 'test:pass') row.pass++; else { row.fail++; const why = data.details?.error; row.bad.push(`${data.name}: ${String(why?.cause?.message ?? why?.message ?? '').split('\n').slice(0, 6).join(' ').slice(0, 300)}`); }
  }
  yield JSON.stringify(files, null, 1);
}
