// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
// 일요일마다 보관 파일을 복사하고, 다시 열어 표마다 행 수와 해시를 대조한다. 최근 네 벌만 둔다.
import { createHash } from 'node:crypto';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { tables } from './store.sql.mjs';

const keep = 4, mine = /^districts-\d{4}-\d{2}-\d{2}\.sqlite$/u;
/** 실패하면 같은 날 이만큼 뒤에 다시 한다. */
export const again = [30 * 60_000, 120 * 60_000];

/** 표마다 행 수와 모든 행의 해시. */
export function fingerprint(db) {
  return Object.fromEntries(tables.map(table => {
    const hash = createHash('sha256'); let count = 0;
    for (const row of db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2, 3`).iterate()) {
      count++;
      for (const value of Object.values(row)) hash.update(value instanceof Uint8Array ? value : String(value)).update('\0');
    }
    return [table, `${count}/${hash.digest('hex')}`];
  }));
}

/** 복사본을 읽기 전용으로 열어 원본과 견준다. 원문 하나는 실제로 풀어 본다. */
export function verify(file, wanted) {
  const copy = new DatabaseSync(file, { readOnly: true });
  try {
    const [{ integrity_check: sound }] = copy.prepare('PRAGMA integrity_check').all();
    if (sound !== 'ok') throw new Error('복사본이 깨짐: ' + sound);
    const found = fingerprint(copy), wrong = tables.filter(table => found[table] !== wanted[table]);
    if (wrong.length) throw new Error('복사본이 원본과 다름: ' + wrong.join(', '));
    const body = copy.prepare('SELECT hash, gzip FROM bodies ORDER BY created_at DESC LIMIT 1').get();
    if (body && createHash('sha256').update(gunzipSync(body.gzip)).digest('hex') !== body.hash) throw new Error('원문을 풀지 못함');
  } finally { copy.close(); }
}

export async function backup(store, folder, day) {
  await mkdir(folder, { recursive: true });
  const file = join(folder, `districts-${day}.sqlite`), part = file + '.part';
  await rm(part, { force: true });
  const wanted = fingerprint(store.db);
  store.db.prepare('VACUUM INTO ?').run(part);
  try { verify(part, wanted); } catch (error) { await rm(part, { force: true }); throw error; }
  await rename(part, file);
  const all = (await readdir(folder)).filter(name => mine.test(name)).sort();
  for (const name of all.slice(0, -keep)) await rm(join(folder, name));
  return { file, rows: Object.values(wanted).reduce((sum, said) => sum + parseInt(said), 0) };
}
