// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
// 이 맥의 SQLite 파일 하나에 실행, 작업, 시도, 원문, 글, 판본을 적는다. 한 묶음은 한 트랜잭션이다.
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync, gzipSync } from 'node:zlib';
import { decideMissing, printOf, retryAt } from './rules.mjs';
import { schema } from './store.sql.mjs';

export const parser = 'districts-2';
/** 이만큼 소식이 없는 실행은 죽은 것으로 본다. */
export const deadAfter = 60_000;
const iso = at => new Date(at).toISOString();
const sha = text => createHash('sha256').update(text).digest('hex');

export function openStore(file, { now = Date.now, random = Math.random } = {}) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 30000;');
  db.exec(schema);
  const cache = new Map(), q = sql => cache.get(sql) ?? cache.set(sql, db.prepare(sql)).get(sql);
  const get = (sql, ...values) => q(sql).get(...values), all = (sql, ...values) => q(sql).all(...values), run = (sql, ...values) => q(sql).run(...values);
  /** 도중에 실패하면 묶음 전체를 되돌린다. */
  function atomic(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const done = work(); db.exec('COMMIT'); return done; } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const alive = row => Boolean(row?.owner && row.heartbeat_at && now() - Date.parse(row.heartbeat_at) < deadAfter);
  const runOf = id => get('SELECT * FROM runs WHERE id = ?', id);

  /** 열쇠 하나에 실행 하나. 열린 실행은 언제나 하나다. 돌고 있는 것이 있으면 `busy`, 이미 끝까지 성공했으면 `done`이다. */
  function openRun({ key, day, trigger, sources }) {
    return atomic(() => {
      const at = iso(now()), owner = randomUUID(), opened = get(`SELECT * FROM runs WHERE open_slot = 'open'`);
      if (alive(opened)) return { busy: opened };
      if (opened && opened.run_key !== key) {
        // 지난 실행이 끝나지 않은 채 다음 날이 되면 닫는다. 남은 작업은 사람이 볼 상태로 둔다.
        run(`UPDATE tasks SET status = 'needs_operator', lease_token = NULL, lease_until = NULL, next_attempt_at = NULL, updated_at = ? WHERE run_id = ? AND status IN ('queued', 'leased', 'waiting_retry')`, at, opened.id);
        run(`UPDATE runs SET status = 'abandoned', open_slot = NULL, owner = NULL, completed_at = ?, message = '끝나기 전에 다음 실행이 시작됨' WHERE id = ?`, at, opened.id);
      }
      for (const { id, name, list } of sources) run('INSERT INTO sources (id, name, list_url, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, list_url = excluded.list_url', id, name, list, at);
      const old = get('SELECT * FROM runs WHERE run_key = ?', key);
      if (old?.status === 'succeeded') return { done: old };
      if (old) {
        // 온전하지 않게 끝난 실행을 이어서 한다. 성공한 작업은 다시 받지 않는다. 건수가 갑자기 준 원천은 목록부터 다시 받는다.
        run(`UPDATE tasks SET status = 'queued', completed_at = NULL, updated_at = ? WHERE run_id = ? AND kind <> 'detail' AND source_id IN (SELECT source_id FROM run_sources r WHERE run_id = ? AND status = 'failed'
          AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.run_id = r.run_id AND t.source_id = r.source_id AND t.status = 'needs_operator'))`, at, old.id, old.id);
        run(`UPDATE tasks SET status = 'queued', consecutive_failures = 0, next_attempt_at = NULL, completed_at = NULL, updated_at = ? WHERE run_id = ? AND status IN ('needs_operator', 'waiting_retry')`, at, old.id);
        run(`UPDATE tasks SET lease_until = '' WHERE run_id = ? AND status = 'leased'`, old.id);
        run(`UPDATE run_sources SET status = 'running', message = NULL WHERE run_id = ? AND status = 'failed'`, old.id);
        run(`UPDATE runs SET status = 'running', open_slot = 'open', owner = ?, heartbeat_at = ?, completed_at = NULL WHERE id = ?`, owner, at, old.id);
        return { run: runOf(old.id), owner, resumed: true };
      }
      const { lastInsertRowid } = run(`INSERT INTO runs (run_key, day, trigger, open_slot, parser, expected_sources, owner, heartbeat_at, started_at) VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?)`, key, day, trigger, parser, sources.length, owner, at, at);
      for (const { id, site, url, kind } of sources) {
        run('INSERT INTO run_sources (run_id, source_id) VALUES (?, ?)', lastInsertRowid, id);
        enqueue(lastInsertRowid, { source: id, site, url, kind });
      }
      return { run: runOf(lastInsertRowid), owner, resumed: false };
    });
  }
  function enqueue(runId, { source, site, url, kind, key = '', payload }) {
    const at = iso(now());
    return run('INSERT INTO tasks (run_id, source_id, site, url, item_key, kind, payload, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', runId, source, site, url, key, kind, payload ? JSON.stringify(payload) : null, at, at).changes;
  }
  const beat = (runId, owner) => run('UPDATE runs SET heartbeat_at = ? WHERE id = ? AND owner = ?', iso(now()), runId, owner).changes === 1;

  /** 그 누리집에서 지금 할 작업 하나를 빌린다. 없으면 다음에 할 수 있는 시각을 준다. */
  function lease(runId, site, seconds) {
    return atomic(() => {
      const at = now(), task = get(`SELECT * FROM tasks WHERE run_id = ? AND site = ? AND (status = 'queued' OR (status = 'leased' AND lease_until < ?) OR (status = 'waiting_retry' AND next_attempt_at <= ?))
        ORDER BY CASE kind WHEN 'detail' THEN 1 ELSE 0 END, id LIMIT 1`, runId, site, iso(at), iso(at));
      if (!task) return { next: get(`SELECT MIN(COALESCE(next_attempt_at, lease_until)) AS at FROM tasks WHERE run_id = ? AND site = ? AND status IN ('waiting_retry', 'leased')`, runId, site).at };
      const token = randomUUID(), number = task.attempts + 1;
      run(`UPDATE attempts SET finished_at = ?, outcome = 'lease_expired', message = '끝났다고 적기 전에 멈춤' WHERE task_id = ? AND finished_at IS NULL`, iso(at), task.id);
      run(`UPDATE tasks SET status = 'leased', lease_token = ?, lease_until = ?, started_at = ?, attempts = ?, next_attempt_at = NULL, updated_at = ? WHERE id = ?`, token, iso(at + seconds(task.kind) * 1000), iso(at), number, iso(at), task.id);
      run('INSERT INTO attempts (task_id, number, started_at) VALUES (?, ?, ?)', task.id, number, iso(at));
      return { task: { ...task, attempts: number, lease_token: token, payload: task.payload && JSON.parse(task.payload), begun: at } };
    });
  }
  /** 빌린 작업의 주인인지 본다. 시간이 지나 다른 실행이 가져갔으면 적지 않는다. */
  function owned(task) {
    if (!get(`SELECT 1 AS yes FROM tasks WHERE id = ? AND status = 'leased' AND lease_token = ?`, task.id, task.lease_token)) throw new Error('작업의 주인이 바뀜: ' + task.url);
  }
  function finish(task, { outcome = 'success', status, code, message, transient = false }) {
    owned(task);
    const at = now(), ok = outcome === 'success' || outcome === 'gone', failures = ok ? 0 : task.consecutive_failures + 1, next = ok ? null : retryAt(failures, transient, at, random);
    run('UPDATE tasks SET status = ?, consecutive_failures = ?, lease_token = NULL, lease_until = NULL, next_attempt_at = ?, last_error = ?, last_error_code = ?, completed_at = ?, updated_at = ? WHERE id = ?', ok ? 'succeeded' : next ? 'waiting_retry' : 'needs_operator', failures, next && iso(next), message ?? null, code ?? null, next ? null : iso(at), iso(at), task.id);
    run('UPDATE attempts SET finished_at = ?, duration_ms = ?, outcome = ?, http_status = ?, error_code = ?, message = ?, next_attempt_at = ? WHERE task_id = ? AND number = ?', iso(at), at - task.begun, outcome, status ?? null, code ?? null, message ?? null, next && iso(next), task.id, task.attempts);
  }

  /** 받은 쪽을 적는다. 내용이 같으면 앞서 넣은 원문을 가리킨다. */
  function savePage(task, { url, text, status = 200, type = 'text/html', at = now() }, print) {
    const hash = sha(text), had = get('SELECT id FROM pages WHERE run_id = ? AND url = ? AND content_hash = ?', task.run_id, url, hash);
    if (had) return had.id;
    let body = get('SELECT body_hash FROM pages WHERE url = ? AND print = ? ORDER BY id DESC LIMIT 1', url, print)?.body_hash;
    if (!body) { body = hash; run('INSERT INTO bodies (hash, gzip, bytes, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', hash, gzipSync(text), Buffer.byteLength(text), iso(now())); }
    return run('INSERT INTO pages (run_id, task_id, source_id, url, fetched_at, http_status, content_type, content_hash, print, body_hash, parser) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', task.run_id, task.id, task.source_id, url, iso(at), status, type, hash, print, body, parser).lastInsertRowid;
  }
  /** 목록 한 쪽의 글. 새 글과 바뀐 글만 판본을 더하고, 같은 글은 본 때만 고친다. */
  function saveRows(task, page, rows, { start = 0, noted = true, hashed = data => printOf(data, true) } = {}) {
    const at = iso(now()), print = sha(rows.map(row => row.id + hashed(row.data)).join()), pageId = savePage(task, page, print), found = [];
    for (const [index, { id, address, title, data }] of rows.entries()) {
      const hash = hashed(data), position = start + index, old = get('SELECT * FROM items WHERE source_id = ? AND external_id = ?', task.source_id, id);
      const outcome = !old ? 'discovered' : old.content_hash !== hash || old.status === 'source_missing' ? 'changed' : 'unchanged', again = old?.last_run === task.run_id;
      const itemId = old?.id ?? run('INSERT INTO items (source_id, external_id, url, title, content_hash, first_run, last_run, position, first_seen_at, last_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', task.source_id, id, address, title, hash, task.run_id, task.run_id, position, at, at, at).lastInsertRowid;
      if (outcome === 'changed') run(`UPDATE items SET url = ?, title = ?, content_hash = ?, status = 'changed', updated_at = ? WHERE id = ?`, address, title, hash, at, itemId);
      if (old) run('UPDATE items SET last_run = ?, last_seen_at = ?, missed = 0, gone = 0, position = ? WHERE id = ?', task.run_id, at, again && old.position !== null ? Math.min(old.position, position) : position, itemId);
      if (outcome !== 'unchanged') run('INSERT INTO versions (item_id, run_id, page_id, number, content_hash, data, created_at) SELECT ?, ?, ?, COALESCE(MAX(number), 0) + 1, ?, ?, ? FROM versions WHERE item_id = ? ON CONFLICT (item_id, content_hash) DO NOTHING', itemId, task.run_id, pageId, hash, JSON.stringify(data), at, itemId);
      if (noted) run('INSERT INTO occurrences (run_id, item_id, page_id, position, title, found_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', task.run_id, itemId, pageId, position, title, at);
      found.push({ itemId, id, title, address, outcome, again });
    }
    return found;
  }
  function saveDetail(task, page, data, print = printOf(data)) {
    const at = iso(now()), itemId = Number(task.item_key), hash = printOf(data), pageId = savePage(task, page, print), item = get('SELECT * FROM items WHERE id = ?', itemId);
    const version = get('SELECT id FROM versions WHERE item_id = ? AND content_hash = ?', itemId, item.content_hash);
    const had = get('SELECT id FROM detail_versions WHERE item_id = ? AND content_hash = ?', itemId, hash);
    const id = had?.id ?? run('INSERT INTO detail_versions (item_id, version_id, run_id, page_id, number, content_hash, data, created_at) SELECT ?, ?, ?, ?, COALESCE(MAX(number), 0) + 1, ?, ?, ? FROM detail_versions WHERE item_id = ?', itemId, version.id, task.run_id, pageId, hash, JSON.stringify(data), at, itemId).lastInsertRowid;
    if (item.detail_id !== id) run('UPDATE items SET detail_id = ?, updated_at = ? WHERE id = ?', id, at, itemId);
    if (item.gone) run('UPDATE items SET gone = 0 WHERE id = ?', itemId);
    // 목록에서 밀려났지만 글이 남아 있으면 본 것으로 친다.
    if (item.last_run !== task.run_id) {
      run('UPDATE items SET last_run = ?, last_seen_at = ?, missed = 0, position = NULL WHERE id = ?', task.run_id, at, itemId);
      run('INSERT INTO occurrences (run_id, item_id, page_id, title, found_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', task.run_id, itemId, pageId, item.title, at);
    }
  }

  /** 글이 지워졌다고 누리집이 답했다. 그날부터 싣지 않는다. */
  const saveGone = task => { run('UPDATE items SET gone = 1 WHERE id = ?', Number(task.item_key)); };
  /** 답이 없는 누리집의 남은 작업을 그날은 하지 않는다. */
  function halt(runId, site, why) {
    const at = iso(now()), rows = all(`SELECT DISTINCT source_id FROM tasks WHERE run_id = ? AND site = ? AND status IN ('queued', 'waiting_retry')`, runId, site);
    run(`UPDATE tasks SET status = 'needs_operator', last_error = ?, last_error_code = 'SITE_SILENT', next_attempt_at = NULL, completed_at = ?, updated_at = ? WHERE run_id = ? AND site = ? AND status IN ('queued', 'waiting_retry')`, why, at, at, runId, site);
    return rows.map(row => row.source_id);
  }

  /** 없어진 것으로 굳지 않은 글과 그 판본. `earlier`는 앞선 목록 판본들이다. */
  const itemsOf = source => all(`SELECT i.*, v.id AS version_id, v.data AS list, d.data AS detail, EXISTS (SELECT 1 FROM occurrences o WHERE o.item_id = i.id AND o.position < 1000) AS front FROM items i JOIN versions v ON v.item_id = i.id AND v.content_hash = i.content_hash LEFT JOIN detail_versions d ON d.id = i.detail_id WHERE i.source_id = ? AND i.status <> 'source_missing' ORDER BY i.position IS NULL, i.position, i.id`, source)
    .map(({ list, detail, ...item }) => ({ ...item, list: JSON.parse(list), detail: detail && JSON.parse(detail), earlier: () => all('SELECT data FROM versions WHERE item_id = ? ORDER BY number DESC', item.id).map(({ data }) => JSON.parse(data)) }));
  const unseen = (runId, source) => itemsOf(source).filter(item => item.last_run !== runId);
  /** 직전에 끝까지 읽은 실행에서 본 글의 수. 달이나 해마다 새로 시작하는 목록은 `since`부터만 견준다. */
  const baseline = (runId, source, since = '') => get(`SELECT s.listed FROM run_sources s JOIN runs r ON r.id = s.run_id WHERE s.source_id = ? AND s.run_id <> ? AND s.status = 'succeeded' AND r.day >= ? ORDER BY s.run_id DESC LIMIT 1`, source, runId, since)?.listed ?? null;
  const countSeen = (runId, source) => get('SELECT COUNT(*) AS n FROM items WHERE source_id = ? AND last_run = ? AND position IS NOT NULL', source, runId).n;

  const pending = (runId, source) => get(`SELECT COUNT(*) AS n FROM tasks WHERE run_id = ? AND (? IS NULL OR source_id = ?) AND status IN ('queued', 'leased', 'waiting_retry')`, runId, source ?? null, source ?? null).n;
  /** 원천 하나를 끝낸다. 모든 작업이 성공했을 때만 안 보인 글을 센다. */
  function settle(runId, source, { failed, marks = [], listed } = {}) {
    return atomic(() => {
      const at = iso(now());
      if (pending(runId, source)) return 'running';
      const wrong = get(`SELECT COUNT(*) AS n, MIN(last_error) AS why FROM tasks WHERE run_id = ? AND source_id = ? AND status = 'needs_operator'`, runId, source), complete = !failed && !wrong.n, past = get('SELECT status FROM run_sources WHERE run_id = ? AND source_id = ?', runId, source).status;
      if (past === 'succeeded') return past;
      if (complete) for (const item of all(`SELECT id, missed FROM items WHERE source_id = ? AND last_run <> ? AND status <> 'source_missing'`, source, runId)) {
        const { missed, gone } = decideMissing({ complete, seen: false, missed: item.missed });
        run(`UPDATE items SET missed = ?, position = NULL, status = CASE WHEN ? THEN 'source_missing' ELSE status END, updated_at = CASE WHEN ? THEN ? ELSE updated_at END WHERE id = ?`, missed, +gone, +gone, at, item.id);
      }
      for (const { id, off, offBy, start, end } of marks) run('UPDATE items SET off = ?, off_by = ?, off_start = ?, off_end = ? WHERE id = ?', off ?? null, offBy ?? null, start ?? null, end ?? null, id);
      const status = complete ? 'succeeded' : 'failed';
      run('UPDATE run_sources SET status = ?, listed = ?, message = ?, completed_at = ? WHERE run_id = ? AND source_id = ?', status, listed ?? countSeen(runId, source), failed ?? (wrong.n ? `${wrong.why} (${wrong.n}건)` : null), at, runId, source);
      return status;
    });
  }
  /** 실행을 닫는다. 남은 작업이 있으면 열어 둔 채 주인만 내려놓는다. */
  function closeRun(runId, owner) {
    return atomic(() => {
      const at = iso(now()), count = (what, ...values) => get(`SELECT COUNT(*) AS n FROM ${what}`, ...values).n;
      const queued = count(`tasks WHERE run_id = ? AND status IN ('queued', 'leased')`, runId), waiting = count(`tasks WHERE run_id = ? AND status = 'waiting_retry'`, runId);
      const done = count(`run_sources WHERE run_id = ? AND status = 'succeeded'`, runId), broken = count(`run_sources WHERE run_id = ? AND status = 'failed'`, runId), wrong = Math.max(broken, count(`tasks WHERE run_id = ? AND status = 'needs_operator'`, runId));
      const discovered = count('items WHERE first_run = ?', runId), changed = count('(SELECT DISTINCT v.item_id FROM versions v JOIN items i ON i.id = v.item_id WHERE v.run_id = ? AND i.first_run <> ?)', runId, runId), seen = count('items WHERE last_run = ?', runId);
      const status = queued ? 'running' : waiting ? 'waiting_retry' : wrong ? 'partial' : 'succeeded', open = queued || waiting;
      run('UPDATE runs SET status = ?, open_slot = ?, owner = NULL, completed_at = ?, completed_sources = ?, discovered = ?, changed = ?, unchanged = ?, error_count = ? WHERE id = ? AND owner = ?', status, open ? 'open' : null, open ? null : at, done, discovered, changed, Math.max(0, seen - discovered - changed), wrong, runId, owner);
      return runOf(runId);
    });
  }

  const note = (name, value) => value === undefined ? (found => found && JSON.parse(found.value))(get('SELECT value FROM notes WHERE name = ?', name))
    : void run('INSERT INTO notes (name, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at', name, JSON.stringify(value), iso(now()));
  /** 가공, 점검, 백업의 시작과 끝. 수집의 결과는 건드리지 않는다. */
  const job = {
    /** 같은 일이 돌고 있으면 시작하지 않는다. 한 시간 넘게 끝나지 않은 것은 죽은 것으로 본다. */
    begin: (name, day) => atomic(() => get(`SELECT 1 AS yes FROM jobs WHERE name = ? AND status = 'running' AND started_at > ?`, name, iso(now() - 3_600_000)) ? undefined
      : run(`INSERT INTO jobs (name, day, status, started_at) VALUES (?, ?, 'running', ?)`, name, day, iso(now())).lastInsertRowid),
    end: (id, status, message = '') => { run('UPDATE jobs SET status = ?, message = ?, completed_at = ? WHERE id = ?', status, message, iso(now()), id); },
    last: name => get('SELECT * FROM jobs WHERE name = ? ORDER BY id DESC LIMIT 1', name) };
  /** 번역 API 호출 원장. 덧붙이기만 한다. */
  const aiCalls = {
    record: entry => run(
      `INSERT INTO ai_calls (day, provider, model, edition, input_hash, batch_size, status, http_status, finish_reason, input_tokens, output_tokens, estimated_cost_usd, latency_ms, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      entry.day,
      entry.provider,
      entry.model,
      entry.edition ?? 1,
      entry.inputHash ?? entry.input_hash,
      entry.batchSize ?? entry.batch_size ?? 0,
      entry.status,
      entry.httpStatus ?? entry.http_status ?? null,
      entry.finishReason ?? entry.finish_reason ?? null,
      entry.inputTokens ?? entry.input_tokens ?? null,
      entry.outputTokens ?? entry.output_tokens ?? null,
      entry.estimatedCostUsd ?? entry.estimated_cost_usd ?? null,
      Math.max(0, Math.round(entry.latencyMs ?? entry.latency_ms ?? 0)),
      entry.error ?? null,
      entry.createdAt ?? entry.created_at ?? iso(now()),
    ).lastInsertRowid,
    dailyUsage: day => {
      const row = get(
        `SELECT usage.calls, usage.inputTokens, usage.outputTokens, usage.costUsd, latest.model
         FROM (
           SELECT COUNT(*) AS calls,
                  COALESCE(SUM(input_tokens), 0) AS inputTokens,
                  COALESCE(SUM(output_tokens), 0) AS outputTokens,
                  COALESCE(SUM(estimated_cost_usd), 0) AS costUsd,
                  MAX(id) AS lastId
           FROM ai_calls WHERE day = ?
         ) AS usage LEFT JOIN ai_calls AS latest ON latest.id = usage.lastId`,
        day,
      );
      return {
        calls: row?.calls ?? 0,
        inputTokens: row?.inputTokens ?? 0,
        outputTokens: row?.outputTokens ?? 0,
        totalTokens: (row?.inputTokens ?? 0) + (row?.outputTokens ?? 0),
        costUsd: row?.costUsd ?? 0,
        model: row?.model ?? null,
      };
    },
  };
  return { db, file, now, get, all, run, atomic, alive, runOf, openRun, enqueue, beat, lease, finish, savePage, saveRows, saveDetail, saveGone, halt, itemsOf, unseen, baseline, countSeen, pending, settle, closeRun, note, job, aiCalls,
    lastRun: trigger => trigger ? get('SELECT * FROM runs WHERE trigger = ? ORDER BY id DESC LIMIT 1', trigger) : get(`SELECT * FROM runs WHERE trigger <> 'import' ORDER BY id DESC LIMIT 1`),
    bodyOf: pageId => { const found = get('SELECT gzip FROM bodies WHERE hash = (SELECT body_hash FROM pages WHERE id = ?)', pageId); return found && gunzipSync(found.gzip).toString('utf8'); },
    close: () => db.close() };
}
