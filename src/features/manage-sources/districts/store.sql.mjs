// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
// 자치구 소식 수집·번역 SQLite의 표. 받은 쪽, 원문, 판본, AI 호출 기록은 덧붙이기만 한다.
export const kept = ['bodies', 'pages', 'versions', 'detail_versions', 'event_versions', 'place_versions', 'ai_calls'];
export const schema = `
CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, name TEXT NOT NULL, list_url TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, run_key TEXT NOT NULL UNIQUE, day TEXT NOT NULL, trigger TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'running',
  open_slot TEXT UNIQUE CHECK (open_slot IS NULL OR open_slot = 'open'), parser TEXT NOT NULL, expected_sources INTEGER NOT NULL DEFAULT 0, completed_sources INTEGER NOT NULL DEFAULT 0,
  discovered INTEGER NOT NULL DEFAULT 0, changed INTEGER NOT NULL DEFAULT 0, unchanged INTEGER NOT NULL DEFAULT 0, error_count INTEGER NOT NULL DEFAULT 0, message TEXT,
  owner TEXT, heartbeat_at TEXT, started_at TEXT NOT NULL, completed_at TEXT);
CREATE TABLE IF NOT EXISTS run_sources (run_id INTEGER NOT NULL REFERENCES runs(id), source_id TEXT NOT NULL REFERENCES sources(id), status TEXT NOT NULL DEFAULT 'running', listed INTEGER NOT NULL DEFAULT 0, message TEXT, completed_at TEXT, PRIMARY KEY (run_id, source_id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, run_id INTEGER NOT NULL REFERENCES runs(id), source_id TEXT NOT NULL REFERENCES sources(id), site TEXT NOT NULL, url TEXT NOT NULL, item_key TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL, payload TEXT,
  status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0, consecutive_failures INTEGER NOT NULL DEFAULT 0, lease_token TEXT, lease_until TEXT, next_attempt_at TEXT, last_error TEXT, last_error_code TEXT, started_at TEXT, completed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (run_id, url, item_key));
CREATE INDEX IF NOT EXISTS tasks_claim ON tasks (run_id, site, status, next_attempt_at);
CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id), number INTEGER NOT NULL, started_at TEXT NOT NULL, finished_at TEXT, duration_ms INTEGER, outcome TEXT, http_status INTEGER, error_code TEXT, message TEXT, next_attempt_at TEXT, UNIQUE (task_id, number));
CREATE TABLE IF NOT EXISTS bodies (hash TEXT PRIMARY KEY, gzip BLOB NOT NULL, bytes INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pages (id INTEGER PRIMARY KEY, run_id INTEGER NOT NULL REFERENCES runs(id), task_id INTEGER REFERENCES tasks(id), source_id TEXT NOT NULL REFERENCES sources(id), url TEXT NOT NULL, fetched_at TEXT NOT NULL, http_status INTEGER NOT NULL, content_type TEXT NOT NULL,
  content_hash TEXT NOT NULL, print TEXT NOT NULL, body_hash TEXT REFERENCES bodies(hash), parser TEXT NOT NULL, UNIQUE (run_id, url, content_hash));
CREATE INDEX IF NOT EXISTS pages_print ON pages (url, print);
CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(id), external_id TEXT NOT NULL, url TEXT NOT NULL, title TEXT NOT NULL, content_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'discovered',
  first_run INTEGER NOT NULL REFERENCES runs(id), last_run INTEGER NOT NULL REFERENCES runs(id), missed INTEGER NOT NULL DEFAULT 0, position INTEGER, detail_id INTEGER, gone INTEGER NOT NULL DEFAULT 0, off TEXT, off_by TEXT, off_start TEXT, off_end TEXT, first_seen_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (source_id, external_id));
CREATE INDEX IF NOT EXISTS items_state ON items (source_id, status);
CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id), run_id INTEGER NOT NULL REFERENCES runs(id), page_id INTEGER NOT NULL REFERENCES pages(id), number INTEGER NOT NULL, content_hash TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (item_id, number), UNIQUE (item_id, content_hash));
CREATE TABLE IF NOT EXISTS detail_versions (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id), version_id INTEGER NOT NULL REFERENCES versions(id), run_id INTEGER NOT NULL REFERENCES runs(id), page_id INTEGER NOT NULL REFERENCES pages(id), number INTEGER NOT NULL, content_hash TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (item_id, number), UNIQUE (item_id, content_hash));
CREATE TABLE IF NOT EXISTS occurrences (run_id INTEGER NOT NULL REFERENCES runs(id), item_id INTEGER NOT NULL REFERENCES items(id), page_id INTEGER NOT NULL REFERENCES pages(id), position INTEGER, title TEXT NOT NULL, found_at TEXT NOT NULL, PRIMARY KEY (run_id, item_id, page_id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS occurrences_item ON occurrences (item_id, position);
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, start_day TEXT NOT NULL, end_day TEXT NOT NULL, hours TEXT, place TEXT, lat REAL, lon REAL, fee TEXT, free INTEGER, district TEXT NOT NULL, address TEXT, publisher TEXT, wide INTEGER NOT NULL DEFAULT 0, names TEXT, links TEXT,
  state TEXT NOT NULL CHECK (state IN ('open', 'cancelled', 'postponed', 'ended', 'gone')), before_start TEXT, before_end TEXT, content_hash TEXT NOT NULL, version INTEGER NOT NULL, first_day TEXT NOT NULL, last_day TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_state ON events (state, district, start_day);
CREATE TABLE IF NOT EXISTS event_versions (id INTEGER PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), number INTEGER NOT NULL, content_hash TEXT NOT NULL, data TEXT NOT NULL, sources TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (event_id, number));
CREATE TABLE IF NOT EXISTS event_sources (event_id TEXT NOT NULL REFERENCES events(id), source_id TEXT NOT NULL, external_id TEXT NOT NULL, item_id INTEGER REFERENCES items(id), version_id INTEGER REFERENCES versions(id), detail_version_id INTEGER REFERENCES detail_versions(id), first_day TEXT NOT NULL, last_day TEXT NOT NULL, PRIMARY KEY (event_id, source_id, external_id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS event_sources_item ON event_sources (item_id);
CREATE TABLE IF NOT EXISTS places (id TEXT PRIMARY KEY, kind TEXT NOT NULL, district TEXT NOT NULL, name_ko TEXT NOT NULL, name_en TEXT, name_ja TEXT, name_de TEXT, lat REAL, lon REAL, spot_by TEXT, hours TEXT, closed TEXT, fee INTEGER, way TEXT, street TEXT, links TEXT, lot TEXT, source TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('open', 'gone')), content_hash TEXT NOT NULL, version INTEGER NOT NULL, first_day TEXT NOT NULL, last_day TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS places_kind ON places (state, kind, district);
CREATE TABLE IF NOT EXISTS place_versions (id INTEGER PRIMARY KEY, place_id TEXT NOT NULL REFERENCES places(id), number INTEGER NOT NULL, content_hash TEXT NOT NULL, data TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (place_id, number));
CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY, name TEXT NOT NULL, day TEXT NOT NULL, status TEXT NOT NULL, message TEXT, started_at TEXT NOT NULL, completed_at TEXT);
CREATE TABLE IF NOT EXISTS notes (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS ai_calls (
  id INTEGER PRIMARY KEY,
  day TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  edition INTEGER NOT NULL,
  input_hash TEXT NOT NULL,
  batch_size INTEGER NOT NULL,
  status TEXT NOT NULL,
  http_status INTEGER,
  finish_reason TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  estimated_cost_usd REAL,
  latency_ms INTEGER NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_calls_day ON ai_calls (day, provider);
${kept.flatMap(table => ['UPDATE', 'DELETE'].map(act => `CREATE TRIGGER IF NOT EXISTS ${table}_${act.toLowerCase()} BEFORE ${act} ON ${table} BEGIN SELECT RAISE(ABORT, '판본과 원문은 덧붙이기만 한다'); END;`)).join('\n')}
`;
export const tables = ['sources', 'runs', 'run_sources', 'tasks', 'attempts', 'bodies', 'pages', 'items', 'versions', 'detail_versions', 'occurrences', 'events', 'event_versions', 'event_sources', 'places', 'place_versions', 'jobs', 'notes', 'ai_calls'];
