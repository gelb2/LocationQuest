"""Save a dump, restore it on a disposable PostgreSQL and compare every row, constraint, index and function.

DATABASE_URL=<DB 소유자의 직접 연결> python3 scripts/backup-database.py <파일.dump>   새 백업을 만들고 복원해 본다
python3 scripts/backup-database.py <파일.dump>                                       있는 백업을 복원해 본다
"""
import os
from pathlib import Path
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


def save(target, url):
    """The dump and the row counts read one snapshot, so the service can keep running."""
    env = connection(url)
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


def restore(dump):
    with PG["disposable_database"]() as socket:
        env = {**PG["ENV"], "PGHOST": str(socket), "PGDATABASE": "postgres"}
        subprocess.run([*PSQL, "-c", "DROP SCHEMA public"], env=env, check=True)
        subprocess.run(["pg_restore", "--no-owner", "--no-acl", "--exit-on-error", "-d", "postgres", str(dump)], env=env, check=True)
        return subprocess.run(PSQL, input=ROWS, text=True, env=env, check=True, stdout=subprocess.PIPE).stdout


def main():
    if len(sys.argv) != 2 or ROOT in Path(sys.argv[1]).resolve().parents:
        raise SystemExit(__doc__.split("\n", 2)[2] + "백업은 저장소 밖에 둔다.")
    dump, began = Path(sys.argv[1]).resolve(), time.perf_counter()
    if url := os.environ.get("DATABASE_URL"):
        save(dump, url)
    expected, found = (sorted(text.splitlines()) for text in (dump.with_suffix(".txt").read_text(), restore(dump)))
    if expected != found:
        for line in sorted(set(expected) ^ set(found))[:40]:
            print(("원본 " if line in expected else "복원 ") + line)
        raise SystemExit("복원한 DB가 원본과 다릅니다.")
    rows = [line.split("|") for line in found if line.startswith("rows ")]
    print(f"테이블 {len(rows)}개의 행 {sum(int(row[1]) for row in rows)}개와 제약·인덱스·함수 {len(found) - len(rows)}개가 원본과 같습니다. "
          f"백업 {dump.stat().st_size:,}바이트, {time.perf_counter() - began:.1f}초.")


if __name__ == "__main__":
    main()
