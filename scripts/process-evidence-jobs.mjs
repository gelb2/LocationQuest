import pg from 'pg';
import { processEvidence } from '../src/features/inspect-evidence/server/process-evidence.mjs';
import { evidenceStore } from '../src/shared/server/evidence-store.mjs';

const connectionString = process.env.LOCATIONQUEST_EVIDENCE_DATABASE_URL;
const store = evidenceStore();
if (!connectionString || !store) {
  throw new Error('Specify LOCATIONQUEST_EVIDENCE_DATABASE_URL and private evidence storage.');
}
const pool = new pg.Pool({ connectionString, max: 1, connectionTimeoutMillis: 5000 });
try {
  console.log(JSON.stringify(await processEvidence(pool, store)));
} finally {
  await pool.end();
}
