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

async function finish(job, pool, store) {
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
  return updated.saved ? inspection.result : 'stale';
}

/**
 * Inspects every waiting photo, 12 at a time because most of the time goes to the photo storage.
 * @param {import('pg').Pool} pool
 * @param {import('../../../shared/server/evidence-store.mjs').EvidenceStore} store
 */
export async function processEvidence(pool, store) {
  const outcomes = { ready: 0, bad_file: 0, retry: 0, stale: 0 };
  await pool.query('SELECT expire_due_quests(100)');
  let jobs;
  do {
    jobs = [];
    while (jobs.length < 12) {
      const { rows: [job] } = await pool.query('SELECT * FROM take_evidence_job()');
      if (!job) break;
      jobs.push(job);
    }
    for (const result of await Promise.all(jobs.map(job => finish(job, pool, store)))) outcomes[result] += 1;
    await pool.query('SELECT approve_located_evidence(50)');
  } while (jobs.length === 12);
  return outcomes;
}

/**
 * Removes uploads that were never submitted and web sessions that ended. `failed` uploads are tried again in the next run.
 * @param {import('pg').Pool} pool
 * @param {import('../../../shared/server/evidence-store.mjs').EvidenceStore} store
 */
export async function removeExpired(pool, store) {
  const { rows } = await pool.query('SELECT * FROM abandoned_captures(100)');
  const gone = [];
  for (const row of rows) await store.remove(row.object_key).then(() => gone.push(row.capture_session_id), () => undefined);
  const { rows: [removed] } = await pool.query('SELECT forget_captures($1) AS uploads, remove_expired_sessions(1000) AS sessions', [gone]);
  return { ...removed, failed: rows.length - gone.length };
}

/**
 * The scheduled run: inspects, removes what expired, and records the run in `job_runs`. While another run of the job holds a live
 * lease this one does nothing. An error ends the run as failed with its code and goes on to the caller.
 * @param {import('pg').Pool} pool
 * @param {import('../../../shared/server/evidence-store.mjs').EvidenceStore} store
 * @param {string | null} deployment
 */
export async function runEvidenceJob(pool, store, deployment) {
  const { rows: [{ run }] } = await pool.query('SELECT begin_job_run($1, $2, $3) AS run', ['evidence', deployment, 300]);
  if (!run) return { skipped: true };
  try {
    const inspected = await processEvidence(pool, store);
    const removed = await removeExpired(pool, store);
    const failed = inspected.retry + removed.failed;
    await pool.query('SELECT finish_job_run($1, $2, $3, $4, $5, NULL)', [run, failed ? 'partial' : 'succeeded',
      inspected.ready + inspected.bad_file + removed.uploads + removed.sessions, failed,
      { ...inspected, uploads: removed.uploads, sessions: removed.sessions, unremoved: removed.failed }]);
    return { run, ...inspected, removed };
  } catch (error) {
    const code = String(error?.code ?? error?.name ?? 'unknown').replace(/[^A-Za-z0-9_]/gu, '_').slice(0, 64);
    await pool.query('SELECT finish_job_run($1, $2, 0, 0, NULL, $3)', [run, 'failed', code || 'unknown']).catch(() => undefined);
    throw error;
  }
}
