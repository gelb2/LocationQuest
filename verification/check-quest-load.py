"""Run bounded quest workloads on a disposable local PostgreSQL."""
import argparse
import hashlib
import json
from pathlib import Path
import runpy
import subprocess

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--baseline", action="store_true", help="Run through migration 005")
args = parser.parse_args()

root = Path(__file__).resolve().parent.parent
pg = runpy.run_path(str(root / "verification/check-postgres.py"))
migrations = sorted((root / "db/migrations").glob("[0-9][0-9][0-9]_*.sql"))
if args.baseline:
    migrations = [path for path in migrations if path.name[:3] <= "005"]
with pg["disposable_database"](trace_locks=True) as socket:
    psql = ["psql", "-Xq", "-h", str(socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
    fingerprints = {}
    for path in migrations:
        sql = path.read_bytes()
        subprocess.run(psql, input=sql, env=pg["ENV"], check=True, timeout=15)
        fingerprints[path.name] = hashlib.sha256(sql).hexdigest()
    fixture = root / "verification/fixtures/quest-courses.sql"
    fixture_sql = fixture.read_bytes()
    subprocess.run(psql, input=fixture_sql, env=pg["ENV"], check=True, timeout=15)
    results = json.loads(subprocess.check_output(["node", "verification/quest-load.mjs", str(socket)],
                                                cwd=root, env=pg["ENV"], timeout=45))
    print(json.dumps({"migrationsSha256": fingerprints, "fixtureSha256": hashlib.sha256(fixture_sql).hexdigest(),
                      **results}, indent=2))

if not args.baseline:
    for probe in results["held"]:
        assert probe["finishedWhileHeld"] == probe["requests"], probe
        assert probe["maxWaitingConnections"] == 0 and probe["locksAtLeast1Ms"] == 0, probe
