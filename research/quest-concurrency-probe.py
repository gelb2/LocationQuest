"""Exercise a proposed assignment and reward rule in an isolated local PostgreSQL."""
import concurrent.futures
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import time

SCHEMA = """
CREATE TABLE attempts (
  run_id integer NOT NULL,
  participant integer NOT NULL,
  quest_key text NOT NULL,
  state text NOT NULL DEFAULT 'offered',
  PRIMARY KEY (run_id, participant, quest_key)
);
CREATE UNIQUE INDEX one_active_attempt ON attempts (run_id, participant)
  WHERE state IN ('offered','active','pending');
CREATE TABLE winners (
  event_id integer NOT NULL,
  award_slot integer NOT NULL,
  participant integer NOT NULL,
  PRIMARY KEY (event_id, award_slot)
);
CREATE TABLE claims (
  event_id integer NOT NULL,
  award_slot integer NOT NULL,
  participant integer NOT NULL,
  PRIMARY KEY (event_id, award_slot),
  FOREIGN KEY (event_id, award_slot) REFERENCES winners
);
INSERT INTO winners VALUES (1, 1, 10);
"""


def main():
    with tempfile.TemporaryDirectory(prefix="lq-pg-") as dirname:
        root = Path(dirname)
        data = root / "data"
        env = {key: value for key, value in os.environ.items() if not key.startswith("PG")}
        control = ["pg_ctl", "-D", str(data)]
        subprocess.run(["initdb", "-D", str(data), "-A", "trust", "--no-locale"],
                       env=env, check=True, capture_output=True, timeout=25)
        with (data / "postgresql.conf").open("a") as config:
            config.write(f"\nlisten_addresses = ''\nunix_socket_directories = '{root}'\n"
                         "unix_socket_permissions = 0700\n")
        try:
            subprocess.run([*control, "-l", str(root / "pg.log"), "-w", "start"],
                           env=env, check=True, capture_output=True, timeout=20)
            psql = ["psql", "-XqAt", "-h", str(root), "-d", "postgres",
                    "-v", "ON_ERROR_STOP=1"]

            def query(sql, label="lq-probe"):
                return subprocess.check_output(
                    psql, input=sql, text=True, timeout=12,
                    env={**env, "PGAPPNAME": label}).strip()

            def race(first, second):
                # Hold the first insert until pg_stat_activity confirms that the
                # second connection is waiting on its conflicting transaction.
                ready = threading.Event()
                with subprocess.Popen(psql, env=env, stdin=subprocess.PIPE,
                                      stdout=subprocess.PIPE, text=True) as owner:
                    try:
                        owner.stdin.write(f"BEGIN;\n{first}\nSELECT 'ready';\n")
                        owner.stdin.flush()

                        def wait_ready():
                            if owner.stdout.readline().strip() == "ready":
                                ready.set()

                        reader = threading.Thread(target=wait_ready)
                        reader.start()
                        if not ready.wait(5):
                            owner.kill()
                            reader.join()
                            raise RuntimeError("First transaction did not begin")
                        reader.join()
                        with concurrent.futures.ThreadPoolExecutor(1) as pool:
                            waiter = pool.submit(query, second, "lq-probe-waiter")
                            try:
                                for _ in range(100):
                                    if query("""SELECT count(*) FROM pg_stat_activity
                                        WHERE application_name='lq-probe-waiter'
                                        AND wait_event_type='Lock';""") == "1":
                                        break
                                    if waiter.done():
                                        raise RuntimeError("Second transaction did not block")
                                    time.sleep(0.02)
                                else:
                                    raise RuntimeError("Did not observe lock wait")
                            finally:
                                owner.stdin.write("COMMIT;\n")
                                owner.stdin.flush()
                            if waiter.result(timeout=5):
                                raise RuntimeError("Duplicate insert produced a row")
                    finally:
                        owner.stdin.close()
                        owner.wait(timeout=5)
                    assert owner.returncode == 0

            def issue(participant, quest_key):
                return (f"INSERT INTO attempts (run_id, participant, quest_key) "
                        f"VALUES (1, {participant}, '{quest_key}') "
                        "ON CONFLICT DO NOTHING")

            def claim(participant):
                return (f"INSERT INTO claims SELECT * FROM winners "
                        f"WHERE event_id=1 AND award_slot=1 AND participant={participant} "
                        "ON CONFLICT DO NOTHING")

            query(SCHEMA)
            checks = []

            def record(name, actual, expected):
                if actual != expected:
                    raise RuntimeError(f"{name}: expected {expected!r}, got {actual!r}")
                checks.append({"test": name, "result": actual})

            for candidate in ["photo-sign:site-a", "visit:site-b"]:
                race(issue(10, "photo-sign:site-a") + ";",
                     issue(10, candidate) + " RETURNING quest_key;")
                record(f"concurrent assignment vs {candidate}",
                       query("SELECT count(*) FROM attempts;"), "1")
                query("TRUNCATE attempts;")

            query(issue(10, "photo-sign:site-a") + ";")
            query("UPDATE attempts SET state='passed';")
            record("completed quest reuse by same participant",
                   query(issue(10, "photo-sign:site-a") + " RETURNING quest_key;"), "")
            record("different quest after completion",
                   query(issue(10, "visit:site-b") + " RETURNING quest_key;"), "visit:site-b")
            record("another participant can run the same quest",
                   query(issue(20, "photo-sign:site-a") + " RETURNING quest_key;"), "photo-sign:site-a")
            record("claim for participant without award",
                   query(claim(20) + " RETURNING participant;"), "")
            race(claim(10) + ";", claim(10) + " RETURNING participant;")
            record("concurrent duplicate award claim",
                   query("SELECT count(*) FROM claims;"), "1")
            result = {"database": query("SHOW server_version;"),
                      "postgis": query("SELECT count(*) FROM pg_available_extensions WHERE name='postgis';") == "1",
                      "concurrent_sessions": "Second transaction observed waiting on a lock before first commit",
                      "checks": checks}
        finally:
            if (data / "postmaster.pid").exists():
                subprocess.run([*control, "-m", "fast", "-w", "stop"],
                               env=env, check=True, capture_output=True, timeout=20)
    assert not root.exists()
    result["temporary_directory_removed"] = True
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
