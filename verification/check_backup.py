"""Back up the tested database while rows are being added, restore it, then look for a changed row count."""
import os
from pathlib import Path
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parent.parent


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
