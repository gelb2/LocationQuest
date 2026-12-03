import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

const socket = process.argv[2];
assert(isAbsolute(socket) && /^\/tmp\/lq-db-[a-z0-9_]+$/u.test(socket), 'Use the disposable PostgreSQL launcher');
const logFile = join(socket, 'pg.log');
const pool = new pg.Pool({
  host: socket, database: 'postgres', max: 4, application_name: 'quest-load',
  idleTimeoutMillis: 10_000, connectionTimeoutMillis: 2_000, statement_timeout: 3_500, lock_timeout: 1_500,
});
const control = new pg.Pool({ host: socket, database: 'postgres', max: 2, application_name: 'quest-monitor' });

const hash = input => createHash('sha256').update(input).digest();
const exercise = {
  issue: {
    write: 2, success: 'issued', id: 'issue_id',
    sql: "SELECT * FROM issue_next_quest($1, md5('morning')::uuid, 'start')",
    args: subject => [subject.account_id],
    lock: 'SELECT 1 FROM program_participations WHERE account_id = $1 FOR UPDATE',
  },
  photo: {
    write: 6, success: 'accepted', id: 'receipt_id',
    sql: "SELECT * FROM finalize_evidence($1, $2, $3, 'photo', $4, $5, 'v1', $6, 256, 'image/jpeg')",
    args: subject => [subject.account_id, subject.issue_id, subject.session_id,
      hash(subject.session_id), subject.upload_object, hash('fixture-photo')],
    replaySql: `SELECT 'replay' AS outcome, receipt.submission_id AS receipt_id, receipt.accepted_at AS receipt_at
      FROM capture_sessions session JOIN quest_issues issue USING (issue_id)
      JOIN program_participations participant USING (participation_id)
      JOIN quest_submissions receipt ON receipt.issue_id = issue.issue_id AND receipt.request_key = 'photo'
      WHERE session.capture_session_id = $3 AND issue.issue_id = $2 AND participant.account_id = $1
        AND receipt.capture_session_id = session.capture_session_id AND receipt.request_digest = $4`,
    replayArgs: subject => [subject.account_id, subject.issue_id, subject.session_id, hash(subject.session_id)],
    lock: 'SELECT 1 FROM quest_issues WHERE participation_id IN (SELECT participation_id FROM program_participations WHERE account_id = $1) FOR UPDATE',
  },
  review: {
    write: 5, success: 'reviewed', id: 'review_id',
    sql: "SELECT * FROM review_evidence(md5('visitor')::uuid, $1, 2, 'approved', 'verified fixture', 'review')",
    args: subject => [subject.receipt_id],
  },
  reward: {
    write: 1, success: 'claimed', id: 'claimed_at',
    sql: 'SELECT * FROM claim_test_reward($1, $2)',
    args: subject => [subject.account_id, subject.award_id],
    lock: `SELECT 1 FROM test_reward_awards WHERE participation_id IN
      (SELECT participation_id FROM program_participations WHERE account_id = $1) FOR UPDATE`,
  },
};
exercise.review.lock = exercise.photo.lock;

function p95(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(3));
}

async function poolTiming(sql, args) {
  const start = performance.now();
  const connection = await pool.connect();
  const checkout = performance.now();
  try {
    const { rows: [row] } = await connection.query(sql, args);
    const end = performance.now();
    return { row, pool: checkout - start, sql: end - checkout, total: end - start };
  } finally {
    connection.release();
  }
}

function request(operation, subject, replay) {
  if (replay && operation.replaySql) return [operation.replaySql, operation.replayArgs(subject)];
  return [operation.sql, operation.args(subject)];
}

function lockLogPosition() {
  return readFileSync(logFile).length;
}

function lockEvents(position) {
  return readFileSync(logFile).subarray(position).toString().split('\n')
    .flatMap(line => {
      const match = /\[quest-load\].*acquired .* after ([\d.]+) ms/u.exec(line);
      return match ? [Number(match[1])] : [];
    });
}

async function sampleWrites(operation, subject, replay) {
  const connection = await pool.connect();
  try {
    await connection.query('BEGIN');
    const writeStats = `SELECT coalesce(sum(n_tup_ins + n_tup_upd + n_tup_del), 0)::int AS writes
      FROM pg_stat_xact_user_tables`;
    const { rows: [before] } = await connection.query(writeStats);
    const { rows: [row] } = await connection.query(...request(operation, subject, replay));
    assert.equal(row.outcome, replay ? 'replay' : operation.success);
    const { rows: [after] } = await connection.query(writeStats);
    const writes = after.writes - before.writes;
    assert.equal(writes, replay ? 0 : operation.write);
    await connection.query('COMMIT');
    return { writes, row };
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
}

async function burst(name, subjects, parallel, replay, expectedWrites) {
  const operation = exercise[name];
  const samples = [];
  const position = lockLogPosition();
  const elapsed = performance.now();
  for (let index = 0; index < subjects.length; index += parallel) {
    const items = subjects.slice(index, index + parallel);
    const timed = await Promise.all(items.map(subject => poolTiming(...request(operation, subject, replay))));
    for (const [offset, observation] of timed.entries()) {
      const subject = items[offset];
      assert.equal(observation.row?.outcome, replay ? 'replay' : operation.success);
      if (replay) assert.deepEqual(observation.row[operation.id], subject[operation.id]);
      else Object.assign(subject, observation.row);
      samples.push(observation);
    }
  }
  const locks = lockEvents(position);
  return {
    phase: name, attempt: replay ? 'replay' : 'first', requests: samples.length, rowsPerRequest: expectedWrites,
    poolP95Ms: p95(samples.map(value => value.pool)), sqlP95Ms: p95(samples.map(value => value.sql)),
    totalP95Ms: p95(samples.map(value => value.total)), wallMs: Number((performance.now() - elapsed).toFixed(2)),
    locksAtLeast1Ms: locks.length, lockP95Ms: locks.length ? p95(locks) : null, errors: 0,
  };
}

async function raceFirst(name, subject) {
  const operation = exercise[name];
  const position = lockLogPosition();
  const samples = await Promise.all(Array.from({ length: 16 },
    () => poolTiming(...request(operation, subject, false))));
  const first = samples.filter(({ row }) => row.outcome === operation.success);
  assert.equal(first.length, 1);
  for (const sample of samples) {
    assert([operation.success, 'replay'].includes(sample.row.outcome));
    assert.deepEqual(sample.row[operation.id], first[0].row[operation.id]);
  }
  Object.assign(subject, first[0].row);
  const locks = lockEvents(position);
  return {
    phase: name, requests: 16, firstSuccesses: first.length, replays: samples.length - first.length,
    poolP95Ms: p95(samples.map(value => value.pool)), sqlP95Ms: p95(samples.map(value => value.sql)),
    totalP95Ms: p95(samples.map(value => value.total)),
    locksAtLeast1Ms: locks.length, lockP95Ms: locks.length ? p95(locks) : null,
  };
}

// Exercise one already committed result while another session holds the write-path row.
async function heldRow(name, subject) {
  const operation = exercise[name];
  const holder = await control.connect();
  const position = lockLogPosition();
  let waiting = 0;
  let finished = 0;
  let finishedWhileHeld = 0;
  let replays;
  try {
    await holder.query('BEGIN');
    const { rowCount } = await holder.query(operation.lock, [subject.account_id]);
    assert.equal(rowCount, 1);
    replays = Promise.allSettled(Array.from({ length: 16 }, async () => {
      const result = await poolTiming(...request(operation, subject, true));
      finished += 1;
      return result;
    }));
    for (let count = 0; count < 10; count += 1) {
      await delay(10);
      const { rows: [row] } = await control.query(`SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE application_name = 'quest-load' AND wait_event_type = 'Lock'`);
      waiting = Math.max(waiting, row.waiting);
    }
  } finally {
    finishedWhileHeld = finished;
    await holder.query('ROLLBACK');
    holder.release();
  }
  const samples = (await replays).map(settled => {
    if (settled.status === 'rejected') throw settled.reason;
    return settled.value;
  });
  for (const { row } of samples) {
    assert.equal(row?.outcome, 'replay');
    assert.deepEqual(row[operation.id], subject[operation.id]);
  }
  const locks = lockEvents(position);
  return {
    phase: name, requests: 16, maxWaitingConnections: waiting, finishedWhileHeld,
    poolP95Ms: p95(samples.map(value => value.pool)), sqlP95Ms: p95(samples.map(value => value.sql)),
    totalP95Ms: p95(samples.map(value => value.total)), lockP95Ms: locks.length ? p95(locks) : null,
    locksAtLeast1Ms: locks.length,
  };
}

async function prepareSubjects(length) {
  const subjects = Array.from({ length }, () => ({ account_id: randomUUID() }));
  const accounts = subjects.map(subject => subject.account_id);
  await control.query('INSERT INTO accounts SELECT unnest($1::uuid[])', [accounts]);
  await control.query(`INSERT INTO program_participations (program_id, account_id)
    SELECT md5('season one')::uuid, unnest($1::uuid[])`, [accounts]);
  return subjects;
}

async function raceDistinctStartKeys(subject) {
  const position = lockLogPosition();
  const samples = await Promise.all(Array.from({ length: 16 }, (_, index) => poolTiming(
    "SELECT * FROM issue_next_quest($1, md5('morning')::uuid, $2)", [subject.account_id, 'key-' + index],
  )));
  assert.equal(samples.filter(({ row }) => row.outcome === 'issued').length, 1);
  assert.equal(samples.filter(({ row }) => row.outcome === 'open').length, 15);
  assert.equal(new Set(samples.map(({ row }) => row.issue_id)).size, 1);
  const { rows: [counts] } = await control.query(`SELECT
    (SELECT count(*)::int FROM quest_issues issue WHERE issue.participation_id = p.participation_id) AS issues,
    (SELECT count(*)::int FROM quest_start_requests request WHERE request.participation_id = p.participation_id) AS keys
    FROM program_participations p WHERE p.account_id = $1`, [subject.account_id]);
  assert.deepEqual(counts, { issues: 1, keys: 16 });
  const locks = lockEvents(position);
  return { requests: 16, insertedIssueRows: counts.issues, insertedRequestRows: counts.keys,
    poolP95Ms: p95(samples.map(value => value.pool)), sqlP95Ms: p95(samples.map(value => value.sql)),
    totalP95Ms: p95(samples.map(value => value.total)),
    locksAtLeast1Ms: locks.length, lockP95Ms: locks.length ? p95(locks) : null };
}

async function takePhotos(subjects) {
  for (const subject of subjects) {
    const { rows: [row] } = await control.query("SELECT * FROM open_capture($1, $2, 'capture')",
      [subject.account_id, subject.issue_id]);
    assert.equal(row.outcome, 'issued');
    Object.assign(subject, row);
  }
}

try {
  await control.query("INSERT INTO account_roles VALUES (md5('visitor')::uuid, 'quest_reviewer')");
  await Promise.all(Array.from({ length: 4 }, () => pool.query('SELECT 1')));
  const results = [];
  const held = [];
  const races = [];
  for (const parallel of [1, 4, 16]) {
    const all = await prepareSubjects(parallel === 16 ? 50 : 49);
    const [isolated, ...subjects] = all;
    const racer = parallel === 16 ? subjects.pop() : undefined;
    const phases = [];
    for (const [name, operation] of Object.entries(exercise)) {
      if (name === 'photo') await takePhotos(all);
      if (name === 'review') {
        await control.query(`UPDATE evidence_files SET inspection_state = 'ready', preview_version = 'fixture'
           WHERE submission_id = ANY($1::uuid[])`, [all.map(subject => subject.receipt_id)]);
      }
      if (name === 'reward') {
        const byIssue = new Map((await control.query(`SELECT award_id, issue_id FROM test_reward_awards
          WHERE issue_id = ANY($1::uuid[])`, [all.map(subject => subject.issue_id)])).rows
          .map(row => [row.issue_id, row.award_id]));
        for (const subject of all) subject.award_id = byIssue.get(subject.issue_id);
      }
      const initial = await sampleWrites(operation, isolated, false);
      Object.assign(isolated, initial.row);
      phases.push(await burst(name, subjects, parallel, false, initial.writes));
      const replay = await sampleWrites(operation, isolated, true);
      phases.push(await burst(name, subjects, parallel, true, replay.writes));
      if (racer) {
        races.push(await raceFirst(name, racer));
        held.push(await heldRow(name, subjects[0]));
      }
    }
    results.push({ parallel, phases });
  }
  const { rows: [settings] } = await control.query(`SELECT version(),
    current_setting('deadlock_timeout') AS lockLogThreshold, current_setting('log_lock_waits') AS lockLog`);
  const [distinctStarter] = await prepareSubjects(1);
  const distinctStartKeys = await raceDistinctStartKeys(distinctStarter);
  console.log(JSON.stringify({
    poolSize: 4, samplesPerPhase: 48, heldRowMsAtLeast: 100, settings, results, races, held, distinctStartKeys,
  }, null, 2));
} finally {
  await Promise.all([pool.end(), control.end()]);
}
