"""Disposable app with the recorded area course on port LQ_PORT. LQ_HOST=cloudflare runs the worker of `npm run build:cloudflare`
with wrangler's local runtime in place of `next start`: its database address goes over TCP, its settings through a file of this run."""
import os, secrets, signal, socket, subprocess, sys, tempfile, threading
from pathlib import Path
import importlib.util
ROOT = Path(os.environ["LQ_ROOT"]); PORT = os.environ["LQ_PORT"]; sys.path.insert(0, str(ROOT / "verification"))
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("checkweb", ROOT / "verification/check-web.py"); W = importlib.util.module_from_spec(spec); spec.loader.exec_module(W)

def over_tcp(path):
    """A loopback port to the disposable PostgreSQL's Unix socket, which a worker cannot open."""
    server = socket.create_server(("127.0.0.1", 0))
    def carry(a, b):
        try:
            while data := a.recv(65536): b.sendall(data)
        except OSError: pass
        finally:
            for side in (a, b):
                try: side.shutdown(socket.SHUT_RDWR)
                except OSError: pass
    def accept():
        while True:
            near, _ = server.accept(); far = socket.socket(socket.AF_UNIX); far.connect(path)
            for pair in ((near, far), (far, near)): threading.Thread(target=carry, args=pair, daemon=True).start()
    threading.Thread(target=accept, daemon=True).start()
    return server.getsockname()[1]

def worker(env, port, folder):
    """The worker on loopback. Only the app's own settings go in, never this shell's."""
    tcp = lambda address: address.replace("@localhost/postgres?host=" + str(sock), f"@127.0.0.1:{port}/postgres")
    settings = {k: tcp(v) for k, v in env.items() if k in ("DATABASE_URL", "LQ_MAP_EDITION") or k.startswith("LOCATIONQUEST_") and not k.startswith("LOCATIONQUEST_LOCAL_")}
    (file := Path(folder, "settings.env")).write_text("".join(f"{k}={v}\n" for k, v in settings.items())); file.chmod(0o600)
    return subprocess.Popen(["node", "node_modules/wrangler/bin/wrangler.js", "dev", "--ip", "127.0.0.1", "--upstream-protocol", "https", "--port", PORT, "--env-file", str(file), "--persist-to",
                             os.environ.get("LQ_WORKER_STATE", str(Path(folder, "state"))), "--show-interactive-dev-session=false"], cwd=ROOT,
                            env={**{k: v for k, v in os.environ.items() if not k.startswith(("CLOUDFLARE_", "LOCATIONQUEST_"))}, "WRANGLER_SEND_METRICS": "false", "CI": "1"})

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
    folder = tempfile.TemporaryDirectory(prefix="lq-worker-")
    app = worker(env, over_tcp(str(sock) + "/.s.PGSQL.5432"), folder.name) if os.environ.get("LQ_HOST") == "cloudflare" else subprocess.Popen(
        ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", PORT], cwd=ROOT, env=env)
    # The worker keeps photos in its own bucket and inspects them itself.
    work = subprocess.Popen(["sleep", "86400"] if os.environ.get("LQ_HOST") == "cloudflare" else ["sh", "-c", "while sleep 1; do node scripts/process-evidence-jobs.mjs; done"], cwd=ROOT, env={k: v for k, v in env.items() if k in ("PATH", "LOCATIONQUEST_LOCAL_FILES", "LOCATIONQUEST_EVIDENCE_DATABASE_URL")}, stdout=subprocess.DEVNULL)
    try: app.wait()
    finally: work.terminate(); app.terminate(); Path("/tmp/locationquest-sock-" + PORT).unlink(missing_ok=True)
