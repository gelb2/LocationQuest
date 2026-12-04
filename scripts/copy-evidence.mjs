import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import pg from 'pg';
import { evidenceStore, localStore } from '../src/shared/server/evidence-store.mjs';

const [direction, folder, ...extra] = process.argv.slice(2);
const service = evidenceStore();
if (!['save', 'restore'].includes(direction) || !folder || !isAbsolute(folder) || extra.length || !process.env.DATABASE_URL || !service) {
  throw new Error('사용법: DATABASE_URL=<DB 소유자의 직접 연결> node scripts/copy-evidence.mjs save|restore <백업 폴더의 절대 경로>');
}
const [from, to] = direction === 'save' ? [service, localStore(folder)] : [localStore(folder), service];
const counts = { copied: 0, kept: 0, missing: 0, changed: 0 };

async function copy(path, hash, type) {
  const matches = bytes => createHash('sha256').update(bytes).digest('hex') === hash;
  const existing = await to.read(path);
  if (existing) return matches(existing) ? 'kept' : 'changed';
  const bytes = await from.read(path);
  if (!bytes) return 'missing';
  return matches(bytes) && await to.create(path, bytes, type) ? 'copied' : 'changed';
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10_000 });
await client.connect();
try {
  for (let last = null; ;) {
    const { rows } = await client.query(`SELECT file_id, object_key, encode(sha256, 'hex') AS hash, media_type,
        CASE WHEN inspection_state = 'ready' THEN preview_version END AS preview
      FROM evidence_files WHERE ($1::uuid IS NULL OR file_id > $1) AND object_version = encode(sha256, 'hex') AND inspection_state <> 'removed' ORDER BY file_id LIMIT 8`, [last]);
    if (!rows.length) break;
    const files = rows.flatMap(row => [[row.object_key, row.hash, row.media_type],
      ...row.preview ? [['previews/' + row.object_key + '.' + row.preview, row.preview, 'image/jpeg']] : []]);
    for (const result of await Promise.all(files.map(file => copy(...file)))) counts[result] += 1;
    last = rows.at(-1).file_id;
  }
} finally {
  await client.end();
}
console.log(JSON.stringify(counts));
if (counts.missing || counts.changed) process.exitCode = 2;
