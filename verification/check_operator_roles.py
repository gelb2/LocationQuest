"""Operator accounts as OPERATOR-SECURITY-CANON.md describes them, through nickname sign-in and the authenticator code:
first super administrator, the one-time enrollment code, removing an authenticator, the 30-minute window, role versions,
audit in the same transaction, the last super administrator, and every operator page and API route for each role."""
import base64
import hashlib
import hmac
import json
import re
import struct
import time
import uuid
from urllib.parse import quote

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
    "/admin/programs": {PUBLISH, SUPER}, "/admin/accounts": {SUPER}, "/admin/settings": {SUPER}, "/admin/jobs": {REVIEW, SUPER},
}
# Routes answer 403 to anyone without the role, before they read the body. Changes get an empty body or an unknown ID.
APIS = {
    ("GET", "/api/admin/accounts/{target}/roles"): {SUPER}, ("PATCH", "/api/admin/accounts/{target}/roles"): {SUPER},
    ("POST", "/api/admin/accounts/{target}/enrollment"): {SUPER},
    ("GET", "/api/admin/place-outcomes"): {PLACE}, ("GET", "/api/admin/place-submissions"): {PLACE},
    ("POST", "/api/admin/place-submissions/{unknown}/review"): {PLACE}, ("PATCH", "/api/admin/places/{unknown}/availability"): {PLACE},
    ("POST", "/api/admin/programs"): {PUBLISH}, ("POST", "/api/admin/programs/{unknown}/participants"): {SUPER},
    ("PATCH", "/api/admin/quest-courses/{unknown}/availability"): {PUBLISH}, ("POST", "/api/admin/quest-courses/{unknown}/edition"): {PUBLISH},
    ("GET", "/api/admin/quest-drafts/{draft}"): {EDIT, PUBLISH}, ("GET", "/api/admin/quest-drafts/{draft}/preview"): {EDIT, PUBLISH},
    ("PATCH", "/api/admin/quest-drafts/{draft}"): {EDIT}, ("DELETE", "/api/admin/quest-drafts/{draft}"): {EDIT},
    ("POST", "/api/admin/quest-drafts"): {EDIT}, ("POST", "/api/admin/quest-drafts/{draft}/publish"): {PUBLISH},
    ("POST", "/api/admin/sources"): {PLACE}, ("POST", "/api/admin/source-candidates/{unknown}"): {PLACE},
    ("POST", "/api/admin/source-candidates/draft"): {EDIT}, ("POST", "/api/admin/submissions/{unknown}/review"): {REVIEW},
    ("PATCH", "/api/admin/settings"): {SUPER}, ("POST", "/api/admin/submissions/{unknown}/inspection"): {REVIEW},
    ("POST", "/api/admin/places/availability-batch"): {PLACE},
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

    # The authenticator: the first enrollment needs a one-time code; the secret is sealed with the server key.
    operator = "/api/session/operator"
    def step():
        return int(time.time()) // 30

    def enroll(person, enrollment=None, secret=None):
        value = {"code": totp(secret or person["secret"], step()), "secret": secret or person["secret"]}
        return call("POST", operator, person["cookie"], value if enrollment is None else {**value, "enrollmentCode": enrollment})

    no_code = "쓸 수 있는 인증 앱 등록 코드가 없습니다"
    assert enroll(people["none"], "00000-00000-00000")[0] == 403
    assert call("GET", "/admin/accounts", boss["cookie"])[0] == 404
    # The password and a working authenticator are not enough without the code.
    assert no_code in call("GET", "/admin", boss["cookie"])[1]
    assert code(enroll(boss)) == "ENROLLMENT_CODE_FAILED"
    assert not web_may("has_function_privilege('{role}', 'issue_operator_enrollment_by_owner(text,text)', 'EXECUTE')")
    assert not web_may("has_function_privilege('{role}', 'put_operator_enrollment(uuid,uuid,integer,text,bytea)', 'EXECUTE')")
    assert not web_may("has_column_privilege('{role}', 'account_credentials', 'enroll_digest', 'SELECT')")
    assert not web_may("has_any_column_privilege('{role}', 'operator_enrollment_audit', 'INSERT')")
    assert not web_may("has_table_privilege('{role}', 'operator_enrollment_audit', 'UPDATE')")
    assert not web_may("has_table_privilege('{role}', 'operator_enrollment_audit', 'DELETE')")
    refuses(f"issue_operator_enrollment_by_owner('{boss['nickname']}', ' ')", "A reason is required")
    # The database owner issues the first super administrator's code. Only its SHA-256 is kept, for 24 hours.
    first = query(f"SELECT issue_operator_enrollment_by_owner('{boss['nickname']}', '첫 최고관리자 등록 코드')")
    assert re.fullmatch(r"[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){2}", first), first
    assert query(f"""SELECT enroll_digest = sha256(convert_to('{first.replace("-", "")}', 'UTF8')),
                            enroll_expires_at - clock_timestamp() BETWEEN interval '23 hours 59 minutes' AND interval '24 hours',
                            position('{first.replace("-", "")}' IN row_to_json(c)::text) = 0
                     FROM account_credentials c WHERE account_id = '{boss['account']}'""") == "t|t|t"
    assert query(f"SELECT actor_id IS NULL, removed, reason FROM operator_enrollment_audit WHERE account_id = '{boss['account']}'") == \
        "t|f|첫 최고관리자 등록 코드"
    page = call("GET", "/admin", boss["cookie"])[1]
    assert no_code not in page and "인증 앱 등록</button>" in page  # The code field and the QR code are drawn in the browser
    assert code(enroll(boss, "00000-00000-00000")) == "ENROLLMENT_CODE_FAILED"
    assert enroll(boss, first.lower().replace("-", " "))[0] == 200  # Case, spaces and dashes do not matter
    assert query(f"SELECT enroll_digest IS NULL FROM account_credentials WHERE account_id = '{boss['account']}'") == "t"  # Used once
    sealed = query(f"SELECT totp_sealed FROM account_credentials WHERE account_id = '{boss['account']}'")
    assert sealed and boss["secret"] not in sealed and boss["secret"] not in base64.urlsafe_b64decode(sealed + "==").decode("latin-1")
    assert not web_may("has_column_privilege('{role}', 'account_credentials', 'totp_sealed', 'SELECT')")

    def roles_of(account):
        return json.loads(call("GET", f"/api/admin/accounts/{account}/roles", boss["cookie"])[1])

    def change(account, role, granted, version=None, reason="권한 시험"):
        version = roles_of(account)["version"] if version is None else version
        return call("PATCH", f"/api/admin/accounts/{account}/roles", boss["cookie"],
                    {"role": role, "granted": granted, "version": version, "reason": reason})

    # A role given to an account without an authenticator answers with its enrollment code, recorded at the grant's version.
    for role in ROLES[:-1]:
        status, text, _ = change(people[role]["account"], role, True, reason=f"{role} 부여")
        answer = json.loads(text)
        assert status == 200 and answer["outcome"] == "changed" and answer["enrollmentCode"] != first, text
        people[role]["enrollment"] = answer["enrollmentCode"]
    editor = people[EDIT]["account"]
    assert query(f"""SELECT actor_id, account_id, role, granted, role_version, reason, occurred_at > now() - interval '1 minute'
                     FROM operator_role_audit WHERE account_id = '{editor}' ORDER BY audit_id DESC LIMIT 1""") == \
        f"{boss['account']}|{editor}|quest_editor|t|2|quest_editor 부여|t"
    assert query(f"SELECT actor_id, removed, role_version, reason FROM operator_enrollment_audit WHERE account_id = '{editor}'") == \
        f"{boss['account']}|f|2|quest_editor 부여"
    # An expired code fails; a new code replaces the old one.
    place = people[PLACE]
    query(f"UPDATE account_credentials SET enroll_expires_at = clock_timestamp() - interval '1 second' WHERE account_id = '{place['account']}'")
    assert no_code in call("GET", "/admin", place["cookie"])[1]
    assert code(enroll(place, place["enrollment"])) == "ENROLLMENT_CODE_FAILED"
    status, text, _ = call("POST", f"/api/admin/accounts/{place['account']}/enrollment", boss["cookie"],
                           {"version": roles_of(place["account"])["version"], "reason": "등록 코드 만료"})
    assert status == 200 and json.loads(text)["outcome"] == "issued", text
    assert code(enroll(place, place["enrollment"])) == "ENROLLMENT_CODE_FAILED"
    place["enrollment"] = json.loads(text)["enrollmentCode"]
    for role in ROLES[:-1]:
        assert enroll(people[role], people[role]["enrollment"])[0] == 200, role
    assert code(enroll(people[EDIT], people[EDIT]["enrollment"])) == "OPERATOR_ALREADY_ENROLLED"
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

    # Revoked roles stop at the next request; the browser cannot claim one. An enrolled account gets no new code.
    assert "enrollmentCode" not in json.loads(change(editor, EDIT, False)[1])
    assert "enrollmentCode" not in json.loads(change(editor, EDIT, True)[1])
    assert query(f"SELECT count(*) FROM operator_enrollment_audit WHERE account_id = '{editor}'") == "1"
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

    # A super administrator removes another operator's authenticator: one transaction, the sessions it verified close,
    # and the operator enrolls again with the new code. Never one's own.
    reviewer = people[REVIEW]
    def reset(account, version=None, reason="휴대폰 분실"):
        version = roles_of(account)["version"] if version is None else version
        return call("POST", f"/api/admin/accounts/{account}/enrollment", boss["cookie"], {"version": version, "reason": reason})

    assert code(reset(boss["account"])) == "OWN_AUTHENTICATOR"
    assert code(reset(reviewer["account"], version=1)) == "ROLE_VERSION_CHANGED"
    assert code(reset(reviewer["account"], reason=" ")) == "INVALID_ENROLLMENT"
    before = int(roles_of(reviewer["account"])["version"])
    query("""CREATE FUNCTION fail_enrollment_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit unavailable'; END; $$;
             CREATE TRIGGER fail_enrollment_audit BEFORE INSERT ON operator_enrollment_audit FOR EACH ROW EXECUTE FUNCTION fail_enrollment_audit();""")
    try:
        failed = reset(reviewer["account"])
        assert failed[0] >= 500, failed[:2]
    finally:
        query("DROP TRIGGER fail_enrollment_audit ON operator_enrollment_audit; DROP FUNCTION fail_enrollment_audit();")
    state = f"SELECT operator_role_version, totp_sealed IS NULL FROM accounts JOIN account_credentials USING (account_id) WHERE account_id = '{reviewer['account']}'"
    assert query(state) == f"{before}|f"
    assert call("GET", "/admin/submissions", reviewer["cookie"])[0] == 200
    status, text, _ = reset(reviewer["account"])
    answer = json.loads(text)
    assert status == 200 and answer["outcome"] == "reset", text
    assert query(state) == f"{before + 1}|t"
    assert query(f"""SELECT actor_id, removed, role_version, reason, expires_at - occurred_at BETWEEN interval '23 hours 59 minutes' AND interval '24 hours'
                     FROM operator_enrollment_audit WHERE account_id = '{reviewer['account']}' ORDER BY audit_id DESC LIMIT 1""") == \
        f"{boss['account']}|t|{before + 1}|휴대폰 분실|t"
    assert call("GET", "/admin/submissions", reviewer["cookie"])[0] == 404
    page = call("GET", "/admin", reviewer["cookie"])[1]
    assert no_code not in page and "인증 앱 등록</button>" in page
    assert code(call("POST", operator, reviewer["cookie"], {"code": totp(reviewer["secret"], step() + 1)})) == "OPERATOR_CODE_FAILED"
    phone = base64.b32encode(hashlib.sha256(("new phone" + suffix).encode()).digest()[:20]).decode()
    assert enroll(reviewer, answer["enrollmentCode"], phone)[0] == 200
    assert call("GET", "/admin/submissions", reviewer["cookie"])[0] == 200
    shown = call("GET", "/admin/accounts?account=" + quote(reviewer["nickname"]), boss["cookie"])[1]
    assert "인증 앱 등록 해제 · 등록 코드 발급" in shown and "휴대폰 분실" in shown and "등록함" in shown

    # The only super administrator who lost the app: the database owner issues the code, and nobody else's role changes.
    again = query(f"SELECT issue_operator_enrollment_by_owner('{boss['nickname']}', '혼자인 최고관리자의 휴대폰 분실')")
    assert call("GET", "/admin/accounts", boss["cookie"])[0] == 404
    assert enroll(boss, again, phone)[0] == 200
    assert call("GET", "/admin/accounts", boss["cookie"])[0] == 200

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
          "최초 최고관리자 1회 등록과 웹 실행 역할 거절, 등록 코드 없음·틀림·만료·교체·재사용 거절, 인증 앱 해제의 판본·본인·기록 실패 거절과 "
          "세션 종료·재등록, DB 소유자 발급, 인증 앱 봉인·5회 제한·30분 만료, 권한 판본 충돌, 감사 실패 시 권한 미변경, "
          "마지막 최고관리자 보호, 철회 직후 거절을 확인했습니다.")
