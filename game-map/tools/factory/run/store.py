"""The run's state (design chapter 1.14 and 3.2) in F/run/state.sqlite, and the file evidence every result row must carry (chapter 20, item 12).

A result row's `evidence` is a JSON list of {"path": <path under F>, "sha256": <full hash of the file's bytes>}. A row whose file is missing or whose hash differs
counts as 실패 wherever it is shown. A long list is a manifest file under run/evidence/ that holds the list; the row then names the manifest.
A check that has no row is `안 함`. Nothing in this file turns `안 함` into `통과`."""
import hashlib
import json
import sqlite3
import threading
from datetime import datetime
from pathlib import Path

from paths import CHECKS, F, STATE

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs(run_id TEXT PRIMARY KEY, zone TEXT, started TEXT, ended TEXT, code TEXT, options TEXT);
CREATE TABLE IF NOT EXISTS stage_results(run_id TEXT, zone TEXT, stage INTEGER CHECK(stage BETWEEN 1 AND 7), check_id TEXT,
  result TEXT CHECK(result IN ('통과','실패','대기')), value TEXT, evidence TEXT, at TEXT, PRIMARY KEY(run_id, zone, stage, check_id));
CREATE TABLE IF NOT EXISTS buildings(key TEXT PRIMARY KEY, tile TEXT, zone TEXT, class TEXT CHECK(class IN ('일반','명소','주요')),
  state TEXT CHECK(state IN ('대기','대조','결정','생성','검증','발행')), input_hash TEXT, attempts INTEGER DEFAULT 0,
  reason TEXT, reason_count INTEGER DEFAULT 0, order_no INTEGER, updated TEXT);
CREATE TABLE IF NOT EXISTS attempts(key TEXT, attempt INTEGER, reason TEXT, change TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS source_use(run_id TEXT, source TEXT, layer TEXT, rows_read INTEGER, in_zone INTEGER, values_adopted INTEGER, PRIMARY KEY(run_id, source, layer));
CREATE TABLE IF NOT EXISTS agent_calls(call_id TEXT PRIMARY KEY, role TEXT, landmark TEXT, model TEXT, started TEXT, ended TEXT, exit_code INTEGER, usage TEXT, reason TEXT);
CREATE TABLE IF NOT EXISTS units(zone TEXT, module TEXT, tile TEXT, input_hash TEXT, state TEXT, attempts INTEGER DEFAULT 0, reason TEXT, reason_count INTEGER DEFAULT 0,
  output_hash TEXT, origin TEXT, at TEXT, seconds REAL, PRIMARY KEY(zone, module, tile));
CREATE TABLE IF NOT EXISTS queue(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT CHECK(kind IN ('recheck','fix')), ident TEXT UNIQUE, name TEXT, key TEXT, zone TEXT,
  origin TEXT, part TEXT, parent INTEGER, state TEXT CHECK(state IN ('대기','진행','수리','끝','실패')) DEFAULT '대기', verdict TEXT, reason TEXT, attempts INTEGER DEFAULT 0,
  steps TEXT, wrong TEXT, commit_ref TEXT, created TEXT, updated TEXT);
CREATE INDEX IF NOT EXISTS buildings_zone ON buildings(zone, state);
"""


def now():
    return datetime.now().astimezone().isoformat(timespec="seconds")


def file_sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def rel(path):
    path = Path(path).resolve()
    try:
        return str(path.relative_to(F.resolve()))
    except ValueError:
        return str(path)


def evidence_of(paths):
    """The evidence list of existing files. A missing file is an error: a result cannot rest on a file that is not there."""
    out = []
    for path in paths:
        path = Path(path)
        if not path.is_file():
            raise FileNotFoundError(f"근거 파일이 없다: {path}")
        out.append({"path": rel(path), "sha256": file_sha(path)})
    return out


def evidence_problem(text):
    """None when every named file exists with the recorded hash (manifests are followed), else the first problem."""
    try:
        items = json.loads(text) if text else []
    except json.JSONDecodeError:
        return "근거가 목록이 아님"
    if not items:
        return "근거 파일이 없음"
    for item in items:
        path = F / item["path"] if not Path(item["path"]).is_absolute() else Path(item["path"])
        if not path.is_file():
            return f"근거 파일 없음 {item['path']}"
        if file_sha(path) != item["sha256"]:
            return f"근거 해시 다름 {item['path']}"
        if item["path"].startswith("run/evidence/") and item["path"].endswith(".json"):
            try:
                inner = json.loads(path.read_text()).get("files")
            except (json.JSONDecodeError, AttributeError):
                inner = None
            if inner:
                problem = evidence_problem(json.dumps(inner))
                if problem:
                    return problem
    return None


class Store:
    def __init__(self, path=STATE):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, timeout=60, check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(SCHEMA)
        if "seconds" not in [row[1] for row in self.db.execute("PRAGMA table_info(units)")]:
            self.db.execute("ALTER TABLE units ADD COLUMN seconds REAL")
        self.lock = threading.RLock()

    def one(self, sql, *args):
        with self.lock:
            return self.db.execute(sql, args).fetchone()

    def all(self, sql, *args):
        with self.lock:
            return self.db.execute(sql, args).fetchall()

    def do(self, sql, *args):
        with self.lock:
            self.db.execute(sql, args)

    def many(self, sql, rows):
        with self.lock:
            self.db.execute("BEGIN")
            self.db.executemany(sql, rows)
            self.db.execute("COMMIT")

    # runs
    def open_run(self, zone, options, code, make_id):
        """The zone's unfinished run if there is one (a stopped run goes on under its own number), else a new run."""
        row = self.one("SELECT run_id, options FROM runs WHERE zone=? AND ended IS NULL ORDER BY started DESC LIMIT 1", zone)
        if row:
            return row["run_id"], True
        run_id = make_id()
        self.do("INSERT INTO runs(run_id, zone, started, ended, code, options) VALUES(?,?,?,?,?,?)", run_id, zone, now(), None, code, json.dumps(options, ensure_ascii=False))
        return run_id, False

    def close_run(self, run_id, code):
        self.do("UPDATE runs SET ended=?, code=? WHERE run_id=?", now(), code, run_id)

    # results
    def record(self, run_id, zone, stage, check, result, value, files):
        """Writes one result row with its evidence files. A pass or a fail needs at least one file."""
        if result in ("통과", "실패") and not files:
            raise ValueError(f"{check}: 근거 파일 없이 {result}를 적을 수 없다")
        self.do("INSERT OR REPLACE INTO stage_results VALUES(?,?,?,?,?,?,?,?)", run_id, zone, stage, check, result, str(value) if value is not None else None,
                json.dumps(evidence_of(files), ensure_ascii=False), now())

    def results(self, zone, run_id=None):
        """Latest row per check of the zone: from `run_id` if given, else from the zone's newest run that has the row."""
        if run_id:
            rows = self.all("SELECT * FROM stage_results WHERE zone=? AND run_id=?", zone, run_id)
        else:
            rows = self.all("SELECT s.* FROM stage_results s JOIN runs r ON r.run_id=s.run_id WHERE s.zone=? ORDER BY r.started, s.at", zone)
        latest = {}
        for row in rows:
            latest[row["check_id"]] = row
        return latest

    def table(self, zone, run_id=None):
        """[(check, result, value, problem)] for every check of checks.json: the row's result, or `안 함` without a row, or `실패` when its evidence no longer holds."""
        rows = self.results(zone, run_id)
        out = []
        for check in CHECKS["checks"]:
            row = rows.get(check["id"])
            if not row:
                out.append({**check, "result": "안 함", "value": None, "problem": None, "at": None})
                continue
            problem = evidence_problem(row["evidence"])
            out.append({**check, "result": "실패" if problem else row["result"], "value": row["value"], "problem": problem, "at": row["at"]})
        return out
