"""Exercise the MCP resource server with an isolated authorization-server fixture."""
import base64
from contextlib import contextmanager
from hashlib import sha256
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from secrets import token_urlsafe
import subprocess
from threading import Thread
import time
from urllib.parse import parse_qs, urlencode, urlsplit

SCOPE = "quest:read"
CALLBACK = "http://127.0.0.1:49089/callback"


def pkce(verifier):
    return base64.urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")


@contextmanager
def disposable_issuer(resource, subject):
    codes, tokens = {}, {}
    client, secret = "local-introspection", token_urlsafe(32)
    service_auth = "Basic " + base64.b64encode(f"{client}:{secret}".encode()).decode()
    observed = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def reply(self, status, body):
            payload = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        def do_GET(self):
            url = urlsplit(self.path)
            fields = parse_qs(url.query)
            if url.path != "/authorize" or fields.get("redirect_uri") != [CALLBACK] or fields.get("client_id") != ["test-host"]:
                return self.reply(400, {})
            assert fields["code_challenge_method"] == ["S256"]
            assert fields["resource"] == [resource]
            assert fields["scope"] == [SCOPE]
            state = fields["state"][0]
            if fields.get("consent") == ["allow"]:
                code = token_urlsafe(32)
                codes[code] = fields["code_challenge"][0]
                params = {"code": code, "state": state}
            else:
                params = {"error": "access_denied", "state": state}
            self.send_response(303)
            self.send_header("Location", CALLBACK + "?" + urlencode(params))
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_POST(self):
            fields = parse_qs(self.rfile.read(int(self.headers.get("Content-Length", "0"))).decode())
            if self.path == "/token":
                code = fields.get("code", [None])[0]
                verifier = fields.get("code_verifier", [""])[0]
                if (fields.get("grant_type") != ["authorization_code"] or fields.get("redirect_uri") != [CALLBACK]
                        or fields.get("resource") != [resource] or codes.get(code) != pkce(verifier)):
                    return self.reply(400, {"error": "invalid_grant"})
                del codes[code]
                token = token_urlsafe(32)
                tokens[token] = {"active": True, "iss": issuer, "aud": [resource], "scope": SCOPE,
                                 "sub": subject, "exp": int(time.time()) + 240}
                return self.reply(200, {"access_token": token, "token_type": "Bearer"})
            if self.path == "/revoke" and fields.get("client_id") == ["test-host"]:
                # RFC 7009: the host revokes its own token; an unknown token is not an error.
                if fields.get("token", [""])[0] in tokens:
                    tokens[fields["token"][0]]["active"] = False
                return self.reply(200, {})
            if self.path == "/introspect" and self.headers.get("Authorization") == service_auth:
                assert fields.get("token_type_hint") == ["access_token"]
                observed.append("introspect")
                return self.reply(200, tokens.get(fields["token"][0], {"active": False}))
            return self.reply(400, {})

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    issuer = f"http://127.0.0.1:{server.server_port}"
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()

    def request(method, path, fields=None):
        conn = HTTPConnection("127.0.0.1", server.server_port, timeout=3)
        try:
            conn.request(method, path, urlencode(fields) if fields else None,
                         {"Content-Type": "application/x-www-form-urlencoded"} if fields else {})
            response = conn.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            conn.close()

    try:
        yield {
            "settings": {
                "LOCATIONQUEST_MCP_LAB": "1",
                "LOCATIONQUEST_MCP_ORIGIN": resource.removesuffix("/mcp"),
                "LOCATIONQUEST_MCP_ISSUER": issuer,
                "LOCATIONQUEST_MCP_INTROSPECTION_URL": issuer + "/introspect",
                "LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_ID": client,
                "LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_SECRET": secret,
            },
            "request": request, "tokens": tokens, "observed": observed, "stop": server.shutdown, "service_auth": service_auth,
        }
    finally:
        if thread.is_alive():
            server.shutdown()
        thread.join(timeout=4)
        server.server_close()


def check_mcp_lab(request, query, writes, origin, app_env, guarded_node, issue, account_id, auth, game_cookie, logs):
    rpc_headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
    metadata_path = "/.well-known/oauth-protected-resource/mcp"
    accepted = {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                "params": {"name": "get_current_quest_brief", "arguments": {}}}

    def call(token=None, payload=accepted, **extra_headers):
        headers = {**rpc_headers, **extra_headers}
        if token:
            headers["Authorization"] = "Bearer " + token
        status, response_headers, body = request("POST", "/mcp", json.dumps(payload), **headers)
        assert "no-store" in response_headers.get("cache-control", response_headers.get("Cache-Control", ""))
        if token:
            assert token not in body
        assert auth["settings"]["LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_SECRET"] not in body
        return status, response_headers, json.loads(body)

    before = writes()
    status, _, metadata = request("GET", metadata_path)
    assert status == 200 and json.loads(metadata)["resource"] == origin + "/mcp"
    status, headers, _ = call()
    challenge = next(value for name, value in headers.items() if name.lower() == "www-authenticate")
    assert status == 401 and origin + metadata_path in challenge and SCOPE in challenge
    assert call(Origin="http://outside.invalid")[0] == 403
    assert not auth["observed"]

    verifier, state = token_urlsafe(48), token_urlsafe(24)
    params = {"client_id": "test-host", "redirect_uri": CALLBACK, "state": state, "scope": SCOPE,
              "resource": origin + "/mcp", "code_challenge": pkce(verifier), "code_challenge_method": "S256"}

    def authorize(consent):
        status, headers, _ = auth["request"]("GET", "/authorize?" + urlencode({**params, "consent": consent}))
        assert status == 303
        result = parse_qs(urlsplit(headers["Location"]).query)
        assert result["state"] == [state]
        return result

    assert authorize("deny")["error"] == ["access_denied"]
    code = authorize("allow")["code"][0]
    swap = {"code": code, "code_verifier": verifier, "grant_type": "authorization_code",
            "redirect_uri": CALLBACK, "resource": origin + "/mcp"}
    assert auth["request"]("POST", "/token", {**swap, "code_verifier": "invalid"})[0] == 400
    status, _, body = auth["request"]("POST", "/token", swap)
    assert status == 200
    token = json.loads(body)["access_token"]
    assert auth["request"]("POST", "/token", swap)[0] == 400

    def actual_sdk():
        subprocess.run([*guarded_node, "--input-type=module", "-e", """
            import assert from 'node:assert/strict'
            import { Client } from '@modelcontextprotocol/sdk/client/index.js'
            import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
            const client = new Client({ name: 'LocationQuest test host', version: '1' })
            await client.connect(new StreamableHTTPClientTransport(new URL(process.env.LOCATIONQUEST_MCP_FIXTURE_URL), {
              requestInit: { headers: { Authorization: 'Bearer ' + process.env.LOCATIONQUEST_MCP_FIXTURE_TOKEN } }
            }))
            try {
              const { tools } = await client.listTools()
              assert.deepEqual(tools.map(t => t.name), ['get_current_quest_brief'])
              assert.equal(tools[0].annotations.readOnlyHint, true)
              const result = await client.callTool({ name: tools[0].name, arguments: {} })
              assert.equal(result.isError, undefined)
              assert.deepEqual(Object.keys(result.structuredContent).sort(), ['instructions', 'photoPoint', 'place', 'status'])
            } finally {
              await client.close()
            }
        """], env={**app_env, "LOCATIONQUEST_MCP_FIXTURE_URL": origin + "/mcp",
                   "LOCATIONQUEST_MCP_FIXTURE_TOKEN": token}, check=True, timeout=10)

    actual_sdk()
    assert call(token)[2]["result"]["structuredContent"] == {
        "place": "park", "instructions": "공원 입구 표지판 전체를 찍으세요.",
        "photoPoint": "fixture entrance", "status": "active_quest",
    }
    rejected = {**accepted, "params": {**accepted["params"], "arguments": {"accountId": account_id, "issueId": issue}}}
    denials = call(token, rejected)[2]
    assert "structuredContent" not in denials.get("result", {})
    assert "error" in denials or denials["result"]["isError"] is True
    original = dict(auth["tokens"][token])
    for overrides, expected in [
        ({"sub": "mcp-test-visitor"}, 200),
        ({"sub": "enrolled-player"}, 401),
        ({"sub": account_id}, 401),
        ({"sub": ""}, 401),
        ({"sub": "\ud800"}, 401),
        ({"sub": "\x00"}, 401),
        ({"sub": "x" * 256}, 401),
        ({"aud": ["http://another.invalid/mcp"]}, 401),
        ({"iss": "http://another.invalid"}, 401),
        ({"exp": int(time.time()) - 1}, 401),
        ({"scope": "quest:write"}, 403),
        ({"scope": "quest:read quest:write"}, 403),
        ({"active": False}, 401),
    ]:
        auth["tokens"][token] = {**original, **overrides}
        status, _, result = call(token)
        assert status == expected
        if status == 200:
            assert result["result"]["structuredContent"] == {"status": "no_active_quest"}
    # A lifetime the server cannot read, a token for no resource or a missing scope does not pass either.
    for overrides, expected in [
        ({"exp": None}, 401), ({"exp": str(int(time.time()) + 60)}, 401), ({"exp": time.time() + 60.5}, 401),
        ({"aud": None}, 401), ({"aud": origin + "/mcp/"}, 401), ({"active": "true"}, 401), ({"iss": None}, 401),
        ({"scope": None}, 403), ({"scope": ""}, 403),
    ]:
        auth["tokens"][token] = {key: value for key, value in {**original, **overrides}.items() if value is not None}
        assert call(token)[0] == expected, overrides
    auth["tokens"][token] = original
    # Only the Authorization header carries the token: not the query, not the game's session cookie. Neither reaches the issuer.
    asked = len(auth["observed"])
    for path, headers in [("/mcp?access_token=" + token, {}), ("/mcp", {"Cookie": game_cookie})]:
        status, _, body = request("POST", path, json.dumps(accepted), **rpc_headers, **headers)
        assert status == 401 and token not in body, path
    assert len(auth["observed"]) == asked
    issuer = auth["settings"]["LOCATIONQUEST_MCP_ISSUER"]
    query(f"""INSERT INTO participant_web_identities (issuer, subject, account_id)
              VALUES ('{issuer}', 'enrolled-player', md5('visitor')::uuid)""")
    auth["tokens"][token] = {**original, "sub": "enrolled-player"}
    status, _, result = call(token)
    assert status == 200 and result["result"]["structuredContent"] == {"status": "no_active_quest"}
    query(f"DELETE FROM participant_web_identities WHERE issuer = '{issuer}' AND subject = 'enrolled-player'")
    new_code = authorize("allow")["code"][0]
    status, _, body = auth["request"]("POST", "/token", {**swap, "code": new_code})
    new_token = json.loads(body)["access_token"]
    assert status == 200 and new_token != token and call(new_token)[0] == 200
    assert request("GET", "/api/quests/" + issue, Authorization="Bearer " + new_token)[0] == 401
    for path in ("/api/me/record", "/api/me/photos", "/api/admin/place-submissions"):
        assert request("GET", path, Authorization="Bearer " + new_token)[0] == request("GET", path)[0] != 200, path
    revoked_code = authorize("allow")["code"][0]
    status, _, body = auth["request"]("POST", "/token", {**swap, "code": revoked_code})
    revoked = json.loads(body)["access_token"]
    assert status == 200 and call(revoked)[0] == 200
    assert auth["request"]("POST", "/revoke", {"token": revoked, "client_id": "test-host"})[0] == 200
    assert call(revoked)[0] == 401
    statuses = [call(new_token)[0] for _ in range(22)]
    assert 200 in statuses and statuses == sorted(statuses) and statuses[-1] == 429
    query(f"DELETE FROM participant_web_identities WHERE issuer = '{issuer}' AND subject = 'mcp-test-player'")
    assert auth["tokens"][new_token]["active"] and call(new_token)[0] == 401
    auth["stop"]()
    assert call(new_token)[0] == 503
    assert request("GET", "/api/quests/" + issue, Cookie=game_cookie)[0] == 200
    for log in logs:
        logged = log.read_text()
        for value in (token, new_token, revoked, code, new_code, revoked_code, verifier, auth["service_auth"].split()[1],
                      auth["settings"]["LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_SECRET"]):
            assert value not in logged
    assert auth["observed"] and writes() == before
    assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{issue}'") == "issued"
    print("MCP SDK 조회, 발급자별 계정 분리, 만료·대상·권한 형식, 헤더 밖 토큰 거절, 추가 권한·철회 차단, 게임 API 재사용 거절, 호출 한도, 비밀 로그 미노출과 게임 DB 쓰기 0건을 확인했습니다.")
