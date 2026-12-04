import { createHash } from 'node:crypto';
import { prepareEvidencePreview } from './evidence-image.mjs';

const sha256 = data => createHash('sha256').update(data).digest('hex');

async function inspect(job, store) {
  const file = await store.read(job.object_key);
  if (!file) throw new Error('Evidence object is not available');
  if (file.length !== job.byte_count || sha256(file) !== job.object_version) return { result: 'bad_file' };
  const { result, exifStatus, preview, blank } = await prepareEvidencePreview(file);
  if (result !== 'ready') return { result, exifStatus };
  const digest = sha256(preview);
  if (!await store.create('previews/' + job.object_key + '.' + digest, preview, 'image/jpeg')) {
    throw new Error('Preview path holds different bytes');
  }
  return { result, digest, exifStatus, blank };
}

/**
 * @param {import('pg').Pool} pool
 * @param {import('../../../shared/server/evidence-store.mjs').EvidenceStore} store
 */
export async function processEvidence(pool, store) {
  const outcomes = { ready: 0, bad_file: 0, retry: 0, stale: 0 };
  await pool.query('SELECT expire_due_quests(100)');
  for (let count = 0; count < 4; count += 1) {
    const { rows: [job] } = await pool.query('SELECT * FROM take_evidence_job()');
    if (!job) break;
    let inspection;
    try {
      inspection = await inspect(job, store);
    } catch {
      inspection = { result: 'retry' };
    }
    if (inspection.blank) await pool.query('SELECT hold_blank_photo($1, $2)', [job.job_id, job.lease_token]);
    const { rows: [updated] } = await pool.query(
      'SELECT finish_evidence_job($1, $2, $3, $4, $5) AS saved',
      [job.job_id, job.lease_token, inspection.result, inspection.digest ?? null, inspection.exifStatus ?? null],
    );
    outcomes[updated.saved ? inspection.result : 'stale'] += 1;
  }
  await pool.query('SELECT approve_located_evidence(50)');
  return outcomes;
}

/**
 * Removes uploads that were never submitted and web sessions that ended.
 * @param {import('pg').Pool} pool
 * @param {import('../../../shared/server/evidence-store.mjs').EvidenceStore} store
 */
export async function removeExpired(pool, store) {
  const { rows } = await pool.query('SELECT * FROM abandoned_captures(100)');
  for (const row of rows) await store.remove(row.object_key);
  const { rows: [removed] } = await pool.query('SELECT forget_captures($1) AS uploads, remove_expired_sessions(1000) AS sessions',
    [rows.map(row => row.capture_session_id)]);
  return removed;
}
