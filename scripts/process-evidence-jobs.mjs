import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import pg from 'pg';
import { prepareEvidencePreview } from './evidence-image.mjs';
import { saveEvidencePreview } from './evidence-preview-store.mjs';

const { LOCATIONQUEST_EVIDENCE_DATABASE_URL: connectionString, LOCATIONQUEST_LOCAL_FILES: storage } = process.env;
if (!connectionString || !storage || !isAbsolute(storage) || process.env.VERCEL) {
  throw new Error('Specify LOCATIONQUEST_EVIDENCE_DATABASE_URL and an absolute private storage directory.');
}
const pool = new pg.Pool({
  connectionString, max: 1, statement_timeout: 3500, lock_timeout: 1500, connectionTimeoutMillis: 2000,
});
const sha256 = data => createHash('sha256').update(data).digest('hex');

async function inspect(job) {
  const file = await readFile(join(storage, job.object_key));
  if (file.length !== job.byte_count || sha256(file) !== job.object_version) return { result: 'bad_file' };
  const { result, exifStatus, preview } = await prepareEvidencePreview(file);
  if (result !== 'ready') return { result, exifStatus };
  const digest = await saveEvidencePreview(storage, job.object_key, preview);
  return { result, digest, exifStatus };
}

const outcomes = { ready: 0, bad_file: 0, retry: 0, stale: 0 };
try {
  await pool.query('SELECT expire_due_quests(100)');
  for (let count = 0; count < 4; count += 1) {
    const { rows: [job] } = await pool.query('SELECT * FROM take_evidence_job()');
    if (!job) break;
    let inspection;
    try {
      inspection = await inspect(job);
    } catch {
      inspection = { result: 'retry' };
    }
    const { rows: [updated] } = await pool.query(
      'SELECT finish_evidence_job($1, $2, $3, $4, $5) AS saved',
      [job.job_id, job.lease_token, inspection.result, inspection.digest ?? null, inspection.exifStatus ?? null],
    );
    outcomes[updated.saved ? inspection.result : 'stale'] += 1;
  }
  console.log(JSON.stringify(outcomes));
} finally {
  await pool.end();
}
