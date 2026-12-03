import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import pg from 'pg';
import sharp from 'sharp';

const { DATABASE_URL: connectionString, LOCATIONQUEST_LOCAL_FILES: storage } = process.env;
if (!connectionString || !storage || !isAbsolute(storage) || process.env.VERCEL) {
  throw new Error('Specify the local PostgreSQL connection and an absolute private storage directory.');
}
const pool = new pg.Pool({
  connectionString, max: 1, statement_timeout: 3500, lock_timeout: 1500, connectionTimeoutMillis: 2000,
});
const sha256 = data => createHash('sha256').update(data).digest('hex');

async function inspect(job) {
  const file = await readFile(join(storage, job.object_key));
  if (file.length !== job.byte_count || sha256(file) !== job.object_version) return { result: 'bad_file' };
  let preview;
  try {
    preview = await sharp(file, { limitInputPixels: 16_000_000, failOn: 'warning' })
      .rotate().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 }).toBuffer();
  } catch {
    return { result: 'bad_file' };
  }
  const digest = sha256(preview);
  const directory = join(storage, 'previews');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const destination = join(directory, job.object_key + '.' + digest);
  try {
    await writeFile(destination, preview, { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST' || !(await readFile(destination)).equals(preview)) throw error;
  }
  return { result: 'ready', digest };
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
      'SELECT finish_evidence_job($1, $2, $3, $4) AS saved',
      [job.job_id, job.lease_token, inspection.result, inspection.digest ?? null],
    );
    outcomes[updated.saved ? inspection.result : 'stale'] += 1;
  }
  console.log(JSON.stringify(outcomes));
} finally {
  await pool.end();
}
