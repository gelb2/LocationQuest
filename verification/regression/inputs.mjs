// 정본 [두 판 비교](../../BRANCH-MANAGEMENT.md). 빌드에 적힌 번호와 실제 읽을 파일의 변경을 따로 확인한다.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, basename, join, resolve, sep } from 'node:path';

export function separate(reference, candidate, output) {
  const a = realpathSync(reference), b = realpathSync(candidate);
  const out = join(realpathSync(dirname(resolve(output))), basename(resolve(output)));
  const under = (child, start) => child === start || child.startsWith(start.endsWith(sep) ? start : start + sep);
  if (under(a, b) || under(b, a) || under(out, a) || under(out, b)) {
    throw Error('기준·후보·결과는 서로 겹치지 않는 폴더여야 합니다.');
  }
}

export function fingerprint(folder) {
  const hash = createHash('sha256');
  let files = 0, bytes = 0;
  function visit(directory) {
    const entries = readdirSync(join(folder, directory), { withFileTypes: true });
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const entry of entries) {
      const name = join(directory, entry.name);
      if (entry.isDirectory()) { visit(name); continue; }
      if (!entry.isFile()) throw Error('웹 빌드에 일반 파일이 아닌 항목이 있습니다. ' + name);
      const data = readFileSync(join(folder, name));
      hash.update(JSON.stringify([name, data.length]) + '\n');
      hash.update(data);
      bytes += data.length;
      files++;
    }
  }
  visit('');
  if (!files) throw Error('빈 웹 빌드입니다.');
  return { files, bytes, sha256: hash.digest('hex') };
}
