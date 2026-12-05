"""Operator accounts as OPERATOR-SECURITY-CANON.md describes them, through nickname sign-in and the authenticator code:
first super administrator, the 30-minute window, role versions, audit in the same transaction, the last super administrator,
and every operator page and API route for each role."""
import base64
import hashlib
import hmac
import json
import struct
import time
import uuid

from check_web_oidc import HOST, ORIGIN

ROLES = ("quest_editor", "quest_publisher", "place_admin", "quest_reviewer", "super_admin")
EDIT, PUBLISH, PLACE, REVIEW, SUPER = ROLES
# Pages answer 404 to anyone without the role. OPERATOR-SECURITY-CANON.md#운영자-역할
PAGES = {
    "/admin/submissions": {REVIEW}, "/admin/submissions/decided": {REVIEW}, "/admin/submissions/{submission}": {REVIEW},
    "/admin/places": {PLACE}, "/admin/places/{place}": {PLACE}, "/admin/place-submissions/{report}": {PLACE},
    "/admin/outcomes": {PLACE}, "/admin/failures": {PLACE},
    "/admin/sources": {PLACE, EDIT}, "/admin/sources/{snapshot}": {PLACE, EDIT}, "/admin/sources/candidates/{candidate}": {PLACE, EDIT},
    "/admin/quests": {EDIT, PUBLISH}, "/admin/quests/{draft}": {EDIT, PUBLISH},
    "/admin/programs": {PUBLISH, SUPER}, "/admin/accounts": {SUPER},
}
# Routes answer 403 to anyone without the role, before they read the body. Changes get an empty body or an unknown ID.
APIS = {
    ("GET", "/api/admin/accounts/{target}/roles"): {SUPER}, ("PATCH", "/api/admin/accounts/{target}/roles"): {SUPER},
    ("GET", "/api/admin/place-outcomes"): {PLACE}, ("GET", "/api/admin/place-submissions"): {PLACE},
    ("POST", "/api/admin/place-submissions/{unknown}/review"): {PLACE}, ("PATCH", "/api/admin/places/{unknown}/availability"): {PLACE},
    ("POST", "/api/admin/programs"): {PUBLISH}, ("POST", "/api/admin/programs/{unknown}/participants"): {SUPER},
    ("PATCH", "/api/admin/quest-courses/{unknown}/availability"): {PUBLISH}, ("POST", "/api/admin/quest-courses/{unknown}/edition"): {PUBLISH},
    ("GET", "/api/admin/quest-drafts/{draft}"): {EDIT, PUBLISH}, ("GET", "/api/admin/quest-drafts/{draft}/preview"): {EDIT, PUBLISH},
    ("PATCH", "/api/admin/quest-drafts/{draft}"): {EDIT}, ("DELETE", "/api/admin/quest-drafts/{draft}"): {EDIT},
    ("POST", "/api/admin/quest-drafts"): {EDIT}, ("POST", "/api/admin/quest-drafts/{draft}/publish"): {PUBLISH},
    ("POST", "/api/admin/sources"): {PLACE}, ("POST", "/api/admin/source-candidates/{unknown}"): {PLACE},
    ("POST", "/api/admin/source-candidates/draft"): {EDIT}, ("POST", "/api/admin/submissions/{unknown}/review"): {REVIEW},
}


def totp(secret, step):
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[19] & 15
    return str((int.from_bytes(digest[offset:offset + 4], "big") & 0x7fffffff) % 1_000_000).zfill(6)


def check_operator_roles(request, query, fixture_id, web_role, suffix=""):
    def call(method, path, cookie="", value=None, origin=ORIGIN, **headers):
        body = None if method == "GET" else json.dumps({} if value is None else value)
        status, answer, text = request(method, path, body=body, header_pairs=True, Host=HOST, Origin=origin, Cookie=cookie,
                                       **{"Content-Type": "application/json", **headers})
        fresh = next((v.split(";", 1)[0] for k, v in answer if k.lower() == "set-cookie" and v.startswith("__Host-lq-session=")), "")
        return status, text, fresh

    def code(response):
        return json.loads(response[1]).get("code")

    def web_may(check):
        return query(f"SELECT {check.format(role=web_role)}") == "t"

    def refuses(statement, message):
        query(f"""SET client_min_messages = warning; DO $$ BEGIN
                    BEGIN PERFORM {statement}; EXCEPTION WHEN OTHERS THEN IF SQLERRM = '{message}' THEN RETURN; END IF; RAISE; END;
                    RAISE EXCEPTION 'accepted';
                  END $$""")

    program = fixture_id("operator roles program" + suffix)
    query(f"INSERT INTO programs (program_id, open_join) VALUES ('{program}', true)")
    people = {}
    for name in ("none", *ROLES):
        status, _, cookie = call("POST", f"/api/programs/{program}/join")
        assert status == 200 and cookie, status
        nickname = "권한" + name + suffix
        status, text, _ = call("POST", "/api/session/nickname", cookie, {"nickname": nickname, "password": "operator-check-12"})
        assert status == 201, text
        account = query(f"SELECT account_id FROM account_credentials WHERE nickname = '{nickname}'")
        people[name] = {"cookie": cookie, "nickname": nickname, "account": account,
                        "secret": base64.b32encode(hashlib.sha256((name + suffix).encode()).digest()[:20]).decode()}
    boss = people[SUPER]

    # First super administrator: once, by the database owner, with a reason, recorded, never by the web login.
    assert query("SELECT count(*) FROM account_roles WHERE role = 'super_admin'") == "0", "Another check left a super administrator"
    assert not web_may("has_function_privilege('{role}', 'grant_first_super_admin(text,text)', 'EXECUTE')")
    assert not web_may("has_function_privilege('{role}', 'bootstrap_operator(text,text,text)', 'EXECUTE')")
    refuses(f"grant_first_super_admin('{boss['nickname']}', '  ')", "A reason is required")
    assert query(f"SELECT grant_first_super_admin('{boss['nickname']}', '첫 최고관리자 시험')") == boss["account"]
    refuses(f"grant_first_super_admin('{people[EDIT]['nickname']}', '두 번째 등록')", "A super administrator already exists")
    refuses(f"bootstrap_operator('anonymous', '{people[EDIT]['account']}', '두 번째 등록')", "A super administrator already exists")
    assert query("SELECT count(*) FROM account_roles WHERE role = 'super_admin'") == "1"
    assert query(f"""SELECT actor_id IS NULL, role, granted, reason FROM operator_role_audit
                     WHERE account_id = '{boss['account']}' ORDER BY audit_id DESC LIMIT 1""") == "t|super_admin|t|첫 최고관리자 시험"

    # The authenticator: enrolled on the first operator sign-in, sealed with the server key, five tries in five minutes.
    operator = "/api/session/operator"
    def step():
        return int(time.time()) // 30

    def enroll(person):
        return call("POST", operator, person["cookie"], {"code": totp(person["secret"], step()), "secret": person["secret"]})[0]

    assert enroll(people["none"]) == 403
    assert call("GET", "/admin/accounts", boss["cookie"])[0] == 404
    assert "인증 앱 코드" in call("GET", "/admin", boss["cookie"])[1]
    assert enroll(boss) == 200
    sealed = query(f"SELECT totp_sealed FROM account_credentials WHERE account_id = '{boss['account']}'")
    assert sealed and boss["secret"] not in sealed and boss["secret"] not in base64.urlsafe_b64decode(sealed + "==").decode("latin-1")
    assert not web_may("has_column_privilege('{role}', 'account_credentials', 'totp_sealed', 'SELECT')")

    def roles_of(account):
        return json.loads(call("GET", f"/api/admin/accounts/{account}/roles", boss["cookie"])[1])

    def change(account, role, granted, version=None, reason="권한 시험"):
        version = roles_of(account)["version"] if version is None else version
        return call("PATCH", f"/api/admin/accounts/{account}/roles", boss["cookie"],
                    {"role": role, "granted": granted, "version": version, "reason": reason})

    for role in ROLES[:-1]:
        status, text, _ = change(people[role]["account"], role, True, reason=f"{role} 부여")
        assert status == 200 and json.loads(text)["outcome"] == "changed", text
        assert enroll(people[role]) == 200
    editor = people[EDIT]["account"]
    assert query(f"""SELECT actor_id, account_id, role, granted, role_version, reason, occurred_at > now() - interval '1 minute'
                     FROM operator_role_audit WHERE account_id = '{editor}' ORDER BY audit_id DESC LIMIT 1""") == \
        f"{boss['account']}|{editor}|quest_editor|t|2|quest_editor 부여|t"
    assert code(change(editor, PLACE, True, version=1)) == "ROLE_VERSION_CHANGED"
    assert code(change(boss["account"], SUPER, False)) == "LAST_SUPER_ADMIN"

    # The role and its audit row are one transaction: a failing audit insert leaves the role and version as they were.
    query("""CREATE FUNCTION fail_role_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit unavailable'; END; $$;
             CREATE TRIGGER fail_role_audit BEFORE INSERT ON operator_role_audit FOR EACH ROW EXECUTE FUNCTION fail_role_audit();""")
    try:
        failed = change(editor, PLACE, True, version=2)
        assert failed[0] >= 500, failed[:2]
    finally:
        query("DROP TRIGGER fail_role_audit ON operator_role_audit; DROP FUNCTION fail_role_audit();")
    assert query(f"SELECT operator_role_version, (SELECT count(*) FROM account_roles WHERE account_id = '{editor}') FROM accounts "
                 f"WHERE account_id = '{editor}'") == "2|1"

    # Every page and route for each role. The roles come from the database on each request.
    found = {
        "submission": query("SELECT submission_id FROM quest_submissions JOIN evidence_files USING (submission_id) LIMIT 1"),
        "place": query("SELECT place_id FROM places WHERE status = 'active' LIMIT 1"),
        "report": query("SELECT submission_id FROM place_submissions LIMIT 1"),
        "snapshot": query("SELECT snapshot_id FROM source_snapshots LIMIT 1"),
        "candidate": query("SELECT candidate_id FROM place_candidates LIMIT 1"),
        "draft": query(f"""INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, created_by, updated_by)
                           VALUES ('{fixture_id("operator roles draft" + suffix)}', '{program}', '권한 시험 초안', 'roles-check', '[]', '{editor}',
                                   '{editor}') RETURNING draft_id"""),
        "target": editor, "unknown": str(uuid.uuid4()),
    }
    assert all(found.values()), found
    checked = 0
    for name, person in people.items():
        for page, allowed in PAGES.items():
            status = call("GET", page.format(**found), person["cookie"])[0]
            assert status == (200 if name in allowed else 404), (name, page, status)
            checked += 1
        for (method, path), allowed in APIS.items():
            status, text, _ = call(method, path.format(**found), person["cookie"])
            if name in allowed:
                assert status not in (401, 403) and status < 500, (name, method, path, status, text[:200])
                if method != "GET":
                    assert call(method, path.format(**found), person["cookie"], origin="https://outside.invalid")[0] == 403
                    assert call(method, path.format(**found), person["cookie"], **{"Sec-Fetch-Site": "cross-site"})[0] == 403
            else:
                assert status == 403, (name, method, path, status, text[:200])
            checked += 1
        menu = call("GET", "/admin", person["cookie"])[1]
        assert all((f'href="{page}"' in menu) == (name in allowed) for page, allowed in PAGES.items() if "{" not in page and page.count("/") == 2)

    # Revoked roles stop at the next request; the browser cannot claim one.
    assert change(editor, EDIT, False)[0] == 200
    assert call("GET", f"/api/admin/quest-drafts/{found['draft']}", people[EDIT]["cookie"])[0] == 403
    assert call("GET", "/admin/quests", people[EDIT]["cookie"])[0] == 404
    assert call("POST", "/api/admin/quest-drafts", people[EDIT]["cookie"], {"role": EDIT, "actorId": boss["account"]})[0] == 403

    # Thirty minutes after the code, operator requests close until the next code.
    place = people[PLACE]
    query(f"UPDATE participant_web_sessions SET operator_authenticated_at = statement_timestamp() - interval '31 minutes' "
          f"WHERE operator_acr IS NOT NULL AND account_id = '{place['account']}'")
    assert code(call("GET", "/api/admin/place-submissions", place["cookie"])) == "OPERATOR_AUTH_REQUIRED"
    assert call("GET", "/admin/places", place["cookie"])[0] == 404
    assert "운영 화면 열기" in call("GET", "/admin", place["cookie"])[1]
    for _ in range(5):
        assert call("POST", operator, place["cookie"], {"code": "000000"})[0] == 401
    fresh = {"code": totp(place["secret"], step() + 1)}  # A step after the one used to enroll
    assert call("POST", operator, place["cookie"], fresh)[0] == 401  # The sixth try in five minutes, though the code is right
    query(f"UPDATE account_credentials SET totp_window = clock_timestamp() - interval '6 minutes' WHERE account_id = '{place['account']}'")
    assert call("POST", operator, place["cookie"], fresh)[0] == 200
    assert call("GET", "/api/admin/place-submissions", place["cookie"])[0] == 200

    # Each operator page opened is recorded for a year; the web login can only add rows.
    assert int(query(f"SELECT count(*) FROM operator_access WHERE account_id = '{boss['account']}' AND page = '/admin/accounts'")) >= 1
    assert web_may("has_any_column_privilege('{role}', 'operator_access', 'INSERT')")
    assert not web_may("has_any_column_privilege('{role}', 'operator_access', 'SELECT')")
    assert not web_may("has_table_privilege('{role}', 'operator_access', 'DELETE')")
    # An operator cannot close their own account.
    assert call("DELETE", "/api/me", people[REVIEW]["cookie"])[0] == 409

    accounts = "', '".join(person["account"] for person in people.values())
    query(f"""DELETE FROM account_roles WHERE account_id IN ('{accounts}');
              DELETE FROM participant_web_sessions WHERE account_id IN ('{accounts}')""")
    print(f"운영 역할 6종(역할 없음 포함)으로 운영 화면 {len(PAGES)}개와 운영 API {len(APIS)}개를 {checked}번 호출해 허용·거절을 확인했습니다. "
          "최초 최고관리자 1회 등록과 웹 실행 역할 거절, 인증 앱 봉인·5회 제한·30분 만료, 권한 판본 충돌, 감사 실패 시 권한 미변경, "
          "마지막 최고관리자 보호, 철회 직후 거절을 확인했습니다.")
