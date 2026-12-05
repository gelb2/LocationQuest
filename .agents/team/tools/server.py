"""Disposable app with the recorded area course on port 43990."""
import os, secrets, signal, subprocess, sys
from pathlib import Path
import importlib.util
ROOT = Path(os.environ["LQ_ROOT"]); PORT = os.environ["LQ_PORT"]; sys.path.insert(0, str(ROOT / "verification"))
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("checkweb", ROOT / "verification/check-web.py"); W = importlib.util.module_from_spec(spec); spec.loader.exec_module(W)
signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
with W.PG["disposable_database"]() as sock, W.disposable_web_issuer() as oidc:
    psql = ["psql", "-XqAt", "-h", str(sock), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
    q = lambda sql: subprocess.check_output(psql, input=sql, text=True, env=W.PG["ENV"]).strip()
    for m in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")): q(m.read_text())
    q((ROOT / "verification/fixtures/quest-courses.sql").read_text()); W.provision_runtime_roles(psql, W.PG["ENV"])
    url = lambda role: f"postgresql://{role}@localhost/postgres?host={sock}"
    env = {**os.environ, **oidc["settings"], "DATABASE_URL": url(W.WEB_ROLE), "LOCATIONQUEST_EVIDENCE_DATABASE_URL": url(W.WORKER_ROLE),
           "LOCATIONQUEST_OFFER_KEY": secrets.token_urlsafe(32), "LOCATIONQUEST_OPERATOR_KEY": secrets.token_urlsafe(32),
           "LOCATIONQUEST_LOCAL_FILES": str(Path(sock).resolve() / "objects"), "NEXT_TELEMETRY_DISABLED": "1"}
    owner = {**env, "DATABASE_URL": url(os.environ["USER"])}; admin = W.fixture_id("visitor")
    q(f"INSERT INTO account_roles SELECT '{admin}', role FROM unnest(ARRAY['place_admin','quest_publisher']) role ON CONFLICT DO NOTHING")
    [subprocess.run(["node", "scripts/register-area-course.mjs", str(p), admin, "--publish"], cwd=ROOT, env=owner, check=True, capture_output=True) for p in sorted((ROOT / "db/places").glob("*.json"))]
    Path("/tmp/locationquest-sock-" + PORT).write_text(str(sock))
    app = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", PORT], cwd=ROOT, env=env)
    work = subprocess.Popen(["sh", "-c", "while sleep 1; do node scripts/process-evidence-jobs.mjs; done"], cwd=ROOT, env={k: v for k, v in env.items() if k in ("PATH", "LOCATIONQUEST_LOCAL_FILES", "LOCATIONQUEST_EVIDENCE_DATABASE_URL")}, stdout=subprocess.DEVNULL)
    try: app.wait()
    finally: work.terminate(); app.terminate(); Path("/tmp/locationquest-sock-" + PORT).unlink(missing_ok=True)
