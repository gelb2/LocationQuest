"""The MCP resource and the game's own authorization server, end to end on the disposable app: discovery, client registration,
the participant's approval, PKCE, token rotation, revocation, the official SDK client and what a token cannot do.
정본: [참가자 AI와 인가 서버](../USER-LLM-CANON.md#인가-서버)"""
import base64
from hashlib import sha256
import json
from secrets import token_urlsafe
import subprocess
from urllib.parse import parse_qs, urlencode, urlsplit

SCOPE = "quest:read"
CALLBACK = "http://127.0.0.1:49089/callback"
FORM = {"Content-Type": "application/x-www-form-urlencoded"}


def pkce(verifier):
    return base64.urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")


def check_mcp_lab(request, query, writes, origin, app_env, guarded_node, issue, account_id, game_cookie, logs):
    rpc_headers = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
    accepted = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "get_current_quest_brief", "arguments": {}}}
    seen = []  # every secret the check handled, looked for in the logs at the end

    def headers_of(response_headers):
        return {name.lower(): value for name, value in response_headers.items()}

    def call(token=None, payload=accepted, **extra):
        headers = {**rpc_headers, **extra}
        if token:
            headers["Authorization"] = "Bearer " + token
        status, response_headers, body = request("POST", "/mcp", json.dumps(payload), **headers)
        assert "no-store" in headers_of(response_headers).get("cache-control", "")
        assert not token or token not in body
        return status, headers_of(response_headers), json.loads(body)

    def post_form(path, fields):
        status, response_headers, body = request("POST", path, urlencode(fields), **FORM)
        assert headers_of(response_headers)["cache-control"] == "no-store"
        assert headers_of(response_headers)["access-control-allow-origin"] == "*"
        return status, json.loads(body) if body else {}

    before = writes()
    # Discovery: the resource names this server as its authorization server, which offers PKCE S256 and public clients.
    status, response_headers, body = request("GET", "/.well-known/oauth-protected-resource/mcp")
    resource = json.loads(body)
    assert status == 200 and resource["resource"] == origin + "/mcp" and resource["authorization_servers"] == [origin]
    status, _, body = request("GET", "/.well-known/oauth-authorization-server")
    server = json.loads(body)
    assert status == 200 and server["issuer"] == origin and server["code_challenge_methods_supported"] == ["S256"]
    assert server["token_endpoint_auth_methods_supported"] == ["none"] and server["scopes_supported"] == [SCOPE, "quest:join", "course:personal"] and resource["scopes_supported"] == [SCOPE, "quest:join", "course:personal"]
    assert all(server[key].startswith(origin + "/api/oauth/") for key in ("authorization_endpoint", "token_endpoint",
                                                                          "registration_endpoint", "revocation_endpoint"))
    status, response_headers, _ = call()
    assert status == 401 and origin + "/.well-known/oauth-protected-resource/mcp" in response_headers["www-authenticate"]
    assert f'scope="{SCOPE}"' in response_headers["www-authenticate"]
    assert call(Origin="http://outside.invalid")[0] == 403
    assert request("POST", "/mcp", json.dumps(accepted), Host="outside.invalid", **rpc_headers)[0] == 404

    # Registration: exact HTTPS or loopback addresses only.
    def register(redirects, name="LocationQuest test host"):
        status, response_headers, body = request("POST", "/api/oauth/register",
                                                 json.dumps({"client_name": name, "redirect_uris": redirects}), **{"Content-Type": "application/json"})
        assert headers_of(response_headers)["access-control-allow-origin"] == "*"
        return status, json.loads(body)

    for wrong in (["http://outside.invalid/callback"], ["https://outside.invalid/cb#x"], [], ["javascript:alert(1)"]):
        assert register(wrong)[0] == 400, wrong
    status, client = register([CALLBACK])
    assert status == 201 and client["client_id"].startswith("lqc_") and client["token_endpoint_auth_method"] == "none", (status, client)
    client_id = client["client_id"]

    def authorize_query(verifier, state="state-1", **overrides):
        return urlencode({"response_type": "code", "client_id": client_id, "redirect_uri": CALLBACK, "state": state,
                          "scope": SCOPE, "resource": origin + "/mcp", "code_challenge": pkce(verifier),
                          "code_challenge_method": "S256", **overrides})

    def location(status_headers):
        status, response_headers, _ = status_headers
        assert status == 303, status
        return headers_of(response_headers)["location"]

    # Unknown client or redirect address: an error here, never a redirect. Other problems go back to the client.
    verifier = token_urlsafe(48)
    assert request("GET", "/api/oauth/authorize?" + authorize_query(verifier, redirect_uri="http://127.0.0.1:1/other"))[0] == 400
    assert request("GET", "/api/oauth/authorize?" + authorize_query(verifier, client_id="lqc_" + "x" * 32))[0] == 400
    for overrides, error in (({"resource": "http://outside.invalid/mcp"}, "invalid_target"), ({"scope": "quest:join"}, "invalid_scope"), ({"scope": "quest:read cms:draft"}, "invalid_scope"),
                             ({"code_challenge_method": "plain"}, "invalid_request"), ({"response_type": "token"}, "unsupported_response_type")):
        back = parse_qs(urlsplit(location(request("GET", "/api/oauth/authorize?" + authorize_query(verifier, **overrides)))).query)
        assert back["error"] == [error] and back["state"] == ["state-1"], (overrides, back)
    # A good request goes to the game's connect screen with the same query.
    query_string = authorize_query(verifier)
    assert location(request("GET", "/api/oauth/authorize?" + query_string)) == origin + "/account/connect?" + query_string
    # Reading with joining is the other scope the participant resource takes, in either order; the consent screen lists both.
    for scope in ("quest:read quest:join", "quest:join quest:read"):
        joining = authorize_query(verifier, scope=scope)
        assert location(request("GET", "/api/oauth/authorize?" + joining)) == origin + "/account/connect?" + joining
        assert json.loads(request("GET", "/api/oauth/consent?" + joining, Cookie=game_cookie)[2])["scopes"] == ["quest:read", "quest:join"]

    def consent(query_string, allow, cookie=game_cookie, source=origin):
        status, _, body = request("POST", "/api/oauth/consent", json.dumps({"query": query_string, "allow": allow}),
                                  Cookie=cookie, Origin=source, **{"Content-Type": "application/json"})
        return status, json.loads(body)

    assert request("GET", "/api/oauth/consent?" + query_string)[0] == 401
    status, _, body = request("GET", "/api/oauth/consent?" + query_string, Cookie=game_cookie)
    assert status == 200 and json.loads(body) == {"client": "LocationQuest test host", "redirectHost": "127.0.0.1:49089", "scopes": [SCOPE]}
    assert consent(query_string, True, cookie="")[0] == 401
    assert consent(query_string, True, source="http://outside.invalid")[0] == 403
    status, answer = consent(query_string, False)
    assert status == 200 and parse_qs(urlsplit(answer["redirect"]).query) == {"error": ["access_denied"], "state": ["state-1"]}

    def approve(verifier):
        status, answer = consent(authorize_query(verifier), True)
        assert status == 200 and answer["redirect"].startswith(CALLBACK + "?")
        found = parse_qs(urlsplit(answer["redirect"]).query)
        assert found["state"] == ["state-1"]
        seen.append(found["code"][0])
        return found["code"][0]

    def exchange(code, verifier, **overrides):
        fields = {"grant_type": "authorization_code", "code": code, "code_verifier": verifier, "redirect_uri": CALLBACK,
                  "client_id": client_id, "resource": origin + "/mcp", **overrides}
        status, body = post_form("/api/oauth/token", fields)
        if status == 200:
            seen.extend([body["access_token"], body["refresh_token"]])
        return status, body

    def connect():
        verifier = token_urlsafe(48)
        seen.append(verifier)
        status, tokens = exchange(approve(verifier), verifier)
        assert status == 200 and tokens["token_type"] == "Bearer" and tokens["scope"] == SCOPE and tokens["expires_in"] == 3600
        return tokens

    # PKCE: the wrong verifier, another client, address or resource get invalid_grant and leave the code usable.
    verifier = token_urlsafe(48)
    seen.append(verifier)
    code = approve(verifier)
    for overrides in ({"code_verifier": token_urlsafe(48)}, {"client_id": "lqc_" + "y" * 32}, {"redirect_uri": CALLBACK + "x"}):
        assert exchange(code, verifier, **overrides) == (400, {"error": "invalid_grant"}), overrides
    assert exchange(code, verifier, resource="http://outside.invalid/mcp") == (400, {"error": "invalid_target"})
    assert exchange(code, verifier, code_verifier="short")[0] == 400
    status, first = exchange(code, verifier)
    assert status == 200 and call(first["access_token"])[0] == 200
    # The same code again: refused, and the tokens it gave stop (someone else may have used it first).
    assert exchange(code, verifier) == (400, {"error": "invalid_grant"})
    assert call(first["access_token"])[0] == 401

    tokens = connect()
    token = tokens["access_token"]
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
          assert.deepEqual(tools.map(t => t.name), ['get_current_quest_brief', 'find_courses', 'get_course', 'check_plan', 'join_course', 'find_places', 'create_personal_course'])
          assert.deepEqual(tools.map(t => t.annotations.readOnlyHint), [true, true, true, true, false, true, false])
          assert.equal(tools[0].annotations.readOnlyHint, true)
          const result = await client.callTool({ name: tools[0].name, arguments: {} })
          assert.equal(result.isError, undefined)
          assert.deepEqual(Object.keys(result.structuredContent).sort(), ['instructions', 'photoPoint', 'place', 'status'])
        } finally {
          await client.close()
        }
    """], env={**app_env, "LOCATIONQUEST_MCP_FIXTURE_URL": origin + "/mcp", "LOCATIONQUEST_MCP_FIXTURE_TOKEN": token}, check=True, timeout=15)
    assert call(token)[2]["result"]["structuredContent"] == {
        "place": "park", "instructions": "공원 입구 표지판 전체를 찍으세요.", "photoPoint": "fixture entrance", "status": "active_quest",
    }
    rejected = {**accepted, "params": {**accepted["params"], "arguments": {"accountId": account_id, "issueId": issue}}}
    denials = call(token, rejected)[2]
    assert "structuredContent" not in denials.get("result", {}) and ("error" in denials or denials["result"]["isError"] is True)

    # Only the Authorization header carries a token: not the query, not the game's cookie. The token opens nothing else.
    for path, headers in (("/mcp?access_token=" + token, {}), ("/mcp", {"Cookie": game_cookie})):
        status, _, body = request("POST", path, json.dumps(accepted), **rpc_headers, **headers)
        assert status == 401 and token not in body, path
    for path in ("/api/quests/" + issue, "/api/me/record", "/api/me/photos", "/api/admin/place-submissions"):
        assert request("GET", path, Authorization="Bearer " + token)[0] == request("GET", path)[0] != 200, path

    # A grant with a scope the participant resource does not take is refused; an expired token and a closed account stop.
    digest = lambda value: sha256(value.encode()).hexdigest()
    grant = query(f"SELECT grant_id FROM mcp_tokens WHERE token_digest = '\\x{digest(token)}'")
    query(f"UPDATE mcp_grants SET scope = 'quest:read cms:draft' WHERE grant_id = '{grant}'")
    status, response_headers, _ = call(token)
    assert status == 403 and 'error="insufficient_scope"' in response_headers["www-authenticate"]
    query(f"UPDATE mcp_grants SET scope = '{SCOPE}' WHERE grant_id = '{grant}'")
    query(f"UPDATE mcp_tokens SET expires_at = clock_timestamp() - interval '1 second' WHERE token_digest = '\\x{digest(token)}'")
    assert call(token)[0] == 401
    closing = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
    query(f"""INSERT INTO mcp_grants (grant_id, account_id, client_id, resource, scope) VALUES
                (gen_random_uuid(), '{closing}', '{client_id}', '{origin}/mcp', '{SCOPE}');
              INSERT INTO mcp_tokens SELECT '\\x{digest('lqa_closing-account-token-0000')}', grant_id, 'access', clock_timestamp() + interval '1 hour'
                FROM mcp_grants WHERE account_id = '{closing}'""")
    assert call("lqa_closing-account-token-0000")[0] == 200
    query(f"UPDATE accounts SET closed_at = clock_timestamp() WHERE account_id = '{closing}'")
    assert call("lqa_closing-account-token-0000")[0] == 401

    # Refresh rotates: the new pair works, the spent refresh token again ends the whole grant.
    status, rotated = post_form("/api/oauth/token", {"grant_type": "refresh_token", "refresh_token": tokens["refresh_token"],
                                                     "client_id": client_id, "resource": origin + "/mcp"})
    assert status == 200 and rotated["refresh_token"] != tokens["refresh_token"] and call(rotated["access_token"])[0] == 200
    seen.extend([rotated["access_token"], rotated["refresh_token"]])
    again = post_form("/api/oauth/token", {"grant_type": "refresh_token", "refresh_token": tokens["refresh_token"], "client_id": client_id})
    assert again == (400, {"error": "invalid_grant"}) and call(rotated["access_token"])[0] == 401

    # Revocation by the host (RFC 7009) and by the participant in the game.
    revoked = connect()["access_token"]
    assert call(revoked)[0] == 200
    assert post_form("/api/oauth/revoke", {"token": revoked, "client_id": client_id})[0] == 200
    assert post_form("/api/oauth/revoke", {"token": "lqa_unknown-token-value", "client_id": client_id})[0] == 200
    assert call(revoked)[0] == 401
    kept = connect()["access_token"]
    status, _, body = request("GET", "/api/me/ai-connections", Cookie=game_cookie)
    connections = json.loads(body)["connections"]
    assert status == 200 and [item["client"] for item in connections] == ["LocationQuest test host"] and set(connections[0]) == {"id", "client", "scope", "createdAt"}
    assert request("DELETE", "/api/me/ai-connections?id=" + connections[0]["id"], Cookie=game_cookie, Origin="http://outside.invalid")[0] == 403
    status, _, body = request("DELETE", "/api/me/ai-connections?id=" + connections[0]["id"], Cookie=game_cookie, Origin=origin)
    assert status == 200 and json.loads(body) == {"ended": True} and call(kept)[0] == 401

    # Tool calls counted per account across server processes: 20 a minute.
    limited = connect()["access_token"]
    statuses = [call(limited)[0] for _ in range(22)]
    assert 200 in statuses and statuses == sorted(statuses) and statuses[-1] == 429, statuses
    assert request("GET", "/api/quests/" + issue, Cookie=game_cookie)[0] == 200
    stored = query("SELECT count(*) FROM mcp_tokens t JOIN mcp_grants g USING (grant_id) WHERE g.client_id = '" + client_id + "'")
    assert int(stored) > 0
    for value in seen:
        assert query(f"SELECT count(*) FROM mcp_tokens WHERE token_digest::text LIKE '%{value[:8]}%'") == "0"
    for log in logs:
        logged = log.read_text()
        assert not [value for value in seen if value in logged]
    assert writes() == before
    assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{issue}'") == "issued"
    print("MCP 인가 서버: 발견 문서, 클라이언트 등록의 주소 검사, 참가자 승인·거절, PKCE와 코드 1회 사용(다시 쓰면 그 연결 종료), "
          "갱신 토큰 회전과 재사용 시 연결 종료, 호스트의 철회와 게임에서 끊기, 만료·닫은 계정·추가 권한 거절, 헤더 밖 토큰과 게임 API 재사용 거절, "
          "공식 SDK 조회, 계정별 분당 20회, 토큰·코드의 해시만 저장과 로그 미노출, 게임 DB 쓰기 0건을 확인했습니다.")
