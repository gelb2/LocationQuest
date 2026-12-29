import { createHash } from 'node:crypto';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evidenceStore, localStore } from '../src/shared/server/evidence-store.mjs';
import { onVercel, ownerConnection } from './owner-connection.mjs';

/** The stored type of a field check photo, which the database does not keep: what the upload accepted. */
function sniff(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 4).toString('latin1') === '\x89PNG') return 'image/png';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return 'application/octet-stream';
}

async function copy(source, destination, path, hash, type) {
  const matches = bytes => createHash('sha256').update(bytes).digest('hex') === hash;
  const existing = await destination.read(path);
  if (existing) return matches(existing) ? 'kept' : 'changed';
  const bytes = await source.read(path);
  if (!bytes) return 'missing';
  return matches(bytes) && await destination.create(path, bytes, type ?? sniff(bytes)) ? 'copied' : 'changed';
}

export async function copyEvidence({ query, source, destination }) {
  const counts = { copied: 0, kept: 0, missing: 0, changed: 0 };

  // Each query returns up to eight rows after the last one seen.
  async function copyAll(text, files) {
    for (let last = null; ;) {
      const { rows } = await query(text, [last]);
      if (!rows.length) break;
      const results = await Promise.all(rows.flatMap(files).map(file => copy(source, destination, ...file)));
      for (const result of results) counts[result] += 1;
      last = rows.at(-1).id;
    }
  }

  // Participant photos, then the photos place administrators took for field checks (052). Each original has its preview beside it.
  await copyAll(`SELECT file_id AS id, object_key, encode(sha256, 'hex') AS hash, media_type,
      CASE WHEN inspection_state = 'ready' THEN preview_version END AS preview
    FROM evidence_files WHERE ($1::uuid IS NULL OR file_id > $1) AND object_version = encode(sha256, 'hex') AND inspection_state <> 'removed' ORDER BY file_id LIMIT 8`,
  row => [[row.object_key, row.hash, row.media_type], ...row.preview ? [['previews/' + row.object_key + '.' + row.preview, row.preview, 'image/jpeg']] : []]);
  await copyAll(`SELECT check_id AS id, photo_key::text AS object_key, encode(photo_sha256, 'hex') AS hash, preview_version AS preview
    FROM place_feature_checks WHERE $1::uuid IS NULL OR check_id > $1 ORDER BY check_id LIMIT 8`,
  row => [[row.object_key, row.hash, null], ['previews/' + row.object_key + '.' + row.preview, row.preview, 'image/jpeg']]);
  return counts;
}

async function main() {
  const [direction, folder, ...extra] = process.argv.slice(2);
  const service = evidenceStore();
  const connectionString = ownerConnection();
  if (!['save', 'restore'].includes(direction) || !folder || !isAbsolute(folder) || extra.length || !connectionString || !service || onVercel) {
    throw new Error('사용법: vercel env run -e production -- node scripts/copy-evidence.mjs save|restore <백업 폴더의 절대 경로> (로컬: DATABASE_URL=<DB 소유자의 직접 연결> …)');
  }
  const backup = localStore(folder);
  const [source, destination] = direction === 'save' ? [service, backup] : [backup, service];

  const { default: pg } = await import('pg');
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10_000 });
  // The driver's message can carry the user or host of the address.
  await client.connect().catch(error => { throw new Error(`DB에 연결하지 못했습니다 (${error.code ?? error.name}).`); });
  let counts;
  try {
    counts = await copyEvidence({ query: (sql, values) => client.query(sql, values), source, destination });
  } finally {
    await client.end();
  }
  console.log(JSON.stringify(counts));
  if (counts.missing || counts.changed) process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
