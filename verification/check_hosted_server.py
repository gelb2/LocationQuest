"""A second server set up as production is: no local test sign-in, MCP at the web origin, the health answer kept as deployed.
It checks what the main disposable app cannot: the health answer shared by everyone and checked again by a new process, the
operator connection refused when the authenticator code is older than 30 minutes, and a client metadata document fetched by the
server itself over HTTPS, shown on the connect screen and exchanged for a token.
정본: [상태 점검](../INFRASTRUCTURE-MIGRATION-CANON.md#상태-점검) · [운영 MCP](../USER-LLM-CANON.md#운영-mcp) ·
[클라이언트 ID 메타데이터 문서](../USER-LLM-CANON.md#클라이언트-id-메타데이터-문서)"""
import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from hashlib import sha256
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import socket
import ssl
import subprocess
import tempfile
import threading
import time
from urllib.parse import parse_qs, urlencode, urlsplit

from check_cms_acceptance import totp
from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent
DOCUMENT_HOST = "cimd.lq-test.example"
DOCUMENT = f"https://{DOCUMENT_HOST}/client.json"
CALLBACK = f"https://{DOCUMENT_HOST}/callback"
CLAUDE = "https://claude.ai/api/mcp/auth_callback"
JSON = {"Content-Type": "application/json"}
HEALTH_SQL = "FROM schema_migrations) >= $1 AS schema"


def operator_hash(password):
    """The password format of src/shared/server/password.ts: scrypt N=32768, r=8, p=2 over the NFKC form, `s1.<salt>.<key>`."""
    import hashlib, unicodedata
    salt = secrets.token_bytes(16)
    key = hashlib.scrypt(unicodedata.normalize("NFKC", password).encode(), salt=salt, n=32768, r=8, p=2, dklen=32, maxmem=64 * 1024 * 1024)
    encode = lambda raw: base64.urlsafe_b64encode(raw).decode().rstrip("=")
    return f"s1.{encode(salt)}.{encode(key)}"


@contextmanager
def https_server(folder, host, answer):
    """`answer(method, path, headers, body)` -> (status, headers, body) over HTTPS on 127.0.0.1, with a certificate for `host` made
    for this run. Yields the port and the certificate."""
    key, cert = folder / (host + ".key"), folder / (host + ".pem")
    subprocess.run(["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "1",
                    "-subj", "/CN=" + host, "-addext", "subjectAltName=DNS:" + host, "-keyout", str(key), "-out", str(cert)],
                   check=True, capture_output=True, timeout=20)

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def handle_one(self):
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            status, headers, content = answer(self.command, self.path, self.headers, body)
            self.send_response(status)
            for name, value in headers:
                if name.lower() not in ("transfer-encoding", "connection", "keep-alive", "content-length"):
                    self.send_header(name, value)
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)

        do_GET = do_POST = do_DELETE = do_OPTIONS = handle_one

        def log_message(self, *_):
            pass

    class Server(ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            pass  # a client closing its kept connection

    server = Server(("127.0.0.1", 0), Handler)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    server.socket = context.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield server.server_address[1], cert
    finally:
        server.shutdown()
        server.server_close()


def check_hosted_server(query, app_env, guarded_node, db_log, fixture_id, log_path):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]

    def request(method, path, body=None, **headers):
        with closing(HTTPConnection("127.0.0.1", port, timeout=10)) as client:
            client.request(method, path, body=body, headers={"Host": HOST, **headers})
            response = client.getresponse()
            return response.status, response.getheaders(), response.read().decode()

    def start(env):
        output = log_path.open("ab")
        app = subprocess.Popen([*guarded_node, str(ROOT / "node_modules/.bin/next"), "start", "--hostname", "127.0.0.1", "--port", str(port)],
                               cwd=ROOT, stdout=output, stderr=subprocess.STDOUT, env=env)
        output.close()
        for _ in range(100):
            assert app.poll() is None, "Hosted Next.js stopped"
            try:
                if request("GET", "/game-map/index.html")[0] == 200:
                    return app
            except ConnectionRefusedError:
                time.sleep(0.1)
        raise AssertionError("Hosted Next.js did not listen on loopback")

    def stop(app):
        app.terminate()
        try:
            app.wait(timeout=8)
        except subprocess.TimeoutExpired:
            app.kill()
            app.wait(timeout=4)

    def health_checks(since):
        with db_log.open("rb") as log:
            log.seek(since)
            return log.read().decode(errors="replace").count(HEALTH_SQL)

    asked = []

    def document(method, path, headers, body):
        asked.append(path)
        documents = {"/client.json": DOCUMENT, "/other.json": "https://elsewhere.invalid/other.json"}
        if method != "GET" or path not in documents:
            return 404, [], b""
        return 200, [("Content-Type", "application/json")], json.dumps({
            "client_id": documents[path], "client_name": "문서 시험 앱", "redirect_uris": [CALLBACK], "token_endpoint_auth_method": "none"}).encode()

    def game(method, path, headers, body):
        """The game's own address over HTTPS, as Vercel serves it, in front of the hosted server."""
        with closing(HTTPConnection("127.0.0.1", port, timeout=10)) as client:
            client.request(method, path, body=body or None, headers={name: value for name, value in headers.items() if name.lower() != "connection"})
            response = client.getresponse()
            return response.status, response.getheaders(), response.read()

    with (tempfile.TemporaryDirectory(prefix="lq-hosted-") as folder, https_server(Path(folder), DOCUMENT_HOST, document) as (document_port, cert),
          https_server(Path(folder), HOST, game) as (game_port, game_cert)):
        # Photos stay in the local folder; the test sign-in, the loopback MCP address and the health setting go.
        env = {key: value for key, value in app_env.items() if key not in (
            "LOCATIONQUEST_LOCAL_ORIGIN", "LOCATIONQUEST_LOCAL_SECRET", "LOCATIONQUEST_LOCAL_ACCOUNT", "LOCATIONQUEST_MCP_ORIGIN", "LOCATIONQUEST_HEALTH_SECONDS")}
        env.update({"NODE_EXTRA_CA_CERTS": str(cert), "LOCATIONQUEST_TEST_HTTPS_HOST": DOCUMENT_HOST,
                    "LOCATIONQUEST_TEST_HTTPS_PORT": str(document_port)})
        made = {"account": None, "clients": [CLAUDE]}
        latest = max(int(path.name[:3]) for path in (ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql"))

        # 1. Health: everyone shares one check a minute in a process; a new process checks again.
        app = start(env)
        try:
            since = db_log.stat().st_size
            with ThreadPoolExecutor(20) as people:
                answers = list(people.map(lambda _: request("GET", "/api/health"), range(40)))
            answers += [request("GET", "/api/health") for _ in range(20)]
            assert {status for status, _, _ in answers} == {200} and {body for _, _, body in answers} == {
                '{"database":true,"storage":true,"schema":true,"photos":true}'}, answers[0]
            assert health_checks(since) == 1, health_checks(since)
            query(f"DELETE FROM schema_migrations WHERE version = {latest}")
            assert request("GET", "/api/health")[0] == 200 and health_checks(since) == 1  # kept within the minute
        finally:
            stop(app)
        app = start(env)  # what a new deployment does
        try:
            try:
                status, _, body = request("GET", "/api/health")
                assert status == 503 and json.loads(body)["schema"] is False and health_checks(since) == 2, (status, body)
            finally:
                query(f"INSERT INTO schema_migrations VALUES ({latest})")

            # 2. An editor signed in on the operator site: an operator account with the role, its password and the authenticator
            # registered at the first sign-in.
            username = "hosted-" + secrets.token_hex(3)
            password = secrets.token_urlsafe(15)
            account = made["account"] = query(f"""WITH a AS (INSERT INTO accounts DEFAULT VALUES RETURNING account_id),
                o AS (INSERT INTO operator_accounts (account_id, username, password_hash, password_set_at)
                      SELECT account_id, '{username}', '{operator_hash(password)}', clock_timestamp() FROM a RETURNING account_id)
                SELECT account_id FROM o""")
            query(f"INSERT INTO account_roles VALUES ('{account}', 'quest_editor')")
            status, headers, _ = request("POST", "/api/admin/session", json.dumps({"username": username, "password": password}), Origin=ORIGIN, **JSON)
            cookie = next(value.split(";", 1)[0] for name, value in headers if name.lower() == "set-cookie" and value.startswith("__Host-lq-admin="))
            token = cookie.split("=", 1)[1]
            assert status == 200, status

            verifier = secrets.token_urlsafe(48)
            challenge = base64.urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")
            resource = ORIGIN + "/mcp/operator"

            def ask(client_id, redirect):
                return urlencode({"response_type": "code", "client_id": client_id, "redirect_uri": redirect, "state": "h1", "scope": "cms:draft",
                                  "resource": resource, "code_challenge": challenge, "code_challenge_method": "S256"})

            def consent(query_string):
                status, _, body = request("POST", "/api/oauth/consent", json.dumps({"query": query_string, "allow": True}),
                                          Origin=ORIGIN, Cookie=cookie, **JSON)
                return status, json.loads(body)

            def operator_code_age(minutes):
                query(f"""UPDATE operator_sessions SET verified_at = clock_timestamp() - interval '{minutes} minutes'
                          WHERE token_digest = sha256(convert_to('{token}', 'UTF8'))""")

            # 3. Approving needs the operator site's sign-in (username and password since 2026-12-06), not an authenticator code: an
            # old authenticator time changes nothing; a closed sign-in is refused. The code path is the one production runs.
            status, _, body = request("POST", "/api/oauth/register", json.dumps({"client_name": "운영 시험 앱", "redirect_uris": [CLAUDE]}), **JSON)
            assert status == 201, body
            app_id = json.loads(body)["client_id"]
            made["clients"].append(app_id)
            grants = lambda: query(f"SELECT count(*) FROM mcp_grants WHERE account_id = '{account}' AND resource = '{resource}'")
            status, answer = consent(ask(app_id, CLAUDE))
            assert status == 200 and answer["redirect"].startswith(CLAUDE + "?code="), answer
            operator_code_age(31)
            assert consent(ask(app_id, CLAUDE))[0] == 200
            query(f"UPDATE operator_sessions SET expires_at = clock_timestamp() - interval '1 second' WHERE token_digest = sha256(convert_to('{token}', 'UTF8'))")
            before = grants()
            assert consent(ask(app_id, CLAUDE))[0] == 401
            assert grants() == before
            query(f"UPDATE operator_sessions SET expires_at = clock_timestamp() + interval '1 hour' WHERE token_digest = sha256(convert_to('{token}', 'UTF8'))")

            # 4. A client metadata document: the server fetches it over HTTPS, the connect screen names its host, and the code
            # becomes a token for the operator resource.
            status, headers, _ = request("GET", "/api/oauth/authorize?" + ask(DOCUMENT, CALLBACK))
            location = next(value for name, value in headers if name.lower() == "location")
            assert status in (302, 303, 307) and location.startswith(ORIGIN + "/admin/connect?"), (status, location)  # The operator site
            assert asked == [], asked  # the redirect itself fetches nothing; the connect screen reads the request
            status, _, body = request("GET", "/api/oauth/consent?" + ask(DOCUMENT, CALLBACK), Cookie=cookie)
            shown = json.loads(body)
            assert asked == ["/client.json"], asked
            assert status == 200 and shown["client"] == "문서 시험 앱" and shown["clientHost"] == DOCUMENT_HOST and shown["operator"] is True, shown
            status, _, page = request("GET", "/admin/connect?" + ask(DOCUMENT, CALLBACK), Cookie=cookie)
            assert status == 200 and f'<dt>앱 정보를 받은 곳</dt><dd>{DOCUMENT_HOST}</dd>' in page and "12시간 뒤 끝납니다" in page
            status, answer = consent(ask(DOCUMENT, CALLBACK))
            assert status == 200 and answer["redirect"].startswith(CALLBACK + "?code="), answer
            code = parse_qs(urlsplit(answer["redirect"]).query)["code"][0]
            status, _, body = request("POST", "/api/oauth/token", urlencode({
                "grant_type": "authorization_code", "code": code, "code_verifier": verifier, "redirect_uri": CALLBACK,
                "client_id": DOCUMENT, "resource": resource}), **{"Content-Type": "application/x-www-form-urlencoded"})
            tokens = json.loads(body)
            assert status == 200 and tokens["scope"] == "cms:draft" and tokens["expires_in"] == 3600, (status, body)
            status, _, body = request("POST", "/mcp/operator", json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}),
                                      Authorization="Bearer " + tokens["access_token"], Accept="application/json, text/event-stream", **JSON)
            assert status == 200 and len(json.loads(body)["result"]["tools"]) == 5, (status, body[:200])
            assert asked == ["/client.json"], asked  # kept: the screen and the token did not fetch again
            assert query(f"SELECT client_name FROM mcp_clients WHERE client_id = '{DOCUMENT}' AND metadata_read_at IS NOT NULL") == "문서 시험 앱"
            # A document whose client_id is another address is refused on the connect screen.
            other = f"https://{DOCUMENT_HOST}/other.json"
            status, _, body = request("GET", "/api/oauth/consent?" + ask(other, CALLBACK), Cookie=cookie)
            assert (status, json.loads(body)) == (400, {"code": "invalid_client"}) and asked[-1] == "/other.json", (status, body)
            made["clients"] += [DOCUMENT, other]
            # One network makes the server read at most 60 documents an hour; a document read before still connects, and so does another network.
            network = {"X-Forwarded-For": "198.51.100.24", "Cookie": cookie}
            before = len(asked)
            answers = [request("GET", "/api/oauth/consent?" + ask(f"https://{DOCUMENT_HOST}/none-{i}.json", CALLBACK), **network)[0] for i in range(61)]
            assert answers == [400] * 60 + [429] and len(asked) - before == 60, (answers, len(asked) - before)
            assert request("GET", "/api/oauth/consent?" + ask(DOCUMENT, CALLBACK), **network)[0] == 200
            assert request("GET", "/api/oauth/consent?" + ask(f"https://{DOCUMENT_HOST}/none-61.json", CALLBACK),
                           **{**network, "X-Forwarded-For": "198.51.100.25"})[0] == 400 and len(asked) - before == 61

            # 5. The deployment check the coordinator runs after turning MCP on, against the game over HTTPS, with a test account's
            # participant token for the tool list and the brief.
            qa = "lqa_" + secrets.token_urlsafe(32)
            participant = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
            query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope) VALUES ('{participant}', '{app_id}', '{ORIGIN}/mcp', 'quest:read')
                        RETURNING grant_id) INSERT INTO mcp_tokens SELECT '\\x{sha256(qa.encode()).hexdigest()}', grant_id, 'access',
                        clock_timestamp() + interval '1 hour' FROM g""")
            probe = {**{key: env[key] for key in ("PATH", "HOME") if key in env}, "NODE_EXTRA_CA_CERTS": str(game_cert),
                     "LOCATIONQUEST_TEST_HTTPS_HOST": HOST, "LOCATIONQUEST_TEST_HTTPS_PORT": str(game_port),
                     "LOCATIONQUEST_TEST_EGRESS_LOG": env["LOCATIONQUEST_TEST_EGRESS_LOG"]}
            run = lambda extra: subprocess.run([*guarded_node, "scripts/check-mcp-deployment.mjs", ORIGIN], cwd=ROOT, env={**probe, **extra},
                                               capture_output=True, text=True, timeout=60)
            checked = run({})
            assert checked.returncode == 0 and json.loads(checked.stdout) == {
                "resource": ORIGIN + "/mcp", "operatorResource": ORIGIN + "/mcp/operator", "issuer": ORIGIN, "registration": "CIMD+DCR",
                "toolStatus": "untested"}, (checked.stdout, checked.stderr)
            with_token = run({"LOCATIONQUEST_MCP_QA_BEARER": qa})
            assert with_token.returncode == 0 and json.loads(with_token.stdout)["toolStatus"] == {"tools": 9, "brief": "no_active_quest"}, (
                with_token.stdout, with_token.stderr)
            assert qa not in with_token.stdout + with_token.stderr
            print("배포 검사 출력: " + checked.stdout.strip())
        finally:
            stop(app)
            clients = ", ".join(f"'{each}'" for each in made["clients"])
            query(f"""DELETE FROM ai_tool_calls WHERE client_id IN ({clients}); DELETE FROM mcp_tool_events WHERE client_id IN ({clients});
                      DELETE FROM mcp_codes WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE client_id IN ({clients}));
                      DELETE FROM mcp_tokens WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE client_id IN ({clients}));
                      DELETE FROM mcp_grants WHERE client_id IN ({clients}); DELETE FROM mcp_clients WHERE client_id IN ({clients})""")
            if made["account"]:
                query(f"DELETE FROM account_roles WHERE account_id = '{made['account']}'; DELETE FROM operator_sessions WHERE account_id = '{made['account']}'")
    print("운영과 같은 설정의 서버: 상태 점검 60번에 DB 확인 1번, 1분 안에는 같은 답, 새 프로세스는 다시 확인. 운영 사이트에 로그인한 편집자의 운영 MCP 승인은(인가 요청은 /admin/connect로) "
          "운영 로그인 세션이면 인증 앱 시각과 관계없이 승인, 세션이 끝나면 401(연결 안 만듦). 서버가 로컬 HTTPS의 "
          "클라이언트 정보 문서를 한 번 가져와 연결 화면에 문서 호스트를 보이고 토큰과 도구 목록까지 갔으며, client_id가 다른 문서는 거절했습니다. 한 통신망에서 61번째로 읽는 문서는 429이고 밖으로 나가지 않으며, 읽어 둔 앱과 다른 통신망은 그대로 연결됩니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
