"""Drafts an AI app saved through the operator MCP, as the CMS shows them: apart from drafts people made, with the app, the time of the
save, its connection and the editor who approved it, and whether that connection has ended. The save publishes nothing; only a publisher
with the CMS's own preview opens the course.
정본: [운영 MCP 초안 계약](../OPERATOR-SECURITY-CANON.md#운영-mcp-초안-계약)"""
from hashlib import sha256
from mcp_refusal import shown
import json
from secrets import token_urlsafe
from uuid import uuid4

RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
JSON = {"Content-Type": "application/json"}


def check_mcp_draft_review(request, query, origin, cookie, fixture_id):
    player = fixture_id("player")
    resource = origin + "/mcp/operator"
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()
    made = {"accounts": [], "clients": [], "drafts": []}
    digest = lambda value: sha256(value.encode()).hexdigest()

    def page(path):
        status, _, body = request("GET", path, Cookie=cookie)
        return status, body.replace("<!-- -->", "")

    def call(method, path, data=None):
        status, _, body = request(method, path, json.dumps(data, ensure_ascii=False).encode() if data is not None else None,
                                  Origin=origin, Cookie=cookie, **JSON)
        return status, json.loads(body) if body else {}

    def rpc(token, method, params=None):
        status, _, body = request("POST", "/mcp/operator", json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}),
                                  Authorization="Bearer " + token, **RPC)
        assert status == 200, (method, status, body)
        return shown(json.loads(body)["result"])

    def editor(app):
        """An editor (an authenticator from before 2026-12-06 does not matter) and a connection of the operator resource that ends in 12 hours."""
        account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
        made["accounts"].append(account)
        query(f"INSERT INTO operator_accounts (account_id, username, totp_sealed) VALUES ('{account}', 'ai{account[:8]}', 'sealed-fixture')")
        query(f"INSERT INTO account_roles VALUES ('{account}', 'quest_editor')")
        token = "lqa_" + token_urlsafe(32)
        grant = query(f"""INSERT INTO mcp_grants (account_id, client_id, resource, scope, expires_at)
                          VALUES ('{account}', '{app}', '{resource}', 'cms:draft', clock_timestamp() + interval '12 hours') RETURNING grant_id""")
        query(f"INSERT INTO mcp_tokens VALUES ('\\x{digest(token)}', '{grant}', 'access', clock_timestamp() + interval '1 hour')")
        return {"account": account, "token": token, "grant": grant, "name": "ai" + account[:8]}

    try:
        status, _, body = request("POST", "/api/oauth/register", json.dumps({"client_name": "검토 시험 앱",
                                  "redirect_uris": ["https://claude.ai/api/mcp/auth_callback"]}), **JSON)
        assert status == 201, body
        app = json.loads(body)["client_id"]
        made["clients"].append(app)
        first, second = editor(app), editor(app)
        tools = [each["name"] for each in rpc(first["token"], "tools/list")["tools"]]
        assert tools == ["list_places", "list_place_features", "list_action_templates", "preview_draft", "save_draft"], tools  # nothing publishes

        # Three registered places with an entrance-sign mission, from what list_places offers in their area.
        rows = json.loads(query("""SELECT json_agg(row_to_json(p)) FROM (
          SELECT DISTINCT ON (place.place_id) place.place_id::text AS place, version.area_code AS area, definition.entrance_id::text AS entrance
          FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN places place ON place.place_id = definition.place_id
          JOIN place_versions version ON version.place_version_id = place.current_public_version_id JOIN quest_identities identity USING (quest_identity_id)
          WHERE place.status = 'active' AND identity.action_family_id = 'sign' AND identity.criteria_family_id = 'whole' AND version.kind <> '버스정류장'
            AND EXISTS (SELECT 1 FROM place_entrance_versions e WHERE e.place_version_id = version.place_version_id
              AND e.entrance_id = definition.entrance_id AND e.verified_at <= statement_timestamp())
          ORDER BY place.place_id) p"""))
        areas = {}
        for row in rows:
            areas.setdefault(row["area"], []).append(row)
        area = max(areas, key=lambda key: len(areas[key]))
        offered = {each["placeId"] for each in rpc(first["token"], "tools/call", {"name": "list_places", "arguments": {"areaCode": area}})
                   ["structuredContent"]["places"]}
        chosen = [row for row in areas[area] if row["place"] in offered][:3]
        assert len(chosen) == 3, areas[area]
        program = fixture_id("mcp draft review program")
        query(f"INSERT INTO programs (program_id) VALUES ('{program}') ON CONFLICT DO NOTHING")
        stops = [{"placeId": row["place"], "entranceId": row["entrance"], "kind": "entrance-sign"} for row in chosen]

        def save(who, title):
            plan = {"draftId": str(uuid4()), "programId": program, "areaCode": area, "title": title, "stops": stops}
            saved = rpc(who["token"], "tools/call", {"name": "save_draft", "arguments": plan})
            assert not saved.get("isError") and saved["structuredContent"]["outcome"] == "created", saved
            made["drafts"].append(plan["draftId"])
            return plan["draftId"]

        live, ended = save(first, "AI 검토 시험 코스"), save(second, "AI 끝난 연결 코스")
        query(f"UPDATE mcp_grants SET expires_at = clock_timestamp() - interval '1 minute' WHERE grant_id = '{second['grant']}'")

        # The save published nothing: the draft is a draft at revision 1, and no course has its ID.
        assert query(f"SELECT state || ' ' || revision || ' ' || (published_run_id IS NULL) FROM quest_course_drafts WHERE draft_id = '{live}'") == "draft 1 true"
        assert query(f"SELECT count(*) FROM course_runs WHERE run_id IN ('{live}', '{ended}')") == "0"

        # An editor sees the list mark them apart from a draft made in the CMS, and the draft with its app, save, connection and approver.
        query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_editor')")
        manual = str(uuid4())
        assert call("POST", "/api/admin/quest-drafts", {"id": manual, "title": "사람이 만든 시험 코스", "programId": program, "areaCode": area})[0] == 201
        made["drafts"].append(manual)
        status, listed = page("/admin/quests")
        assert status == 200, listed[-1500:]
        item = lambda title: listed[listed.index(title):listed.index("</li>", listed.index(title))]
        assert "AI 앱 검토 시험 앱 · " in item("AI 검토 시험 코스") and "저장 · 연결 중" in item("AI 검토 시험 코스"), item("AI 검토 시험 코스")
        assert "저장 · 연결 끝남" in item("AI 끝난 연결 코스") and "AI 앱" not in item("사람이 만든 시험 코스"), listed[-3000:]
        status, html = page("/admin/quests/" + live)
        assert status == 200 and "AI 앱이 저장한 초안" in html and "앱 검토 시험 앱 · " in html, html[-3000:]
        assert f"연결 {first['grant'][:8]} · {first['name']} 계정이 " in html and "연결 중 · " in html and "에 끝남" in html, html[-3000:]
        assert "AI 앱은 게시하지 못합니다." in html and "검수한 코스 게시" in html and f"담당 {first['name']} · AI 앱(검토 시험 앱)이 저장" in html
        assert "연결 끝남 · " in page("/admin/quests/" + ended)[1]
        query(f"SELECT mcp_disconnect('{first['account']}', '{first['grant']}')")
        assert "연결 끊김 · " in page("/admin/quests/" + live)[1]
        assert "AI 앱이 저장한 초안" not in page("/admin/quests/" + manual)[1]

        # Publishing stays the CMS's: an editor without the publisher role is refused, and a publisher needs the preview's digest.
        status, refused = call("POST", f"/api/admin/quest-drafts/{live}/publish", {"revision": 1, "digest": "0" * 64})
        assert (status, refused.get("code")) == (403, "QUEST_OPERATOR_REQUIRED"), (status, refused)
        query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_publisher')")
        status, refused = call("POST", f"/api/admin/quest-drafts/{live}/publish", {"revision": 1, "digest": "0" * 64})
        assert (status, refused.get("code")) == (409, "PREVIEW_CHANGED"), (status, refused)
        assert query(f"SELECT state FROM quest_course_drafts WHERE draft_id = '{live}'") == "draft"
        status, preview = call("GET", f"/api/admin/quest-drafts/{live}/preview")
        assert status == 200 and len(preview["missions"]) == 3, preview
        status, published = call("POST", f"/api/admin/quest-drafts/{live}/publish", {"revision": 1, "digest": preview["digest"]})
        assert status == 201 and published["runId"] == live, published
        assert query(f"""SELECT state || ' ' || origin || ' ' || (updated_by = '{player}') || ' ' || (created_by = '{first['account']}')
                         FROM quest_course_drafts WHERE draft_id = '{live}'""") == "published assist-mcp true true"
        html = page("/admin/quests/" + live)[1]
        assert "AI 앱이 저장한 초안" in html and "AI 앱은 게시하지 못합니다." not in html and "게시 코스 열기" in html, html[-2000:]
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}'")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
        # The published course stays in its own program; the drafts left as drafts, the connections, the app and the editors' roles go.
        drafts = ", ".join(f"'{each}'" for each in made["drafts"]) or "NULL"
        accounts = ", ".join(f"'{each}'" for each in made["accounts"]) or "NULL"
        clients = ", ".join(f"'{each}'" for each in made["clients"]) or "NULL"
        query(f"""DELETE FROM quest_course_draft_revisions WHERE draft_id IN ({drafts}) AND draft_id NOT IN (SELECT run_id FROM course_runs);
                  DELETE FROM quest_course_drafts WHERE draft_id IN ({drafts}) AND state = 'draft';
                  DELETE FROM ai_tool_calls WHERE client_id IN ({clients}); DELETE FROM mcp_tool_events WHERE client_id IN ({clients});
                  DELETE FROM mcp_tokens WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE client_id IN ({clients}));
                  DELETE FROM mcp_grants WHERE client_id IN ({clients});
                  DELETE FROM mcp_clients WHERE client_id IN ({clients});
                  DELETE FROM account_roles WHERE account_id IN ({accounts});
                  DELETE FROM operator_accounts WHERE account_id IN ({accounts})""")
    print("운영 MCP 초안 검토: 저장은 게시하지 않음(초안 판본 1, 코스 0개), 도구에 게시 없음, 초안 목록에서 AI 앱 초안만 앱·저장 시각·연결 상태로 구분, "
          "초안 화면의 앱·연결 ID·승인한 편집자·연결 중/끝남/끊김, 게시 권한 없는 편집자 403, 다른 미리보기 해시 409, CMS 미리보기 해시로 게시 201.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
