"""The operator MCP resource on the disposable app: discovery, who may connect and from which app, the 12-hour end of a connection,
the five tools with the CMS's own validator, a save that checks everything again, the role and account checks on every call,
and a record of every call with its connection and client.
정본: [운영 MCP](../USER-LLM-CANON.md#운영-mcp)"""
from mcp_refusal import shown
import base64
from hashlib import sha256
import json
from secrets import token_urlsafe
from urllib.parse import parse_qs, urlencode, urlsplit
from uuid import uuid4

RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
FORM = {"Content-Type": "application/x-www-form-urlencoded"}
CLAUDE = "https://claude.ai/api/mcp/auth_callback"
TOOLS = ["list_places", "list_place_features", "list_action_templates", "preview_draft", "save_draft"]


def pkce(verifier):
    return base64.urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip("=")


def check_mcp_operator(request, query, origin, player, cookie):
    operator_resource = origin + "/mcp/operator"
    digest = lambda value: sha256(value.encode()).hexdigest()
    lower = lambda headers: {name.lower(): value for name, value in headers.items()}
    made = {"accounts": [], "clients": [], "drafts": [], "features": []}

    # Discovery: the operator resource names cms:draft alone; the authorization server takes metadata document clients.
    resource = json.loads(request("GET", "/.well-known/oauth-protected-resource/mcp/operator")[2])
    assert resource["resource"] == operator_resource and resource["scopes_supported"] == ["cms:draft"], resource
    server = json.loads(request("GET", "/.well-known/oauth-authorization-server")[2])
    assert "cms:draft" in server["scopes_supported"] and server["client_id_metadata_document_supported"] is True
    status, headers, _ = request("POST", "/mcp/operator", json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}), **RPC)
    assert status == 401 and 'scope="cms:draft"' in lower(headers)["www-authenticate"], headers
    assert '/.well-known/oauth-protected-resource/mcp/operator"' in lower(headers)["www-authenticate"]

    def client(redirect, name="운영 시험 앱"):
        status, _, body = request("POST", "/api/oauth/register", json.dumps({"client_name": name, "redirect_uris": [redirect]}),
                                  **{"Content-Type": "application/json"})
        assert status == 201, body
        made["clients"].append(json.loads(body)["client_id"])
        return json.loads(body)["client_id"]

    def editor(roles=("quest_editor",), ready=True, client_id=None, ends="12 hours"):
        account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
        made["accounts"].append(account)
        query(f"""INSERT INTO operator_accounts (account_id, username, totp_sealed)
                  VALUES ('{account}', 'op{account[:8]}', {"'sealed-fixture'" if ready else 'NULL'})""")
        for role in roles:
            query(f"INSERT INTO account_roles VALUES ('{account}', '{role}')")
        token = "lqa_" + token_urlsafe(32)
        grant = query(f"""INSERT INTO mcp_grants (account_id, client_id, resource, scope, expires_at)
                          VALUES ('{account}', '{client_id or app}', '{operator_resource}', 'cms:draft', clock_timestamp() + interval '{ends}') RETURNING grant_id""")
        query(f"INSERT INTO mcp_tokens VALUES ('\\x{digest(token)}', '{grant}', 'access', clock_timestamp() + interval '1 hour')")
        return {"account": account, "token": token, "grant": grant}

    def rpc(token, method, params=None, path="/mcp/operator"):
        status, headers, body = request("POST", path, json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}),
                                        Authorization="Bearer " + token, **RPC)
        return status, lower(headers), json.loads(body) if body else {}

    def tool(token, name, **arguments):
        status, _, body = rpc(token, "tools/call", {"name": name, "arguments": arguments})
        assert status == 200 and "result" in body, (name, status, body)
        return shown(body["result"])

    def events(grant):
        return query(f"SELECT coalesce(string_agg(tool || ':' || outcome || ':' || coalesce(code, '') || ':' || coalesce(draft_id::text, ''), ',' "
                     f"ORDER BY created_at), '') FROM mcp_tool_events WHERE grant_id = '{grant}'")

    app = client(CLAUDE)
    try:
        # 1. Who may connect: an app that returns to claude.ai or chatgpt.com, or a metadata document client. A registered loopback
        # client is refused before consent, and only cms:draft alone is taken.
        loopback = client("http://127.0.0.1:49091/callback", "운영 루프백 앱")
        verifier = token_urlsafe(48)

        def ask(client_id, redirect, scope="cms:draft", target=operator_resource):
            return urlencode({"response_type": "code", "client_id": client_id, "redirect_uri": redirect, "state": "o1", "scope": scope,
                              "resource": target, "code_challenge": pkce(verifier), "code_challenge_method": "S256"})

        def consent_read(query_string):
            status, _, body = request("GET", "/api/oauth/consent?" + query_string, Cookie=cookie)
            return status, json.loads(body)

        raw_query = ask(app, CLAUDE).replace("%3A%2F%2F", "://")
        status, headers, _ = request("GET", "/admin/connect?" + raw_query)
        returned = urlsplit(lower(headers)["location"])
        assert status == 307 and returned.path == "/admin/login"
        next_page = parse_qs(returned.query)["next"][0]
        assert urlsplit(next_page).path == "/admin/connect"
        assert parse_qs(urlsplit(next_page).query) == parse_qs(raw_query)

        assert consent_read(ask(loopback, "http://127.0.0.1:49091/callback")) == (400, {"code": "unauthorized_client"})
        assert consent_read(ask(app, CLAUDE, scope="cms:draft quest:read")) == (400, {"code": "invalid_scope"})
        assert consent_read(ask(app, CLAUDE, scope="quest:read", target=operator_resource)) == (400, {"code": "invalid_scope"})
        status, consent = consent_read(ask(app, CLAUDE))
        assert status == 200 and consent["operator"] is True and consent["redirectHost"] == "claude.ai" and consent["knownHost"] is True, consent
        assert consent["clientHost"] is None and consent["scopes"] == ["cms:draft"]
        # A metadata document client: its address is the client ID. One read in the last 10 minutes is used as kept; this computer's
        # name and an IP address are refused without fetching anything.
        cimd = "https://cimd.example.invalid/client.json"
        query(f"""INSERT INTO mcp_clients (client_id, client_name, redirect_uris, metadata_read_at)
                  VALUES ('{cimd}', '문서 시험 앱', ARRAY['https://cimd.example.invalid/cb'], clock_timestamp())""")
        made["clients"].append(cimd)
        status, consent = consent_read(ask(cimd, "https://cimd.example.invalid/cb"))
        assert status == 200 and consent["clientHost"] == "cimd.example.invalid" and consent["client"] == "문서 시험 앱" and consent["operator"] is True, consent
        for refused in ("https://localhost/client.json", "https://127.0.0.1/client.json", "http://cimd.example.invalid/client.json"):
            assert consent_read(ask(refused, "https://cimd.example.invalid/cb")) == (400, {"code": "invalid_client"}), refused

        # 2. Connecting needs an operator account with an editorial role (no authenticator app since 2026-12-06); the grant ends 12 hours
        # after approval and neither a new access token nor a refresh moves it.
        roles_before = query(f"SELECT coalesce(string_agg(role, ',' ORDER BY role), '') FROM account_roles WHERE account_id = '{player}'")
        had_credentials = query(f"SELECT count(*) FROM operator_accounts WHERE account_id = '{player}'") == "1"
        sealed_before = query(f"SELECT coalesce(totp_sealed, '') FROM operator_accounts WHERE account_id = '{player}'") if had_credentials else ""
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('quest_editor', 'quest_publisher')")

        def consent(query_string, allow=True):
            status, _, body = request("POST", "/api/oauth/consent", json.dumps({"query": query_string, "allow": allow}), Cookie=cookie,
                                      Origin=origin, **{"Content-Type": "application/json"})
            return status, json.loads(body)

        assert consent(ask(app, CLAUDE)) == (403, {"code": "QUEST_OPERATOR_REQUIRED"})
        if not had_credentials:  # The local test sign-in stands for an operator account too
            query(f"INSERT INTO operator_accounts (account_id, username) VALUES ('{player}', 'pl{digest(player)[:8]}')")
        query(f"UPDATE operator_accounts SET totp_sealed = NULL WHERE account_id = '{player}'")  # No authenticator app: still connects
        query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_editor') ON CONFLICT DO NOTHING")
        status, headers, _ = request("GET", "/admin/login?" + urlencode({"next": "/admin/connect?" + raw_query}), Cookie=cookie)
        target = urlsplit(lower(headers)["location"])
        assert status == 307 and target.path == "/admin/connect" and parse_qs(target.query) == parse_qs(raw_query)
        for refused in ("https://outside.invalid/admin", "//outside.invalid/admin", "/admin/../account", "/admin/login/"):
            status, headers, _ = request("GET", "/admin/login?" + urlencode({"next": refused}), Cookie=cookie)
            assert status == 307 and urlsplit(lower(headers)["location"]).path == "/admin"
        assert consent(ask(app, CLAUDE), allow=False)[1]["redirect"].startswith(CLAUDE + "?error=access_denied")
        status, answer = consent(ask(app, CLAUDE))
        assert status == 200 and answer["redirect"].startswith(CLAUDE + "?code="), answer
        code = parse_qs(urlsplit(answer["redirect"]).query)["code"][0]
        lifetime = query(f"""SELECT round(extract(epoch FROM expires_at - created_at))::integer FROM mcp_grants
                             WHERE account_id = '{player}' AND resource = '{operator_resource}' AND revoked_at IS NULL""")
        assert lifetime == "43200", lifetime

        def token(fields):
            status, _, body = request("POST", "/api/oauth/token", urlencode(fields), **FORM)
            return status, json.loads(body)

        status, tokens = token({"grant_type": "authorization_code", "code": code, "code_verifier": verifier, "redirect_uri": CLAUDE,
                                "client_id": app, "resource": operator_resource})
        assert status == 200 and tokens["scope"] == "cms:draft" and tokens["expires_in"] == 3600 and tokens["refresh_token"], tokens
        assert rpc(tokens["access_token"], "tools/list")[0] == 200
        assert rpc(tokens["access_token"], "tools/list", path="/mcp")[0] == 401  # not a token of the participant resource
        query(f"UPDATE mcp_grants SET expires_at = clock_timestamp() + interval '5 minutes' WHERE account_id = '{player}' AND resource = '{operator_resource}'")
        status, refreshed = token({"grant_type": "refresh_token", "refresh_token": tokens["refresh_token"], "client_id": app, "resource": operator_resource})
        assert status == 200 and 0 < refreshed["expires_in"] <= 300, refreshed
        query(f"UPDATE mcp_grants SET expires_at = clock_timestamp() - interval '1 second' WHERE account_id = '{player}' AND resource = '{operator_resource}'")
        assert token({"grant_type": "refresh_token", "refresh_token": refreshed["refresh_token"], "client_id": app,
                      "resource": operator_resource}) == (400, {"error": "invalid_grant"})
        assert rpc(refreshed["access_token"], "tools/list")[0] == 401
        # The metadata document client's code is exchanged under its address.
        status, answer = consent(ask(cimd, "https://cimd.example.invalid/cb"))
        code = parse_qs(urlsplit(answer["redirect"]).query)["code"][0]
        status, cimd_tokens = token({"grant_type": "authorization_code", "code": code, "code_verifier": verifier,
                                     "redirect_uri": "https://cimd.example.invalid/cb", "client_id": cimd, "resource": operator_resource})
        assert status == 200 and rpc(cimd_tokens["access_token"], "tools/list")[0] == 200, cimd_tokens

        # 3. The tools: five, the reading ones marked so, each with its output schema and the scope ChatGPT shows. Nothing publishes.
        first = editor()
        listed = rpc(first["token"], "tools/list")[2]["result"]["tools"]
        assert [each["name"] for each in listed] == TOOLS, listed
        assert [each["annotations"]["readOnlyHint"] for each in listed] == [True, True, True, True, False]
        assert all(each["outputSchema"]["type"] == "object" and each["_meta"]["securitySchemes"] == [{"type": "oauth2", "scopes": ["cms:draft"]}]
                   for each in listed)
        top = tool(first["token"], "list_places")["structuredContent"]
        assert top["areas"] and any(program["programId"] for program in top["programs"]), top
        # An area whose registered places pass the validator: three with an entrance-sign mission already defined.
        rows = json.loads(query("""SELECT json_agg(row_to_json(p)) FROM (
          SELECT DISTINCT ON (place.place_id) place.place_id::text AS place, version.area_code AS area, definition.entrance_id::text AS entrance
          FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN places place ON place.place_id = definition.place_id
          JOIN place_versions version ON version.place_version_id = place.current_public_version_id
          JOIN quest_identities identity USING (quest_identity_id)
          WHERE place.status = 'active' AND identity.action_family_id = 'sign' AND identity.criteria_family_id = 'whole'
            AND version.kind <> '버스정류장' AND EXISTS (SELECT 1 FROM place_entrance_versions e WHERE e.place_version_id = version.place_version_id
              AND e.entrance_id = definition.entrance_id AND e.verified_at <= statement_timestamp())
          ORDER BY place.place_id) p"""))
        areas = {}
        for row in rows:
            areas.setdefault(row["area"], []).append(row)
        area = max(areas, key=lambda key: len(areas[key]))
        # list_places gives the first hundred by name; the area has more, so the three come from what it listed.
        in_area = tool(first["token"], "list_places", areaCode=area)["structuredContent"]["places"]
        offered = {place["placeId"]: place for place in in_area}
        chosen = [row for row in areas[area] if row["place"] in offered][:3]
        assert len(chosen) == 3, areas
        program = query("SELECT program_id FROM programs ORDER BY created_at DESC NULLS LAST, program_id LIMIT 1")
        assert all(row["entrance"] in [each["entranceId"] for each in offered[row["place"]]["entrances"]] for row in chosen), in_area
        assert [each["templateId"] for each in tool(first["token"], "list_action_templates")["structuredContent"]["templates"]] == [
            "facility/inside", "pair/bridge-stream", "sign/number", "sign/whole"]
        feature = query(f"""INSERT INTO place_features (place_id, kind, value, source, status, checked_by, checked_at, check_note)
                            VALUES ('{chosen[0]["place"]}', 'facility', '시험 파고라', 'fixture', 'field_check', '{first["account"]}', clock_timestamp(), '현장 시험')
                            RETURNING feature_id""")
        unchecked = query(f"""INSERT INTO place_features (place_id, kind, value, source, status)
                              VALUES ('{chosen[1]["place"]}', 'facility', '시험 정자', 'fixture', 'unverified') RETURNING feature_id""")
        made["features"] += [feature, unchecked]
        features = tool(first["token"], "list_place_features", placeIds=[chosen[0]["place"], chosen[1]["place"]])["structuredContent"]["features"]
        assert {(each["featureId"], each["status"]) for each in features} >= {(feature, "field_check"), (unchecked, "unverified")}

        stops = [{"placeId": row["place"], "entranceId": row["entrance"], "kind": "entrance-sign"} for row in chosen]
        stops.append({"placeId": chosen[0]["place"], "entranceId": chosen[0]["entrance"], "kind": "feature", "templateId": "facility/inside",
                      "featureId": feature})
        plan = {"draftId": str(uuid4()), "programId": program, "areaCode": area, "title": "AI 초안 시험", "stops": stops}
        drafts_before = query("SELECT count(*) FROM quest_course_drafts")
        answer = tool(first["token"], "preview_draft", **plan)
        assert not answer.get("isError"), answer
        preview = answer["structuredContent"]
        assert len(preview["missions"]) == 4 and preview["missions"][0]["limitMinutes"] == 13, preview  # the first place counts 500 m
        assert min(each["limitMinutes"] for each in preview["missions"]) >= 10 and "시험 파고라" in preview["missions"][3]["action"]
        assert tool(first["token"], "preview_draft", **plan)["structuredContent"]["digest"] == preview["digest"]
        assert query("SELECT count(*) FROM quest_course_drafts") == drafts_before  # a preview writes nothing

        second = editor()
        refusals = [
            ({**plan, "stops": [{**stops[0], "placeId": "00000000-0000-4000-8000-000000000000"}]}, "UNKNOWN_PLACE"),
            ({**plan, "stops": [{**stops[0], "entranceId": "00000000-0000-4000-8000-000000000001"}]}, "UNKNOWN_ENTRANCE"),
            ({**plan, "stops": [{**stops[3], "templateId": "view/below"}]}, "UNKNOWN_TEMPLATE"),
            ({**plan, "stops": [{**stops[1], "kind": "feature", "templateId": "facility/inside", "featureId": unchecked}]}, "RULE_FAILED"),
            ({**plan, "programId": "00000000-0000-4000-8000-000000000002"}, "UNKNOWN_PROGRAM"),
            ({**plan, "areaCode": "no-such-area"}, "RULE_FAILED"),
        ]
        for arguments, code in refusals:
            result = tool(second["token"], "preview_draft", **arguments)
            assert result.get("isError") is True and result["structuredContent"]["code"] == code, (code, result)
        blocked = tool(second["token"], "preview_draft", **refusals[3][0])["structuredContent"]["blockers"]
        assert any("현장에서 확인하지 않은 특징" in each["reason"] for each in blocked), blocked
        wrong = tool(second["token"], "preview_draft", **{**plan, "stops": [{**stops[0], "kind": "product-price"}]})
        assert wrong.get("isError") is True and "itemId" in wrong["content"][0]["text"], wrong  # caught by the input schema

        # 4. Saving checks everything again: the same draft is created once, a repeat returns it, a different one under its ID is
        # refused, and a place paused after the preview stops the save. Every save is recorded with the connection and client.
        third = editor()
        saved = tool(third["token"], "save_draft", **plan)
        assert not saved.get("isError") and saved["structuredContent"]["outcome"] == "created", saved
        made["drafts"].append(plan["draftId"])
        assert saved["structuredContent"]["digest"] == preview["digest"] and saved["structuredContent"]["address"] == origin + "/admin/quests/" + plan["draftId"]
        row = query(f"SELECT origin || '|' || origin_client || '|' || created_by || '|' || revision || '|' || jsonb_array_length(missions) "
                    f"FROM quest_course_drafts WHERE draft_id = '{plan['draftId']}'")
        assert row == f"assist-mcp|운영 시험 앱|{third['account']}|1|4", row
        assert events(third["grant"]) == f"save_draft:ok::{plan['draftId']}", events(third["grant"])
        assert tool(third["token"], "save_draft", **plan)["structuredContent"]["outcome"] == "existing"
        assert tool(third["token"], "save_draft", **{**plan, "title": "다른 제목"})["structuredContent"]["code"] == "DRAFT_EXISTS"
        # The CMS previews the saved draft with the same digest.
        status, _, body = request("GET", f"/api/admin/quest-drafts/{plan['draftId']}/preview", Cookie=cookie)
        assert status == 200 and json.loads(body)["digest"] == preview["digest"], (status, body)
        later = {**plan, "draftId": str(uuid4())}
        assert not tool(third["token"], "preview_draft", **later).get("isError")
        query(f"UPDATE places SET status = 'paused' WHERE place_id = '{chosen[2]['place']}'")
        try:
            stale = tool(third["token"], "save_draft", **later)
        finally:
            query(f"UPDATE places SET status = 'active' WHERE place_id = '{chosen[2]['place']}'")
        assert stale.get("isError") is True and stale["structuredContent"]["code"] == "RULE_FAILED", stale
        assert query(f"SELECT count(*) FROM quest_course_drafts WHERE draft_id = '{later['draftId']}'") == "0"
        recorded = events(third["grant"]).split(",")
        assert recorded == [f"save_draft:ok::{plan['draftId']}", f"save_draft:ok::{plan['draftId']}", "save_draft:refused:DRAFT_EXISTS:",
                            "preview_draft:ok::", "save_draft:refused:RULE_FAILED:"], recorded
        assert query(f"SELECT count(*) FROM mcp_tool_events WHERE grant_id = '{third['grant']}' AND (account_id <> '{third['account']}' "
                     f"OR client_id <> '{app}')") == "0"

        # 5. Every call checks the account now: its role, that it is open, and the connection's end. The authenticator app is not asked for.
        fourth = editor()
        query(f"DELETE FROM account_roles WHERE account_id = '{fourth['account']}'")
        assert rpc(fourth["token"], "tools/list")[:3:2] == (403, {"code": "QUEST_OPERATOR_REQUIRED"})
        query(f"INSERT INTO account_roles VALUES ('{fourth['account']}', 'quest_editor')")
        assert rpc(fourth["token"], "tools/list")[0] == 200
        query(f"UPDATE operator_accounts SET totp_sealed = NULL WHERE account_id = '{fourth['account']}'")
        assert rpc(fourth["token"], "tools/list")[0] == 200
        query(f"UPDATE accounts SET closed_at = clock_timestamp() WHERE account_id = '{fourth['account']}'")
        assert rpc(fourth["token"], "tools/list")[0] == 401
        ended = editor(ends="-1 second")
        assert rpc(ended["token"], "tools/list")[0] == 401
        publisher = editor(roles=("quest_publisher",))
        assert not tool(publisher["token"], "preview_draft", **{**plan, "draftId": str(uuid4())}).get("isError")
        assert tool(publisher["token"], "save_draft", **{**plan, "draftId": str(uuid4())})["structuredContent"]["code"] == "QUEST_OPERATOR_REQUIRED"
        participant_token = "lqa_" + token_urlsafe(32)
        query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope) VALUES ('{publisher["account"]}', '{app}', '{origin}/mcp', 'quest:read')
                    RETURNING grant_id) INSERT INTO mcp_tokens SELECT '\\x{digest(participant_token)}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")
        assert rpc(participant_token, "tools/list")[0] == 401  # a participant token is not one of the operator resource's
        assert rpc(first["token"], "tools/list", path="/mcp")[0] == 401
    finally:
        accounts = ", ".join(f"'{account}'" for account in made["accounts"] + [player])
        query(f"""DELETE FROM mcp_tool_events WHERE client_id IN (SELECT unnest(ARRAY[{", ".join(f"'{each}'" for each in made["clients"])}]::text[]));
                  DELETE FROM quest_course_draft_revisions WHERE draft_id = ANY (ARRAY[{", ".join(f"'{each}'" for each in made["drafts"]) or "NULL"}]::uuid[]);
                  DELETE FROM quest_course_drafts WHERE draft_id = ANY (ARRAY[{", ".join(f"'{each}'" for each in made["drafts"]) or "NULL"}]::uuid[]);
                  DELETE FROM place_features WHERE feature_id = ANY (ARRAY[{", ".join(f"'{each}'" for each in made["features"]) or "NULL"}]::uuid[]);
                  DELETE FROM mcp_codes WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE account_id IN ({accounts}) AND resource = '{operator_resource}'
                    OR client_id = ANY (ARRAY[{", ".join(f"'{each}'" for each in made["clients"])}]::text[]));
                  DELETE FROM mcp_tokens WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE account_id IN ({accounts}) AND resource = '{operator_resource}'
                    OR client_id = ANY (ARRAY[{", ".join(f"'{each}'" for each in made["clients"])}]::text[]));
                  DELETE FROM mcp_grants WHERE account_id IN ({accounts}) AND resource = '{operator_resource}'
                    OR client_id = ANY (ARRAY[{", ".join(f"'{each}'" for each in made["clients"])}]::text[]);""")
        if made["accounts"]:
            listed = ", ".join(f"'{account}'" for account in made["accounts"])
            query(f"DELETE FROM account_roles WHERE account_id IN ({listed}); DELETE FROM operator_accounts WHERE account_id IN ({listed})")
        made_clients = "ARRAY[" + ", ".join(f"'{each}'" for each in made["clients"]) + "]::text[]"
        query(f"DELETE FROM ai_tool_calls WHERE client_id = ANY ({made_clients}); DELETE FROM mcp_clients WHERE client_id = ANY ({made_clients})")
        if "roles_before" in locals():
            query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('quest_editor', 'quest_publisher')")
            for role in filter(None, roles_before.split(",")):
                query(f"INSERT INTO account_roles VALUES ('{player}', '{role}') ON CONFLICT DO NOTHING")
            if had_credentials:
                previous = f"$sealed${sealed_before}$sealed$" if sealed_before else "NULL"
                query(f"UPDATE operator_accounts SET totp_sealed = {previous} WHERE account_id = '{player}'")
            else:
                query(f"DELETE FROM operator_accounts WHERE account_id = '{player}'")
    print("운영 MCP: 보호 리소스 문서(cms:draft), 루프백 클라이언트 거절과 claude.ai·메타데이터 문서 클라이언트 승인, 편집 역할 없는 승인 거절과 인증 앱 없는 승인, "
          "연결 12시간 끝(갱신으로 늘지 않음), 도구 다섯 개의 출력 스키마와 권한 표시, CMS와 같은 미리보기 해시, 없는 ID·확인 안 한 특징·다른 지역 거절, "
          "저장 직전 재검사(미리보기 뒤 멈춘 장소는 저장 안 함), 같은 초안 한 번만, 호출마다 역할·계정·연결 끝 확인(인증 앱은 묻지 않음), 게시 권한만으로는 저장 거절, "
          "저장마다 연결·클라이언트 기록을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
