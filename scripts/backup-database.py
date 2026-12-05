"""Save a dump, restore it on a disposable PostgreSQL and compare every row, constraint, index and function.

DATABASE_URL=<DB 소유자의 직접 연결> python3 scripts/backup-database.py <파일.dump>   새 백업을 만들고 복원해 본다
운영: vercel env run -e production -- python3 scripts/backup-database.py <파일.dump>   (LQ_NEON_DATABASE_URL_UNPOOLED를 먼저 쓴다)
python3 scripts/backup-database.py <파일.dump>                                       있는 백업을 복원해 본다
DATABASE_URL=<새 DB 소유자의 직접 연결> python3 scripts/backup-database.py --into <파일.dump>
                                         드리즐로 만든 빈 새 DB에 백업의 행을 넣고 원본과 같은지 대조한다(계정 이전)
도구와 일회용 DB는 서버(복원할 때는 백업한 서버)의 주 판본인 Homebrew postgresql@<주 판본>을 쓴다.
"""
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import time
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "verification"))
sys.dont_write_bytecode = True
PG = runpy.run_path(str(ROOT / "verification/check-postgres.py"))
PSQL = ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"]

# One query per table. The sum does not depend on row order.
ROWS = r"""SET timezone = 'UTC'; SET extra_float_digits = 1; SET datestyle = 'ISO';
SELECT format('SELECT %L, count(*), coalesce(sum((''x'' || left(md5(t::text), 15))::bit(60)::bigint), 0) FROM %s t', 'rows ' || relname, oid::regclass)
FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relpersistence = 'p' \gexec
SELECT 'constraint', conrelid::regclass, conname, convalidated, pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace = 'public'::regnamespace;
SELECT 'index', indexdef FROM pg_indexes WHERE schemaname = 'public';
SELECT 'function', oid::regprocedure, md5(pg_get_functiondef(oid)) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prokind = 'f';
"""


def connection(url):
    """Keeps the password out of the process list."""
    parts, query = urlsplit(url), parse_qs(urlsplit(url).query)
    values = {"PGHOST": parts.hostname, "PGPORT": parts.port, "PGUSER": parts.username, "PGPASSWORD": parts.password,
              "PGDATABASE": parts.path.lstrip("/"), **{"PG" + key.replace("_", "").upper(): value[0] for key, value in query.items()}}
    return {**PG["ENV"], **{key: unquote(str(value)) for key, value in values.items() if value}}


def version(text):
    """'18.7 (3190d2f)' or 'pg_dump (PostgreSQL) 18.3 (Homebrew)' -> (18, 7)."""
    major, minor = re.search(r"(\d+)\.(\d+)", text).groups()
    return int(major), int(minor)


def server_tools(env):
    """pg_dump refuses a server of a newer major version, and the disposable restore runs the same major as the source."""
    found = subprocess.run([*PSQL, "-c", "SHOW server_version"], env=env, text=True, capture_output=True)
    if found.returncode:
        raise SystemExit("DB에 연결하지 못했습니다.")  # psql's message can carry the host or the user
    server = version(found.stdout)
    return PG["with_postgres"](env, server[0]), server


def save(target, url):
    """The dump and the row counts read one snapshot, so the service can keep running."""
    env, server = server_tools(connection(url))
    tool = version(subprocess.run(["pg_dump", "--version"], env=env, text=True, capture_output=True, check=True).stdout)
    if tool < server:
        print(f"pg_dump {tool[0]}.{tool[1]}이 서버 {server[0]}.{server[1]}보다 낮습니다. 서버가 열에 붙인 판본(pg_attver)은 복원할 때 뺍니다.")
    with subprocess.Popen(PSQL, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as source:
        source.stdin.write("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT pg_export_snapshot();\n")
        source.stdin.flush()
        snapshot = source.stdout.readline().strip()
        with os.fdopen(os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as file:
            subprocess.run(["pg_dump", "-Fc", "-n", "public", "--no-unlogged-table-data", "--snapshot", snapshot], env=env, stdout=file, check=True)
        facts = source.communicate(ROWS)[0]
    if source.returncode:
        raise SystemExit("원본 DB를 읽지 못했습니다.")
    target.with_suffix(".txt").write_text(facts)


# PostgreSQL 18.7 keeps a version for each column in attoptions as pg_attver (CVE-2026-6460). pg_dump 18.7 leaves it out, an older
# pg_dump 18 writes it as ALTER TABLE ONLY … ALTER COLUMN … SET (pg_attver=…), and no server takes that from DDL: pg_restore stops at
# `unrecognized parameter "pg_attver"`. The restoring server keeps its own versions, so the option goes from the schema; rows,
# constraints, indexes and functions are compared as before.
COLUMN_OPTIONS = re.compile(r"(ALTER TABLE ONLY .+ ALTER COLUMN .+ SET \()([^()]*)(\);)")
COLUMN_VERSION = re.compile(r"pg_attver=\d+")


def without_column_versions(schema):
    kept, dropped = [], 0
    for line in schema.splitlines(keepends=True):
        if found := COLUMN_OPTIONS.fullmatch(line.rstrip("\n")):
            options = found[2].split(", ")
            others = [option for option in options if not COLUMN_VERSION.fullmatch(option)]
            dropped += len(options) - len(others)
            if not others:
                continue
            line = found[1] + ", ".join(others) + found[3] + "\n"
        kept.append(line)
    return "".join(kept), dropped


def dump_major(dump):
    """The major version of the server the dump came from, read from the archive header."""
    listed = subprocess.run(["pg_restore", "-l", str(dump)], env=PG["ENV"], text=True, capture_output=True)
    found = re.search(r"Dumped from database version: (\d+)", listed.stdout)
    if not found:
        raise SystemExit(f"백업을 읽지 못했습니다: {listed.stderr.strip()[:200]}")
    return int(found[1])


def restore(dump):
    """The schema goes in through psql without the column versions; the rows and the post-data through pg_restore."""
    major = dump_major(dump)
    with PG["disposable_database"](major=major) as socket:
        env = PG["with_postgres"]({**PG["ENV"], "PGHOST": str(socket), "PGDATABASE": "postgres"}, major)
        subprocess.run([*PSQL, "-c", "DROP SCHEMA public"], env=env, check=True)
        command = ["pg_restore", "--no-owner", "--no-acl", "--exit-on-error"]
        schema = subprocess.run([*command, "--section=pre-data", "-f", "-", str(dump)], env=env, text=True, check=True,
                                stdout=subprocess.PIPE).stdout
        schema, dropped = without_column_versions(schema)
        subprocess.run(PSQL, input=schema, text=True, env=env, check=True, stdout=subprocess.DEVNULL)
        subprocess.run([*command, "--section=data", "--section=post-data", "-d", "postgres", str(dump)], env=env, check=True)
        found = subprocess.run(PSQL, input=ROWS, text=True, env=env, check=True, stdout=subprocess.PIPE).stdout
        return found, f"PostgreSQL {major}에 복원했습니다." + (f" 열 판본(pg_attver) {dropped}개를 뺐습니다." if dropped else "")


# The rows of a dump into a database drizzle built: the same schema, so only rows move. Foreign keys go for the load and come back
# checked, since a table can point at itself (places, source_snapshots) in any row order. One transaction: a failure leaves it empty.
# A new database that already holds participants is refused.
INTO_BEFORE = r"""\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '10s';
SELECT pg_catalog.set_config('search_path', '', false);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.program_participations) OR EXISTS (SELECT 1 FROM public.quest_issues) OR EXISTS (SELECT 1 FROM public.evidence_files) THEN
    RAISE EXCEPTION 'The new database already holds participants';
  END IF;
END $$;
CREATE TEMP TABLE lq_foreign_keys ON COMMIT DROP AS
  SELECT conrelid::regclass::text AS tab, conname, pg_get_constraintdef(oid) AS def FROM pg_catalog.pg_constraint
  WHERE contype = 'f' AND connamespace = 'public'::regnamespace;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT * FROM lq_foreign_keys LOOP EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tab, r.conname); END LOOP;
  EXECUTE (SELECT 'TRUNCATE ' || string_agg(oid::regclass::text, ', ') || ' RESTART IDENTITY' FROM pg_catalog.pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind = 'r');
END $$;
"""
INTO_AFTER = r"""
SELECT pg_catalog.set_config('search_path', '', false);
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT * FROM lq_foreign_keys LOOP EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', r.tab, r.conname, r.def); END LOOP;
END $$;
COMMIT;
"""


def into(dump, url):
    """The new database must already have the dump's schema: its constraints, indexes and functions match the backup's."""
    env = server_tools(connection(url))[0]
    expected = dump.with_suffix(".txt").read_text().splitlines()
    schema = subprocess.run(PSQL, input=ROWS, text=True, env=env, check=True, stdout=subprocess.PIPE).stdout.splitlines()
    differ = sorted(set(line for line in expected if not line.startswith("rows ")) ^ set(line for line in schema if not line.startswith("rows ")))
    if differ:
        for line in differ[:20]:
            print(("백업 " if line in expected else "새 DB ") + line)
        raise SystemExit("새 DB의 스키마가 백업과 다릅니다. 같은 판본까지 npm run db:migrate를 실행한 빈 DB에만 넣습니다.")
    rows = subprocess.run(["pg_restore", "--data-only", "--no-owner", "--no-acl", "-f", "-", str(dump)], env=env, check=True,
                          stdout=subprocess.PIPE).stdout
    subprocess.run(["psql", "-Xq", "-v", "ON_ERROR_STOP=1"], input=INTO_BEFORE.encode() + rows + INTO_AFTER.encode(), env=env,
                   check=True, stdout=subprocess.DEVNULL)
    return subprocess.run(PSQL, input=ROWS, text=True, env=env, check=True, stdout=subprocess.PIPE).stdout


def owner_connection():
    """The owner's direct connection, as scripts/owner-connection.mjs takes it: under `vercel env run -e production` the Neon
    integration's LQ_NEON_DATABASE_URL_UNPOOLED, where DATABASE_URL is the web role's pooled address; otherwise DATABASE_URL."""
    return os.environ.get("LQ_NEON_DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")


def main():
    moving = sys.argv[1:2] == ["--into"]
    arguments = sys.argv[2:] if moving else sys.argv[1:]
    if len(arguments) != 1 or ROOT in Path(arguments[0]).resolve().parents or (moving and not owner_connection()):
        raise SystemExit(__doc__.split("\n", 2)[2] + "백업은 저장소 밖에 둔다.")
    dump, began, note = Path(arguments[0]).resolve(), time.perf_counter(), ""
    if moving:
        found = into(dump, owner_connection())
    else:
        if url := owner_connection():
            save(dump, url)
        found, note = restore(dump)
    expected, found = sorted(dump.with_suffix(".txt").read_text().splitlines()), sorted(found.splitlines())
    if expected != found:
        for line in sorted(set(expected) ^ set(found))[:40]:
            print(("원본 " if line in expected else "복원 ") + line)
        raise SystemExit(("새 DB" if moving else "복원한 DB") + "가 원본과 다릅니다.")
    rows = [line.split("|") for line in found if line.startswith("rows ")]
    print(("새 DB에 넣었습니다. " if moving else "") +
          f"테이블 {len(rows)}개의 행 {sum(int(row[1]) for row in rows)}개와 제약·인덱스·함수 {len(found) - len(rows)}개가 원본과 같습니다. "
          f"백업 {dump.stat().st_size:,}바이트, {time.perf_counter() - began:.1f}초. " + note)


if __name__ == "__main__":
    main()
