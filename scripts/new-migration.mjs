// node scripts/new-migration.mjs <english_words> — the next numbered file in db/migrations and its drizzle journal entry.
// 정본: [새 마이그레이션 작성](../INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성)
import { readFile, writeFile } from 'node:fs/promises';

const name = process.argv[2];
if (!/^[a-z0-9]+(_[a-z0-9]+)*$/u.test(name ?? '') || process.argv.length !== 3) throw new Error('사용법: node scripts/new-migration.mjs <영문_소문자_이름>');
const folder = new URL('../db/migrations/', import.meta.url), journalFile = new URL('meta/_journal.json', folder);
const journal = JSON.parse(await readFile(journalFile, 'utf8'));
const last = journal.entries.at(-1), number = Number.parseInt(last.tag, 10) + 1;
const tag = `${String(number).padStart(3, '0')}_${name}`;
// Drizzle runs a file only when its time is after the newest one the database recorded.
journal.entries.push({ idx: last.idx + 1, version: last.version, when: Math.max(Date.now(), last.when + 1), tag, breakpoints: true });
await writeFile(new URL(`${tag}.sql`, folder), `-- 무엇을 왜 바꾸는지 한 줄. 이전 코드와 함께 도는 순방향 변경만 넣는다. BEGIN·COMMIT은 쓰지 않는다.

INSERT INTO schema_migrations (version) VALUES (${number});
`, { flag: 'wx' });
await writeFile(journalFile, JSON.stringify(journal, null, 2) + '\n');
console.log(`db/migrations/${tag}.sql`);
