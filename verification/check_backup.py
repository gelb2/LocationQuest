"""Back up the tested database while rows are being added, restore it, then look for a changed row count."""
import os
from pathlib import Path
import re
import runpy
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parent.parent
PG = runpy.run_path(str(ROOT / "verification/check-postgres.py"))


def check_column_versions(database_url, run, folder):
    """A PostgreSQL 18.7 server keeps a version per column in attoptions (pg_attver); a pg_dump 18 older than 18.7 writes it as
    ALTER COLUMN … SET (pg_attver=…), which no server takes. The 2026-12-06 production backup stopped there. Here the option is
    written into the catalog of a database of its own, as the newer server would, next to an option DDL does take (n_distinct)."""
    url = database_url.replace("/postgres?", "/lq_column_versions?")
    sql = lambda text, target=url: subprocess.run(["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", target], input=text, text=True,
                                                  env=PG["ENV"], check=True, capture_output=True).stdout.strip()
    sql("CREATE DATABASE lq_column_versions", database_url)
    try:
        sql("""CREATE TABLE marked (marked_id int PRIMARY KEY, note text NOT NULL);
               INSERT INTO marked SELECT n, 'row ' || n FROM generate_series(1, 50) n;
               UPDATE pg_attribute SET attoptions = ARRAY['pg_attver=27823360'] WHERE attrelid = 'marked'::regclass AND attname = 'marked_id';
               UPDATE pg_attribute SET attoptions = ARRAY['n_distinct=40', 'pg_attver=27823360'] WHERE attrelid = 'marked'::regclass AND attname = 'note';""")
        tool = tuple(map(int, re.search(r"(\d+)\.(\d+)", subprocess.run(["pg_dump", "--version"], env=PG["ENV"], text=True,
                                                                          capture_output=True, check=True).stdout).groups()))
        dump = Path(folder) / "versions.dump"
        saved = run(dump, DATABASE_URL=url)
        assert saved.returncode == 0, saved.stdout + saved.stderr
        written = subprocess.run(["pg_restore", "--section=pre-data", "-f", "-", str(dump)], env=PG["ENV"], text=True,
                                 capture_output=True, check=True).stdout
        if tool < (18, 7):  # pg_dump 18.7 leaves pg_attver out
            assert "SET (pg_attver=27823360);" in written and "열 판본(pg_attver) 2개를 뺐습니다." in saved.stdout, saved.stdout
            with PG["disposable_database"]() as socket:
                sql("DROP SCHEMA public", f"postgresql:///postgres?host={socket}")
                plain = subprocess.run(["pg_restore", "--no-owner", "--no-acl", "--exit-on-error", "-h", str(socket), "-d", "postgres",
                                        str(dump)], env=PG["ENV"], text=True, capture_output=True)
            assert plain.returncode and 'unrecognized parameter "pg_attver"' in plain.stderr, plain.stderr
        restored = run(dump)
        assert restored.returncode == 0 and "테이블 1개의 행 50개" in restored.stdout, restored.stdout + restored.stderr
        return saved.stdout.strip()
    finally:
        sql("DROP DATABASE lq_column_versions", database_url)


def check_other_major(run, folder):
    """The tools follow the server: a PostgreSQL 16 database is dumped by pg_dump 16 and restored on a disposable 16."""
    with PG["disposable_database"](major=16) as socket:
        url = f"postgresql://{PG['ENV'].get('USER', 'postgres')}@localhost/postgres?host={socket}"
        subprocess.run(["psql", "-XqAt", "-v", "ON_ERROR_STOP=1", url, "-c", "CREATE TABLE kept AS SELECT generate_series(1, 7) n"],
                       env=PG["ENV"], check=True, capture_output=True)
        saved = run(Path(folder) / "sixteen.dump", DATABASE_URL=url)
    assert saved.returncode == 0 and "PostgreSQL 16에 복원했습니다." in saved.stdout, saved.stdout + saved.stderr
    missing = subprocess.run(["python3", "scripts/backup-database.py", str(Path(folder) / "sixteen.dump")], cwd=ROOT, text=True,
                             capture_output=True, env={**os.environ, "LOCATIONQUEST_PG_MAJOR": "99"})
    assert missing.returncode and "PostgreSQL 99 도구가 없습니다." in missing.stderr, missing.stderr
    return saved.stdout.strip()


def check_backup(query, database_url):
    def run(dump, **env):
        kept = {key: value for key, value in os.environ.items() if key != "DATABASE_URL"}
        return subprocess.run(["python3", "scripts/backup-database.py", str(dump)], cwd=ROOT, env={**kept, **env},
                              text=True, capture_output=True, timeout=60)

    with tempfile.TemporaryDirectory(prefix="lq-backup-") as folder:
        dump, done = Path(folder) / "db.dump", threading.Event()

        def keep_writing():
            while not done.is_set():
                query("INSERT INTO accounts DEFAULT VALUES")

        writer = threading.Thread(target=keep_writing)
        writer.start()
        try:
            saved = run(dump, DATABASE_URL=database_url)
        finally:
            done.set()
            writer.join()
        assert saved.returncode == 0, saved.stdout + saved.stderr
        assert dump.stat().st_mode & 0o777 == 0o600
        assert run(dump, DATABASE_URL=database_url).returncode != 0  # an existing backup is never overwritten
        assert run(dump).returncode == 0
        facts = dump.with_suffix(".txt")
        lines = facts.read_text().splitlines()
        facts.write_text("\n".join(line for line in lines if not line.startswith("constraint|accounts|")))
        changed = run(dump)
        assert changed.returncode == 1 and "복원 constraint|accounts|" in changed.stdout
        assert run(ROOT / "inside.dump", DATABASE_URL=database_url).returncode == 1 and not (ROOT / "inside.dump").exists()
        # Under `vercel env run -e production`: DATABASE_URL is the web role's pooled address, the Neon integration's
        # LQ_NEON_DATABASE_URL_UNPOOLED the owner's direct one. The owner's is used, and the address is never printed.
        pooled = "postgresql://web:not-for-the-log@ep-fixture-pooler.example.invalid/neondb"
        owner = run(dump.with_name("owner.dump"), DATABASE_URL=pooled, LQ_NEON_DATABASE_URL_UNPOOLED=database_url, VERCEL="1")
        assert owner.returncode == 0 and "not-for-the-log" not in owner.stdout + owner.stderr, owner.stdout + owner.stderr
        print("쓰기가 이어지는 동안 백업했습니다. " + saved.stdout.strip())
        print("열 판본이 붙은 DB: " + check_column_versions(database_url, run, folder))
        print("PostgreSQL 16 DB: " + check_other_major(run, folder))
