"""Operator accounts as OPERATOR-SECURITY-CANON.md describes them, each made in the CMS by `admin` and signed in at /admin/login
with username and password only (2026-12-06): roles given at creation, the session's 12-hour end, the owner's authenticator command kept
for the turned-off step, role versions, audit in the same transaction, the last super administrator, and every operator page and API
route for each role."""
import json
import re
import secrets
import subprocess
import time
import uuid
from urllib.parse import parse_qs, quote, urlencode, urlsplit

from check_cms_editing import check_cms_editing
from check_operator_accounts import ROOT, make_operator, new_secret, operator_call, sign_in
from check_web_oidc import HOST, ORIGIN

ROLES = ("quest_editor", "quest_publisher", "place_admin", "quest_reviewer", "super_admin")
EDIT, PUBLISH, PLACE, REVIEW, SUPER = ROLES
# Pages answer 404 to anyone without the role. OPERATOR-SECURITY-CANON.md#운영자-역할
PAGES = {
    "/admin/submissions": {REVIEW}, "/admin/submissions/decided": {REVIEW}, "/admin/submissions/{submission}": {REVIEW},
    "/admin/places": {PLACE}, "/admin/places/{place}": {PLACE}, "/admin/place-submissions": {PLACE}, "/admin/place-submissions/{report}": {PLACE},
    "/admin/outcomes": {PLACE}, "/admin/failures": {PLACE},
    "/admin/places/checks": {PLACE}, "/admin/places/checks/none": {PLACE}, "/admin/places/checks/differences": {PLACE},
    "/admin/sources": {PLACE, EDIT}, "/admin/sources/{snapshot}": {PLACE, EDIT}, "/admin/sources/candidates/{candidate}": {PLACE, EDIT},
    "/admin/quests": {EDIT, PUBLISH}, "/admin/quests/{draft}": {EDIT, PUBLISH},
    "/admin/programs": {PUBLISH, SUPER}, "/admin/accounts": {SUPER}, "/admin/settings": {SUPER}, "/admin/audit": {SUPER}, "/admin/system": {SUPER},
    "/admin/jobs": {REVIEW, SUPER}, "/admin/reports": {PUBLISH, SUPER}, "/admin/quests/compose": {EDIT}, "/admin/connect": {EDIT, PUBLISH},
    "/admin/members": {SUPER, PUBLISH, REVIEW}, "/admin/members/{member}": {SUPER, PUBLISH, REVIEW}, "/admin/argos-copy": {SUPER}, "/admin/argos-copy/talk": {SUPER},
    "/admin/buildings": {PLACE}, "/admin/buildings/item?key=osm%2Fway%2F1": {PLACE}, "/admin/ai-usage": {SUPER}, "/admin/visits": {SUPER}, "/admin/argos-course": {SUPER}, "/admin/tours": {SUPER}, "/admin/sights": {SUPER},
}
# These screens open from a list, tab or contextual link.
CHILD_PAGES = {
    "/admin/argos-copy/talk", "/admin/buildings/item?key=osm%2Fway%2F1", "/admin/members/{member}",
    "/admin/place-submissions/{report}", "/admin/places/{place}", "/admin/places/checks/none", "/admin/quests/{draft}",
    "/admin/quests/compose", "/admin/sources/{snapshot}", "/admin/sources/candidates/{candidate}",
    "/admin/submissions/{submission}", "/admin/submissions/decided",
}
# Routes answer 403 to anyone without the role, before they read the body. Changes get an empty body or an unknown ID.
APIS = {
    ("GET", "/api/admin/accounts/{target}/roles"): {SUPER}, ("PATCH", "/api/admin/accounts/{target}/roles"): {SUPER},
    ("GET", "/api/admin/audit"): {SUPER}, ("POST", "/api/admin/accounts"): {SUPER},
    ("GET", "/api/admin/ai-connections"): {EDIT, PUBLISH}, ("DELETE", "/api/admin/ai-connections?id={unknown}"): {EDIT, PUBLISH},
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
    ("POST", "/api/admin/places/availability-batch"): {PLACE}, ("POST", "/api/admin/sources/{unknown}/rechecks"): {PLACE},
    ("GET", "/api/admin/reports/program"): {PUBLISH, SUPER},
    ("POST", "/api/admin/places/{unknown}/features"): {PLACE}, ("POST", "/api/admin/places/{unknown}/features/{unknown}"): {PLACE},
    ("GET", "/api/admin/feature-checks/{unknown}/photo"): {PLACE},
    ("POST", "/api/admin/sources/compose"): {EDIT}, ("POST", "/api/admin/sources/compose/draft"): {EDIT},
    ("POST", "/api/admin/programs/{unknown}/invites"): {SUPER}, ("DELETE", "/api/admin/programs/{unknown}/invites/{unknown}"): {SUPER},
    ("POST", "/api/admin/members/{unknown}/suspension"): {SUPER},
    ("GET", "/api/admin/argos-copy"): {SUPER}, ("POST", "/api/admin/argos-copy"): {SUPER}, ("POST", "/api/admin/argos-copy/bulk"): {SUPER},
    ("POST", "/api/admin/argos-copy/import"): {SUPER}, ("GET", "/api/admin/argos-copy/export"): {SUPER},
    ("GET", "/api/admin/argos-copy/history?id=river"): {SUPER}, ("POST", "/api/admin/argos-copy/restore"): {SUPER},
    ("POST", "/api/admin/argos-copy/publish"): {SUPER},
}


def check_operator_roles(request, query, fixture_id, web_role, admin, node, owner_env, suffix=""):
    operator = operator_call(request)

    def call(method, path, cookie="", value=None, origin=ORIGIN, **headers):
        status, text, fresh, _ = operator(method, path, cookie, value, origin, **headers)
        return status, text, fresh

    def code(response):
        return json.loads(response[1]).get("code")

    def web_may(check):
        return query(f"SELECT {check.format(role=web_role)}") == "t"

    program = fixture_id("operator roles program" + suffix)
    query(f"INSERT INTO programs (program_id, open_join) VALUES ('{program}', true)")
    boss = {**admin, "nickname": admin["username"]}
    assert query("SELECT string_agg(o.username, ',') FROM account_roles r JOIN operator_accounts o USING (account_id) WHERE role = 'super_admin'") == "admin", \
        "Another check left a super administrator"

    # The web login cannot set a password, read a hash, an authenticator secret or a session, nor write operator accounts.
    assert not web_may("has_function_privilege('{role}', 'set_operator_password(text,text,text)', 'EXECUTE')")
    assert not web_may("has_function_privilege('{role}', 'ensure_admin_operator()', 'EXECUTE')")
    assert not web_may("has_function_privilege('{role}', 'change_operator_role(uuid,uuid,text,boolean,integer,text)', 'EXECUTE')")
    for signature in ("begin_operator_totp(uuid)", "enroll_operator_totp(uuid,text)", "finish_operator_totp(uuid,bytea,bigint)",
                      "reset_operator_totp(uuid,uuid,integer,text)"):
        assert not web_may(f"has_function_privilege('{{role}}', '{signature}', 'EXECUTE')"), signature
    for column in ("password_hash", "totp_sealed", "login_attempts", "totp_step"):
        assert not web_may(f"has_column_privilege('{{role}}', 'operator_accounts', '{column}', 'SELECT')"), column
    assert not web_may("has_any_column_privilege('{role}', 'operator_sessions', 'SELECT')")
    for action in ("INSERT", "UPDATE", "DELETE"):
        assert not web_may(f"has_table_privilege('{{role}}', 'operator_accounts', '{action}')"), action
        assert not web_may(f"has_table_privilege('{{role}}', 'operator_account_audit', '{action}')"), action
    assert not web_may("has_any_column_privilege('{role}', 'operator_enrollment_audit', 'INSERT')")
    assert not web_may("has_table_privilege('{role}', 'operator_enrollment_audit', 'UPDATE')")
    assert not web_may("has_table_privilege('{role}', 'operator_enrollment_audit', 'DELETE')")

    # One account for each role, made by admin in the CMS with the operator's own password; the first sign-in registers the authenticator.
    people = {SUPER: boss}
    for name in ("none", *ROLES[:-1]):
        password = secrets.token_urlsafe(15)
        username = f"role-{name.replace('_', '-')}{suffix}".lower()
        account = make_operator(operator, boss["cookie"], username, [name if name != "none" else EDIT], password, reason=f"{name} 부여")
        person = {"account": account, "nickname": username, "password": password, "secret": new_secret()}
        person["cookie"] = sign_in(operator, username, password, person["secret"], enroll=True)
        people[name] = person
    none = people["none"]
    assert code(call("PATCH", f"/api/admin/accounts/{none['account']}/roles", boss["cookie"],
                     {"role": EDIT, "granted": False, "version": 2, "reason": "역할 없음 시험"})) is None
    # Username and password alone: no authenticator is registered at the first sign-in.
    assert query(f"SELECT totp_sealed IS NULL FROM operator_accounts WHERE account_id = '{people[EDIT]['account']}'") == "t"
    # A participant account takes no role.
    participant = query("SELECT md5('visitor')::uuid")
    assert code(call("PATCH", f"/api/admin/accounts/{participant}/roles", boss["cookie"],
                     {"role": EDIT, "granted": True, "version": 1, "reason": "참가자 계정"})) == "NOT_OPERATOR_ACCOUNT"

    def roles_of(account):
        return json.loads(call("GET", f"/api/admin/accounts/{account}/roles", boss["cookie"])[1])

    def change(account, role, granted, version=None, reason="권한 시험"):
        version = roles_of(account)["version"] if version is None else version
        return call("PATCH", f"/api/admin/accounts/{account}/roles", boss["cookie"],
                    {"role": role, "granted": granted, "version": version, "reason": reason})

    editor = people[EDIT]["account"]
    assert query(f"""SELECT actor_id, account_id, role, granted, role_version, reason, occurred_at > now() - interval '1 minute'
                     FROM operator_role_audit WHERE account_id = '{editor}' ORDER BY audit_id DESC LIMIT 1""") == \
        f"{boss['account']}|{editor}|quest_editor|t|2|quest_editor 부여|t"
    assert query(f"SELECT count(*) FROM operator_enrollment_audit WHERE account_id = '{editor}'") == "0"
    assert code(change(editor, PLACE, True, version=1)) == "ROLE_VERSION_CHANGED"
    assert code(change(boss["account"], SUPER, False)) == "LAST_SUPER_ADMIN"
    # A role no longer given (055 moved reward_admin off participant accounts with the others) shows, and is revoked but never given.
    old = people[REVIEW]
    query(f"INSERT INTO account_roles VALUES ('{old['account']}', 'reward_admin')")
    shown = call("GET", "/admin/accounts?account=" + quote(old["nickname"]), boss["cookie"])[1]
    assert "reward_admin(예전 역할)" in shown and "reward_admin(예전 역할, 철회만)" in shown
    assert code(change(old["account"], "reward_admin", True)) == "INVALID_ROLE_CHANGE"
    assert json.loads(change(old["account"], "reward_admin", False, reason="예전 역할 정리")[1]) == {"outcome": "changed"}
    assert query(f"""SELECT (SELECT count(*) FROM account_roles WHERE account_id = '{old['account']}' AND role = 'reward_admin'),
                            (SELECT actor_id || ' ' || role || ' ' || granted || ' ' || reason FROM operator_role_audit
                             WHERE account_id = '{old['account']}' ORDER BY audit_id DESC LIMIT 1)""") == f"0|{boss['account']} reward_admin false 예전 역할 정리"
    assert "reward_admin" not in call("GET", "/admin/accounts?account=" + quote(old["nickname"]), boss["cookie"])[1].split("최근 권한 변경")[0]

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
        "target": editor, "unknown": str(uuid.uuid4()), "member": participant,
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
        home = call("GET", "/admin", person["cookie"])[1]
        expected = {"/admin", *(page for page, allowed in PAGES.items() if name in allowed and page not in CHILD_PAGES)}
        menus = re.findall(r'<nav aria-label="운영 메뉴"[^>]*>(.*?)</nav>', home, flags=re.S)
        assert len(menus) == 2, name
        for menu in menus:
            assert set(re.findall(r'href="([^"]+)"', menu)) == expected, name
        for link in expected:
            assert call("GET", link, person["cookie"])[0] == 200, (name, link)

    promoted = query("""SELECT c.snapshot_id, c.candidate_id, s.place_id
                         FROM place_candidates c JOIN place_submissions s USING (submission_id)
                         JOIN places p ON p.place_id = s.place_id
                         WHERE c.state = 'published' AND p.status = 'active' LIMIT 1""").split("|")
    assert len(promoted) == 3, promoted
    snapshot, candidate, promoted_place = promoted
    candidate_path = f"/admin/sources/candidates/{candidate}"
    place_link = f'href="/admin/places/{promoted_place}"'
    assert place_link not in call("GET", candidate_path, people[EDIT]["cookie"])[1]
    assert place_link in call("GET", candidate_path, people[PLACE]["cookie"])[1]
    assert call("GET", f"/admin/sources/{snapshot}", people[EDIT]["cookie"])[0] == 200
    assert call("GET", f"/admin/places/{promoted_place}", people[EDIT]["cookie"])[0] == 404
    assert call("GET", f"/admin/places/{promoted_place}", people[PLACE]["cookie"])[0] == 200
    assert call("GET", candidate_path, boss["cookie"])[0] == 404

    # Today's tasks: each role's waiting work with its number, waiting work first, each opening the screen where it is done.
    waiting = {
        "photos": int(query("""SELECT count(*) FROM quest_submissions submission JOIN quest_issues issue USING (issue_id)
                               WHERE submission.status = 'pending' AND issue.state = 'in_review'""")),
        "reports": int(query("SELECT count(*) FROM place_submissions WHERE state = 'submitted'")),
        "drafts": int(query("SELECT count(*) FROM quest_course_drafts WHERE state = 'draft'")),
        "failures": int(query("SELECT coalesce(sum(times), 0) FROM screen_failures WHERE day = (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date")),
        "features": int(query("""SELECT count(*) FROM place_features f JOIN places p USING (place_id)
                                 WHERE p.status IN ('active', 'paused') AND f.status IN ('unverified', 'location_matched', 'second_source')""")),
    }
    assert waiting["drafts"] >= 1  # The draft made above
    tasks = {
        "none": [], SUPER: [],
        REVIEW: [("심사할 사진", "/admin/submissions", waiting["photos"], "장")],
        PLACE: [("검수할 장소 제보", "/admin/place-submissions", waiting["reports"], "건"), ("승인을 기다리는 장소 후보", "/admin/sources", None, "곳"),
                ("현장 확인을 기다리는 장소 특징", "/admin/places/checks", waiting["features"], "개"),
                ("최근 30일 참가자가 건너뛴 장소", "/admin/outcomes", None, "곳"), ("새 판본에 없는 공개 장소", "/admin/sources", None, "곳"),
                ("오늘 참가자 화면 오류", "/admin/failures", waiting["failures"], "건")],
        PUBLISH: [("게시를 기다리는 코스 초안", "/admin/quests", waiting["drafts"], "개"), ("완주할 수 없는 코스", "/admin/quests", None, "개")],
        EDIT: [("편집 중인 코스 초안", "/admin/quests", waiting["drafts"], "개")],
    }
    labels = {label for listed in tasks.values() for label, *_ in listed}
    for name, person in people.items():
        home = call("GET", "/admin", person["cookie"])[1]
        assert ("오늘 할 일" in home) == bool(tasks[name]) and ("운영 현황" in home) == (name != "none"), name
        shown = [match.groups() for item in re.findall(r"<li(?:\s[^>]*)?>(.*?)</li>", home)
                 for match in [re.search(r'<a href="([^"]+)"[^>]*>([^<]+)</a>.*?<(strong|span)>(\d+)([^<]+)</', item)]
                 if match and match.group(2) in labels]
        numbers = {label: int(number) for _, label, _, number, _ in shown}
        defined = [label for label, *_ in tasks[name]]
        assert [label for _, label, *_ in shown] == \
            [label for label in defined if numbers[label] > 0] + [label for label in defined if numbers[label] == 0], (name, shown)
        for label, href, count, unit in tasks[name]:
            link, _, tag, number, written = next(row for row in shown if row[1] == label)
            assert link.startswith(href) and written == unit and (count is None or int(number) == count), (name, label, link, number)
            assert (tag == "strong") == (int(number) > 0)
            assert call("GET", link, person["cookie"])[0] == 200, (name, link)
        if name == REVIEW:
            assert ("가장 오래 기다린 사진" in home) == (waiting["photos"] > 0)

    # Today and seven days start at midnight in Korea: a retake request one minute before it and one a minute after.
    def figures(cookie):
        home = call("GET", "/admin", cookie)[1]
        return {label: (int(today), int(week)) for label, today, week in
                re.findall(r'<tr><th scope="row">([^<]+)</th><td>(\d+)</td><td>(\d+)</td></tr>', home)}
    before = figures(boss["cookie"])
    # The two AI app rows came with the AI app's acceptance and photos (2026-12-07).
    assert list(before) == ["미션 발급", "사진 접수", "승인", "재촬영 요청", "시간 초과", "코스 완주", "AI 앱 사진 접수", "AI 앱 제출 심사 대기", "새 회원"], before
    model = query("SELECT review_id FROM quest_reviews ORDER BY reviewed_at LIMIT 1")
    midnight = "date_trunc('day', statement_timestamp() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul'"
    query(f"""INSERT INTO quest_reviews (issue_id, submission_id, reviewer_id, request_key, state_version, decision, reason, reviewed_at)
              SELECT issue_id, submission_id, reviewer_id, 'midnight-' || side, state_version + 1000 + side, 'needs_resubmission',
                     '자정 경계 시험', {midnight} + (2 * side - 1) * interval '1 minute'
              FROM quest_reviews, generate_series(0, 1) side WHERE review_id = '{model}'""")
    try:
        after = figures(boss["cookie"])
        assert after["재촬영 요청"] == (before["재촬영 요청"][0] + 1, before["재촬영 요청"][1] + 2), (before, after)
    finally:
        query("DELETE FROM quest_reviews WHERE reason = '자정 경계 시험'")

    # Revoked roles stop at the next request; the browser cannot claim one. An enrolled account gets no new code.
    assert json.loads(change(editor, EDIT, False)[1]) == {"outcome": "changed"}
    assert json.loads(change(editor, EDIT, True)[1]) == {"outcome": "changed"}
    assert query(f"SELECT count(*) FROM operator_enrollment_audit WHERE account_id = '{editor}'") == "0"
    assert change(editor, EDIT, False)[0] == 200
    assert call("GET", f"/api/admin/quest-drafts/{found['draft']}", people[EDIT]["cookie"])[0] == 403
    assert call("GET", "/admin/quests", people[EDIT]["cookie"])[0] == 404
    assert call("POST", "/api/admin/quest-drafts", people[EDIT]["cookie"], {"role": EDIT, "actorId": boss["account"]})[0] == 403

    # Username and password alone (2026-12-06): an old authenticator time changes nothing; the 12-hour end of the session closes requests.
    place = people[PLACE]
    query(f"UPDATE operator_sessions SET verified_at = statement_timestamp() - interval '31 minutes' WHERE account_id = '{place['account']}'")
    assert call("GET", "/api/admin/place-submissions", place["cookie"])[0] == 200 and call("GET", "/admin/places", place["cookie"])[0] == 200
    query(f"UPDATE operator_sessions SET expires_at = statement_timestamp() - interval '1 second' WHERE account_id = '{place['account']}'")
    assert code(call("GET", "/api/admin/place-submissions", place["cookie"])) == "AUTH_REQUIRED"
    asked = "/admin/places?" + urlencode({"q": "복귀 시험"})
    status, _, _, response = operator("GET", asked, place["cookie"], **{"x-operator-return": "/admin/settings"})
    sign_in_url = urlsplit(response["location"])
    assert status == 307 and sign_in_url.path == "/admin/login"
    assert parse_qs(sign_in_url.query) == {"next": [asked]}
    place["cookie"] = sign_in(operator, place["nickname"], place["password"])
    status, _, _, response = operator("GET", sign_in_url.path + "?" + sign_in_url.query, place["cookie"])
    assert status == 307 and urlsplit(response["location"])[2:4] == urlsplit(asked)[2:4]
    assert operator("GET", asked, place["cookie"])[0] == 200
    assert query(f"SELECT count(*) FROM operator_access WHERE account_id = '{place['account']}' AND page LIKE '/admin/places?%'") == "0"
    assert call("GET", "/api/admin/place-submissions", place["cookie"])[0] == 200

    reviewer = people[REVIEW]
    # The owner's command that removes an authenticator, kept for the step turned off on 2026-12-06: a registration from before (made here
    # by SQL) goes with a record and the account's sign-ins close. Nobody else's role changes. The web login cannot run its function.
    query("UPDATE operator_accounts SET totp_sealed = 'sealed-before-2026-12-06' WHERE username = 'admin'")
    assert not web_may("has_function_privilege('{role}', 'remove_operator_authenticator(text,text)', 'EXECUTE')")
    command = lambda *names: subprocess.run([*node, "scripts/reset-operator-authenticator.mjs", *names], cwd=ROOT, env=owner_env, timeout=60,
                                            capture_output=True, text=True)
    usage = command()
    assert usage.returncode == 2 and "사용법" in usage.stderr, usage
    unknown = command("nobody-here")
    assert unknown.returncode == 1 and "운영자 계정이 없습니다" in unknown.stderr, unknown
    version = int(query(f"SELECT operator_role_version FROM accounts WHERE account_id = '{boss['account']}'"))
    others = query("SELECT string_agg(account_id || role, ',' ORDER BY account_id, role) FROM account_roles")
    removed = command("admin")
    assert removed.returncode == 0 and "admin 인증 앱 등록을 해제했습니다" in removed.stdout and "운영 로그인" in removed.stdout, removed
    assert query(f"SELECT operator_role_version, totp_sealed IS NULL FROM accounts JOIN operator_accounts USING (account_id) "
                 f"WHERE account_id = '{boss['account']}'") == f"{version + 1}|t"
    assert query(f"""SELECT actor_id IS NULL, removed, role_version, reason, expires_at IS NULL
                     FROM operator_enrollment_audit WHERE account_id = '{boss['account']}' ORDER BY audit_id DESC LIMIT 1""") == \
        f"t|t|{version + 1}|DB 소유자의 인증 앱 해제 명령|t"
    assert query(f"SELECT count(*) FROM operator_sessions WHERE account_id = '{boss['account']}'") == "0"
    assert query("SELECT string_agg(account_id || role, ',' ORDER BY account_id, role) FROM account_roles") == others
    assert call("GET", "/admin/accounts", boss["cookie"])[0] == 307
    again = command("admin")
    assert again.returncode == 1 and "인증 앱을 등록하지 않았습니다" in again.stderr, again
    fresh = sign_in(operator, "admin", boss["password"])
    boss.update(cookie=fresh)
    admin.update(cookie=fresh)
    status, shown, _ = call("GET", "/admin/accounts", boss["cookie"])
    assert status == 200 and "admin · 내 계정" in shown and "DB 소유자의 인증 앱 해제 명령" in shown
    assert f"<h2>{reviewer['nickname']}</h2>" in call("GET", "/admin/accounts?account=" + quote(reviewer["nickname"]), boss["cookie"])[1]

    # Change, access and failed sign-in records: super administrators only, newest first, fifty a page. Read only.
    for paused, reason in ((True, "기록 시험 일시 중지"), (False, "기록 시험 재개")):
        status, text, _ = call("PATCH", f"/api/admin/places/{found['place']}/availability", place["cookie"], {"paused": paused, "reason": reason})
        assert status == 200, text
    assert call("POST", "/api/admin/session", "", {"username": place["nickname"], "password": "wrong-password-1"})[0] == 401
    kept = query("SELECT count(*) FROM operator_auth_failures")
    assert call("POST", "/api/session/login", "", {"nickname": "참가자" + suffix, "password": "wrong-password-1"})[0] == 401
    assert query("SELECT count(*) FROM operator_auth_failures") == kept  # A participant's wrong password leaves nothing
    query(f"INSERT INTO operator_access (account_id, page, network, opened_at) VALUES ('{boss['account']}', '/admin/old-page-{suffix}', '', "
          "statement_timestamp() - interval '400 days')")

    # Game copy and buildings: a saved text, a deleted one, a release, an operator's building and a publish. A setting an agent saved is not listed.
    # The calls above published once or more, so the revisions go on from there.
    released, built = (int(query(f"SELECT coalesce(max(revision), 0) + 1 FROM {table}")) for table in ("argos_copy_releases", "building_releases WHERE city = 'seoul'"))
    query(f"""INSERT INTO argos_copy_versions (item_id, version, content, status, origin, actor) VALUES
                ('STAGE_1', 1, '{{"situation": "STAGE_1"}}', 'pending', 'upload', '{boss['account']}'),
                ('t-audit', 1, '{{"situation": "memory", "deleted": true}}', 'approved', 'operator', '{boss['account']}');
              INSERT INTO argos_copy_releases (revision, item_count, actor) VALUES ({released}, 2, '{boss['account']}');
              INSERT INTO building_settings (building_key, version, settings, origin, identity, actor, note) VALUES
                ('osm/way/1', 1, '{{}}', 'agent', '{{}}', '{boss['account']}', NULL), ('osm/way/1', 2, '{{}}', 'operator', '{{}}', '{boss['account']}', '벽 색');
              INSERT INTO building_releases (city, revision, manifest, origin, actor) VALUES ('seoul', {built}, '{{}}', 'operator', '{boss['account']}')""")

    def audit(arguments=""):
        status, text, _ = call("GET", "/api/admin/audit" + arguments, boss["cookie"])
        return status, json.loads(text)

    status, everything = audit()
    rows = everything["rows"]
    assert status == 200 and len(rows) == 50 and everything["next"], len(rows)
    assert rows == sorted(rows, key=lambda row: row["occurredAt"], reverse=True)
    second = audit("?before=" + quote(everything["next"]))[1]["rows"]
    assert second and not {row["cursor"] for row in second} & {row["cursor"] for row in rows}
    assert second[0]["occurredAt"] <= rows[-1]["occurredAt"]
    tables = {
        "account": "operator_account_audit", "role": "operator_role_audit", "enrollment": "operator_enrollment_audit", "place": "place_availability_audit",
        "course": "course_availability_audit", "publish": "quest_course_drafts WHERE state = 'published'",
        "archive": "quest_course_drafts WHERE state = 'archived'",
        "photo": "quest_reviews WHERE reviewer_id <> '00000000-0000-4000-8000-000000000015'",
        "report": "place_submissions WHERE reviewed_at IS NOT NULL AND request_key NOT LIKE 'source.%'",
        "candidate": "place_candidates WHERE decided_at IS NOT NULL",
        "access": "operator_access WHERE opened_at >= statement_timestamp() - interval '1 year'", "failure": "operator_auth_failures",
        "copy": "(SELECT 1 FROM argos_copy_versions UNION ALL SELECT 1 FROM argos_copy_releases) saved",
        "building": "(SELECT 1 FROM building_settings WHERE origin IN ('operator', 'restore') UNION ALL SELECT 1 FROM building_releases) saved",
    }
    for kind, table in tables.items():
        listed = audit("?kind=" + kind)[1]["rows"]
        assert {row["kind"] for row in listed} <= {kind}, kind
        assert len(listed) == min(50, int(query(f"SELECT count(*) FROM {table}"))), kind
    texts = audit("?kind=copy")[1]["rows"]
    assert {(row["subject"], row["detail"], row["flag"]) for row in texts} >= {(f"{released}번째 내보내기 · 기본과 다른 문구 2개", "publish", None),
        ("t-audit · 1번 판본", "operator approved", True), ("STAGE_1 · 1번 판본", "upload pending", False)}, texts
    assert audit("?kind=copy&before=" + quote(texts[0]["cursor"]))[1]["rows"] == texts[1:]
    assert [row["targetId"] for row in audit("?kind=copy&target=STAGE")[1]["rows"]] == ["STAGE_1"]
    houses = {(row["subject"], row["detail"], row["reason"]) for row in audit("?kind=building")[1]["rows"]}
    assert houses >= {(f"지도 {built}번째 발행", "publish operator", None), ("osm/way/1 · 2번 판본", "operator", "벽 색")}, houses
    assert not any("1번 판본" in subject and "osm/way/1 " in subject for subject, _, _ in houses), houses
    for path in ("copy", "building"):
        status, shown, _ = call("GET", "/admin/audit?kind=" + path, boss["cookie"])
        assert status == 200 and ("게임에 내보내기" if path == "copy" else "지도에 올리기") in shown, path
    assert audit(f"?kind=access&target={quote('old-page-' + suffix)}")[1]["rows"] == []  # Older than a year
    roles_listed = audit("?kind=role&who=" + quote(people[EDIT]["nickname"]))[1]["rows"]
    assert any(row["subject"] == people[EDIT]["nickname"] and row["detail"] == EDIT and row["flag"] is True and
               row["reason"] == "quest_editor 부여" and row["actorName"] == boss["nickname"] for row in roles_listed), roles_listed
    assert any(row["actorId"] is None and row["detail"] == SUPER for row in audit("?kind=role&who=" + quote(boss["nickname"]))[1]["rows"])
    removed = audit("?kind=enrollment&who=admin")[1]["rows"]
    assert (removed[0]["flag"], removed[0]["reason"], removed[0]["actorId"]) == (True, "DB 소유자의 인증 앱 해제 명령", None), removed
    paused = audit("?kind=place&who=" + quote(place["nickname"]))[1]["rows"]
    assert [(row["flag"], row["reason"]) for row in paused[:2]] == [(False, "기록 시험 재개"), (True, "기록 시험 일시 중지")], paused
    named = query(f"SELECT name FROM place_versions WHERE place_version_id = (SELECT current_public_version_id FROM places WHERE place_id = '{found['place']}')")
    assert audit(f"?kind=place&target={quote(named)}")[1]["rows"][:2] == paused[:2]
    failed = {row["detail"] for row in audit("?kind=failure&who=" + quote(place["nickname"]))[1]["rows"]}
    assert {"password"} <= failed, failed
    made = audit("?kind=account&who=" + quote(people[EDIT]["nickname"]))[1]["rows"]
    assert [(row["detail"], row["actorName"], row["reason"]) for row in made] == [("created", "admin", "quest_editor 부여")], made
    theirs = audit("?who=" + quote(people[EDIT]["nickname"]))[1]["rows"]
    assert theirs and all(row["actorId"] == editor or row["subject"] == people[EDIT]["nickname"] for row in theirs)
    seoul = time.time() + 9 * 3600
    today, tomorrow = time.strftime("%Y-%m-%d", time.gmtime(seoul)), time.strftime("%Y-%m-%d", time.gmtime(seoul + 86400))
    assert audit(f"?kind=place&who={quote(place['nickname'])}&from={today}&until={today}")[1]["rows"][:2] == paused[:2]
    assert audit(f"?from={tomorrow}")[1]["rows"] == []
    assert audit("?who=" + quote("없는계정" + suffix))[1] == {"rows": [], "next": None, "unknownWho": True}
    for wrong in ("?kind=everything", "?from=2026-13-40", "?until=yesterday", "?before=garbage"):
        assert audit(wrong)[0] == 400, wrong
    assert query(f"SELECT count(*) FROM list_operator_audit('{editor}', 'all', NULL, NULL, NULL, NULL, NULL, NULL, 50)") == "0"
    assert web_may("has_function_privilege('{role}', 'list_operator_audit(uuid,text,uuid,text,timestamptz,timestamptz,timestamptz,text,integer)', 'EXECUTE')")
    for table in ("operator_auth_failures", "operator_access"):
        assert not web_may(f"has_table_privilege('{{role}}', '{table}', 'SELECT')")
        assert not web_may(f"has_table_privilege('{{role}}', '{table}', 'UPDATE')")
    assert not web_may("has_table_privilege('{role}', 'operator_auth_failures', 'INSERT')")
    shown = call("GET", "/admin/audit?kind=place&who=" + quote(place["nickname"]), boss["cookie"])[1]
    assert "새 발급 재개" in shown and "기록 시험 재개" in shown and f"담당 {place['nickname']}" in shown
    query(f"DELETE FROM operator_access WHERE page = '/admin/old-page-{suffix}'")

    # Members (participant accounts, never operator accounts): found by the account ID's start, suspended by a super administrator only,
    # with a reason; the suspension ends the member's sessions, shows in the records and lifts again. No password hash on the screens.
    status, headers, _ = request("POST", f"/api/programs/{program}/join", header_pairs=True, Host=HOST, Origin=ORIGIN)
    member_cookie = next(v.split(";", 1)[0] for k, v in headers if k.lower() == "set-cookie" and v.startswith("__Host-lq-session="))
    member = query(f"SELECT account_id FROM participant_web_sessions WHERE token_digest = sha256(convert_to('{member_cookie.split('=', 1)[1]}', 'UTF8'))")
    assert member, "the join made no member session"
    listed = call("GET", "/admin/members?q=" + member[:8], boss["cookie"])[1]
    assert f'href="/admin/members/{member}"' in listed and "익명" in listed and "role-quest-editor" not in listed, listed[-1500:]
    # The operator account `admin` is not a member. Its name stays in the page's own header (the signed-in operator), so the list is
    # judged by its member links.
    assert f'href="/admin/members/{boss["account"]}"' not in call("GET", "/admin/members?q=admin", boss["cookie"])[1]
    assert f'href="/admin/members/{boss["account"]}"' not in call("GET", "/admin/members?q=" + boss["account"][:8], boss["cookie"])[1]
    suspend = lambda who, value, reason="안내를 따르지 않고 다른 사람의 사진을 냄": call(
        "POST", f"/api/admin/members/{member}/suspension", who["cookie"], {"suspended": value, "reason": reason})
    assert suspend(people[REVIEW], True)[0] == 403 and suspend(people[PUBLISH], True)[0] == 403
    assert code(suspend(boss, True, reason=" ")) == "INVALID_SUSPENSION"
    assert code(call("POST", f"/api/admin/members/{editor}/suspension", boss["cookie"], {"suspended": True, "reason": "운영자 계정"})) == "OPERATOR_ACCOUNT"
    assert call("GET", "/api/me/record", member_cookie)[0] == 200
    status, text, _ = suspend(boss, True)
    assert status == 200 and json.loads(text) == {"outcome": "changed"}, text
    assert query(f"SELECT suspended_at IS NOT NULL, (SELECT count(*) FROM participant_web_sessions WHERE account_id = '{member}') FROM accounts WHERE account_id = '{member}'") == "t|0"
    assert call("GET", "/api/me/record", member_cookie)[0] == 401
    assert json.loads(suspend(boss, True)[1]) == {"outcome": "unchanged"}
    detail = call("GET", f"/admin/members/{member}", boss["cookie"])[1]
    assert "이용 정지" in detail and "안내를 따르지 않고" in detail and "정지 해제</button>" in detail
    assert "정지 해제</button>" not in call("GET", f"/admin/members/{member}", people[REVIEW]["cookie"])[1]
    recorded = audit("?kind=member")[1]["rows"]
    assert (recorded[0]["targetId"], recorded[0]["flag"], recorded[0]["actorName"]) == (member, True, boss["nickname"]), recorded
    assert json.loads(suspend(boss, False, reason="소명을 받고 풂")[1]) == {"outcome": "changed"}
    assert query(f"SELECT suspended_at IS NULL, (SELECT count(*) FROM account_suspension_audit WHERE account_id = '{member}') FROM accounts WHERE account_id = '{member}'") == "t|2"
    assert not web_may("has_table_privilege('{role}', 'account_suspension_audit', 'INSERT')")
    assert not web_may("has_column_privilege('{role}', 'accounts', 'suspended_at', 'UPDATE')")

    # Pre-publish checklist, course draft revisions and place versions, with the editor's role given back.
    assert change(editor, EDIT, True, reason="편집 시험")[0] == 200
    edited = check_cms_editing(call, query, fixture_id, people, (EDIT, PUBLISH, PLACE), web_may, suffix)

    # Each operator page opened is recorded for a year; the web login can only add rows.
    assert int(query(f"SELECT count(*) FROM operator_access WHERE account_id = '{boss['account']}' AND page = '/admin/accounts'")) >= 1
    # A page name brought by the request is not recorded, on the operator API either.
    assert call("GET", "/api/admin/audit", boss["cookie"], **{"x-operator-page": "/admin/made-up"})[0] == 200
    assert query("SELECT count(*) FROM operator_access WHERE page = '/admin/made-up'") == "0"
    assert web_may("has_any_column_privilege('{role}', 'operator_access', 'INSERT')")
    assert not web_may("has_any_column_privilege('{role}', 'operator_access', 'SELECT')")
    assert not web_may("has_table_privilege('{role}', 'operator_access', 'DELETE')")
    # An operator account is not a participant: it has no participant account to close.
    assert call("DELETE", "/api/me", people[REVIEW]["cookie"])[0] == 401

    accounts = "', '".join(person["account"] for name, person in people.items() if name != SUPER)
    query(f"""DELETE FROM account_roles WHERE account_id IN ('{accounts}');
              DELETE FROM operator_sessions WHERE account_id IN ('{accounts}')""")
    print(f"운영 역할 6종(역할 없음 포함)으로 운영 화면 {len(PAGES)}개와 운영 API {len(APIS)}개를 {checked}번 호출해 허용·거절을 확인했습니다. "
          "웹 실행 역할의 비밀번호·인증 앱·세션 열 거절, CMS에서 만든 역할별 운영자 계정의 첫 로그인 등록, 참가자 계정에 역할 거절, 인증 앱 해제의 판본·본인·기록 실패 거절과 "
          "인증 앱 해제 명령과 그 기록, 예전 역할 reward_admin의 철회와 부여 거절, 역할별 오늘 할 일의 건수·순서·화면 연결과 한국 자정 기준 운영 현황, "
          "변경·접속 기록의 종류별 건수·50건 이어 읽기·계정·대상·기간 필터·1년 지난 접속 숨김·로그인 실패 기록과 잘못된 조건 거절, "
          "비밀번호만의 로그인(인증 앱 등록 없음), 인증 시각과 관계없는 요청과 12시간 뒤 세션 종료, 권한 판본 충돌, 감사 실패 시 권한 미변경, "
          "마지막 최고관리자 보호, 철회 직후 거절, 회원 목록·상세와 최고관리자만의 이용 정지(사유, 로그인 종료, 기록, 해제)를 확인했습니다. "
          f"게시 전 확인 목록의 차단 조건 {edited}가지와 게시 거절, 초안 출처, 초안 저장 이력, 장소 판본 이력·이전 판본 채우기·새 판본 공개·판본 충돌을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server, the database and the photos and reports it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
