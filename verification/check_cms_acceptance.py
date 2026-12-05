"""CMS acceptance: one pass through the operator work in the order a new team does it, each step through the web with nickname
sign-in and the authenticator code, each step refused for the roles that do not do it. DELIVERY-CHECKLIST-CMS.md"""
import base64
import hashlib
import hmac
import json
import re
import struct
import time
import uuid
from urllib.parse import quote

from check_operator_lists import check_operator_lists
from check_web_oidc import HOST, ORIGIN

PASSWORD = "acceptance-check-12"


def totp(secret, step):
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[19] & 15
    return str((int.from_bytes(digest[offset:offset + 4], "big") & 0x7fffffff) % 1_000_000).zfill(6)


def check_cms_acceptance(request, query, fixture_id, web_role, inspect, photo, hidden=(), worker_role=None):
    steps = []

    def call(method, path, cookie="", value=None, origin=ORIGIN, raw=None, **headers):
        body = raw if raw is not None else (None if method == "GET" else json.dumps({} if value is None else value, ensure_ascii=False).encode())
        kind = "image/jpeg" if raw is not None else "application/json"
        status, answer, text = request(method, path, body=body, header_pairs=True, Host=HOST, Origin=origin, Cookie=cookie,
                                       **{"Content-Type": kind, **headers})
        fresh = next((v.split(";", 1)[0] for k, v in answer if k.lower() == "set-cookie" and v.startswith("__Host-lq-session=")), "")
        return status, text, fresh

    def answer(response, expected):
        status, text, _ = response
        assert status == expected, (status, expected, text[:300])
        return json.loads(text) if text.startswith("{") else text

    def refused(response, expected=403):
        assert response[0] == expected, (response[0], expected, response[1][:200])

    def step():
        return int(time.time()) // 30

    # 0. Accounts. A new participant starts anonymously by joining an open program and registers a nickname.
    entry = fixture_id("acceptance entry program")
    query(f"INSERT INTO programs (program_id, open_join) VALUES ('{entry}', true)")
    people = {}
    for name in ("boss", "place", "editor", "publisher", "reviewer", "player"):
        cookie = call("POST", f"/api/programs/{entry}/join")[2]
        assert cookie, name
        nickname = "인수" + name
        answer(call("POST", "/api/session/nickname", cookie, {"nickname": nickname, "password": PASSWORD}), 201)
        people[name] = {"cookie": cookie, "nickname": nickname,
                        "account": query(f"SELECT account_id FROM account_credentials WHERE nickname = '{nickname}'"),
                        "secret": base64.b32encode(hashlib.sha256(("acceptance " + name).encode()).digest()[:20]).decode()}
    boss, place, editor, publisher, reviewer, player = (people[name] for name in ("boss", "place", "editor", "publisher", "reviewer", "player"))
    operators = [boss, place, editor, publisher, reviewer]

    # 1. First super administrator: the database owner, once, with the person's enrollment code. The web login cannot.
    assert query("SELECT count(*) FROM account_roles WHERE role = 'super_admin'") == "0", "Another check left a super administrator"
    for function in ("grant_first_super_admin(text,text)", "issue_operator_enrollment_by_owner(text,text)"):
        assert query(f"SELECT has_function_privilege('{web_role}', '{function}', 'EXECUTE')") == "f", function
    assert query(f"SELECT grant_first_super_admin('{boss['nickname']}', '인수 시험 첫 최고관리자')") == boss["account"]
    first = query(f"SELECT issue_operator_enrollment_by_owner('{boss['nickname']}', '인수 시험 첫 등록 코드')")
    refused(call("GET", "/admin/accounts", boss["cookie"]), 404)  # The role alone opens nothing before the authenticator

    def enroll(person, code):
        answer(call("POST", "/api/session/operator", person["cookie"],
                    {"code": totp(person["secret"], step()), "secret": person["secret"], "enrollmentCode": code}), 200)

    enroll(boss, first)
    assert call("GET", "/admin/accounts", boss["cookie"])[0] == 200
    steps.append("최초 최고관리자 등록·등록 코드·인증 앱")

    # 2. Roles, each with a reason and the version read on screen. A role given to a new operator answers with their one code.
    def grant(person, role, reason):
        version = answer(call("GET", f"/api/admin/accounts/{person['account']}/roles", boss["cookie"]), 200)["version"]
        return answer(call("PATCH", f"/api/admin/accounts/{person['account']}/roles", boss["cookie"],
                           {"role": role, "granted": True, "version": version, "reason": reason}), 200)

    for person, role in ((place, "place_admin"), (editor, "quest_editor"), (publisher, "quest_publisher"), (reviewer, "quest_reviewer")):
        enroll(person, grant(person, role, f"인수 시험 {role}")["enrollmentCode"])
    for person in (place, editor, publisher, reviewer, player):
        refused(call("PATCH", f"/api/admin/accounts/{player['account']}/roles", person["cookie"],
                     {"role": "quest_editor", "granted": True, "version": 1, "reason": "역할 없는 부여"}))
        refused(call("GET", "/admin/accounts", person["cookie"]), 404)
    # The next day's sign-in: a wrong password is refused and recorded, the right one needs a new authenticator code.
    refused(call("POST", "/api/session/login", "", {"nickname": place["nickname"], "password": "wrong-password-9"}), 401)
    status, _, signed_in = call("POST", "/api/session/login", "", {"nickname": place["nickname"], "password": PASSWORD})
    assert status == 200 and signed_in
    refused(call("GET", "/admin/sources", signed_in), 404)
    answer(call("POST", "/api/session/operator", signed_in, {"code": totp(place["secret"], step() + 1)}), 200)
    place["cookie"] = signed_in
    steps.append("역할 부여와 새 운영자의 등록 코드, 다시 로그인과 추가 인증")

    # 3. Source files and candidates: the place administrator uploads, reads the original row and approves after a field check.
    area = "acceptance"
    parks = json.dumps([{"관리번호": "41610-97001", "공원명": "인수 시험 소공원", "공원구분": "소공원", "위도": "37.4521", "경도": "127.3011",
                         "소재지도로명주소": "경기도 광주시 인수로 1", "공원보유시설(편익시설)": "정자+벤치", "데이터기준일자": "2026-11-30"}],
                       ensure_ascii=False).encode()
    library = json.dumps([{"도서관명": "인수 시험 작은도서관", "도서관유형": "작은도서관", "시군구명": "광주시", "시도명": "경기도",
                           "위도": "37.4540", "경도": "127.3030", "소재지도로명주소": "경기도 광주시 인수로 9"}], ensure_ascii=False).encode()

    def upload(person, data, dataset, key):
        return call("POST", f"/api/admin/sources?id={fixture_id('acceptance source ' + key)}&dataset={dataset}&area={area}"
                    f"&name={quote('std-acceptance-' + key + '.json')}", person["cookie"], raw=data, **{"Content-Type": "application/json"})

    for person in (boss, editor, publisher, reviewer, player):
        refused(upload(person, parks, "15012890", "parks"))
    park_snapshot = answer(upload(place, parks, "15012890", "parks"), 201)["snapshotId"]
    library_snapshot = answer(upload(place, library, "15013109", "library"), 201)["snapshotId"]
    assert query(f"SELECT content_sha256 FROM source_snapshots WHERE snapshot_id = '{park_snapshot}'") == hashlib.sha256(parks).hexdigest()
    candidates = {}
    for snapshot, record in ((park_snapshot, "std-park/41610-97001"), (library_snapshot, "std-library/인수 시험 작은도서관")):
        identifier, version, label = query(f"""SELECT candidate_id, state_version, labels[1] FROM place_candidates
                                                WHERE snapshot_id = '{snapshot}' AND record = '{record}'""").split("|")
        candidates[record] = identifier
        page = call("GET", f"/admin/sources/candidates/{identifier}", place["cookie"])[1]
        assert "승인하고 공개" in page and "인수로" in page, record
        decision = {"version": int(version), "decision": "published", "basis": "field_check", "label": label, "reason": "12월 6일 현장 확인"}
        for person in (boss, editor, publisher, reviewer):
            refused(call("POST", f"/api/admin/source-candidates/{identifier}", person["cookie"], decision))
        assert answer(call("POST", f"/api/admin/source-candidates/{identifier}", place["cookie"], decision), 200)["outcome"] == "published"
    steps.append("원천 파일 2개 올리기·해시·원래 행 보기·현장 확인 승인")
    assert "인수 시험 소공원" in call("GET", "/admin/places?q=" + quote("인수 시험"), place["cookie"])[1]
    steps.append(check_operator_lists(call, query, place, publisher, player["account"]))

    # 4. The program, by its name, before the course that runs in it.
    program = fixture_id("acceptance program")
    for person in (boss, place, editor, reviewer):
        refused(call("POST", "/api/admin/programs", person["cookie"], {"id": program, "name": "인수 시험 프로그램"}))
    answer(call("POST", "/api/admin/programs", publisher["cookie"], {"id": program, "name": "인수 시험 프로그램"}), 201)

    # 5. The editor's draft from the two approved candidates; the checklist names what blocks the publish, and clears.
    draft = fixture_id("acceptance draft")
    plan = {"id": draft, "programId": program, "title": "인수 시험 코스", "candidates": list(candidates.values())}
    for person in (boss, place, publisher, reviewer):
        refused(call("POST", "/api/admin/source-candidates/draft", person["cookie"], plan))
    answer(call("POST", "/api/admin/source-candidates/draft", editor["cookie"], plan), 201)
    saved = answer(call("GET", f"/api/admin/quest-drafts/{draft}", editor["cookie"]), 200)
    assert saved["origin"] == "rule" and len(saved["missions"]) == 2, saved
    refused(call("PATCH", f"/api/admin/quest-drafts/{draft}", publisher["cookie"],
                 {"title": "게시자의 수정", "missions": saved["missions"], "revision": saved["revision"]}))
    library_place = saved["missions"][1]["placeId"]

    def pause_place(paused, reason):
        answer(call("PATCH", f"/api/admin/places/{library_place}/availability", place["cookie"], {"paused": paused, "reason": reason}), 200)

    pause_place(True, "인수 시험 입구 공사")
    screen = call("GET", f"/admin/quests/{draft}", publisher["cookie"])[1].replace("<!-- -->", "")
    assert "보완할 것 1개" in screen and "장소의 새 발급이 중지돼 있습니다." in screen and "원천 자료 규칙으로 만듦" in screen
    blocked = answer(call("GET", f"/api/admin/quest-drafts/{draft}/preview", publisher["cookie"]), 409)
    assert blocked["code"] == "COURSE_INPUT_REJECTED" and blocked["blockers"][0]["mission"] == 2, blocked
    pause_place(False, "인수 시험 공사 끝")
    assert "게시 준비 완료" in call("GET", f"/admin/quests/{draft}", editor["cookie"])[1]
    steps.append("프로그램 등록, 원천 후보로 코스 초안, 게시 전 확인 목록의 차단과 해제")

    # 6. Publish the reviewed preview, then stop and reopen new missions of that course.
    preview = answer(call("GET", f"/api/admin/quest-drafts/{draft}/preview", publisher["cookie"]), 200)
    assert preview["blockers"] == [] and len(preview["missions"]) == 2
    approval = {"revision": preview["revision"], "digest": preview["digest"]}
    for person in (boss, place, editor, reviewer):
        refused(call("POST", f"/api/admin/quest-drafts/{draft}/publish", person["cookie"], approval))
    assert answer(call("POST", f"/api/admin/quest-drafts/{draft}/publish", publisher["cookie"], approval), 201)["outcome"] == "published"
    run = draft
    gameplay = f"/api/runs/{run}/quests"
    refused(call("GET", gameplay, player["cookie"]), 404)  # Not a participant of this program yet

    for person in (place, editor, publisher, reviewer):
        refused(call("POST", f"/api/admin/programs/{program}/participants", person["cookie"], {"accountId": player["account"]}))
    answer(call("POST", f"/api/admin/programs/{program}/participants", boss["cookie"], {"accountId": player["account"]}), 201)
    offered = answer(call("GET", gameplay, player["cookie"]), 200)
    assert offered["outcome"] == "offer" and offered["offer"]["action"] == preview["missions"][0]["action"], offered

    def course_pause(paused, reason):
        version = int(query(f"SELECT distribution_version FROM course_runs WHERE run_id = '{run}'"))
        body = {"version": version, "paused": paused, "reason": reason}
        for person in (boss, place, editor, reviewer):
            refused(call("PATCH", f"/api/admin/quest-courses/{run}/availability", person["cookie"], body))
        answer(call("PATCH", f"/api/admin/quest-courses/{run}/availability", publisher["cookie"], body), 200)

    course_pause(True, "인수 시험 코스 점검")
    stopped = call("POST", gameplay, player["cookie"], {"offerToken": offered["offer"]["offerToken"]}, **{"Idempotency-Key": "acceptance-stopped"})
    assert stopped[0] == 409 and json.loads(stopped[1])["code"] == "OFFER_CHANGED", stopped[:2]  # The offer shown before the stop
    assert answer(call("GET", gameplay, player["cookie"]), 200)["outcome"] == "no_candidate"
    course_pause(False, "인수 시험 점검 끝")
    steps.append("미리보기 해시로 게시, 참가자 등록 전 거절과 등록, 코스 새 발급 중지·재개")

    # 7. The participant takes the mission and sends a photo without a location; the reviewer approves it.
    offered = answer(call("GET", gameplay, player["cookie"]), 200)
    quest = answer(call("POST", gameplay, player["cookie"], {"offerToken": offered["offer"]["offerToken"]},
                        **{"Idempotency-Key": "acceptance-accept"}), 201)["quest"]
    path = "/api/quests/" + quest["issueId"]
    capture = answer(call("POST", path + "/capture-sessions", player["cookie"], **{"Idempotency-Key": "acceptance-capture"}), 201)
    assert call("PUT", capture["uploadPath"], player["cookie"], raw=photo)[0] == 204
    answer(call("POST", path + "/submissions", player["cookie"], {"sessionId": capture["sessionId"]}, **{"Idempotency-Key": "acceptance-photo"}), 201)
    while inspect()["ready"]:
        pass
    assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{quest['issueId']}'") == "in_review"
    submission, version = query(f"""SELECT submission_id, state_version FROM quest_submissions JOIN quest_issues USING (issue_id)
                                     WHERE issue_id = '{quest['issueId']}'""").split("|")
    assert f"/admin/submissions/{submission}" in call("GET", "/admin/submissions", reviewer["cookie"])[1]
    review = {"stateVersion": int(version), "decision": "approved", "reason": "인수 시험 표지판 전체 확인"}
    for person in (boss, place, editor, publisher, player):
        refused(call("POST", f"/api/admin/submissions/{submission}/review", person["cookie"], review, **{"Idempotency-Key": "acceptance-review"}))
        refused(call("GET", f"/admin/submissions/{submission}", person["cookie"]), 404)
    answer(call("POST", f"/api/admin/submissions/{submission}/review", reviewer["cookie"], review, **{"Idempotency-Key": "acceptance-review"}), 201)
    seen = answer(call("GET", path, player["cookie"]), 200)
    assert seen["state"] == "approved" and seen["reviewReason"] == review["reason"], seen
    steps.append("참가자 수락·사진 접수·파일 검사, 사진 심사 승인과 참가자 화면 반영")

    # 8. The program report: the publisher's numbers for this program and day, with no account ID or nickname; a CSV to download.
    seoul = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 9 * 3600))
    report_path = f"/api/admin/reports/program?programId={program}&from={seoul}&to={seoul}"
    for person in (place, editor, reviewer, player):
        refused(call("GET", report_path, person["cookie"]))
    report = answer(call("GET", report_path, publisher["cookie"]), 200)
    assert report["registered"] == 1 and report["totals"]["issued"] == 1 and report["totals"]["approved"] == 1, report
    text = json.dumps(report, ensure_ascii=False)
    assert player["account"] not in text and player["nickname"] not in text
    status, sheet, _ = call("GET", report_path + "&format=csv", publisher["cookie"])
    assert status == 200 and "인수 시험 프로그램" in sheet and player["nickname"] not in sheet
    assert "CSV 내려받기" in call("GET", f"/admin/reports?program={program}&from={seoul}&to={seoul}", publisher["cookie"])[1]
    steps.append("프로그램 보고서와 CSV")

    # 9. Change and access records: every step above, for the super administrator only, read only.
    def audit(arguments):
        return answer(call("GET", "/api/admin/audit" + arguments, boss["cookie"]), 200)["rows"]

    for person in (place, editor, publisher, reviewer, player):
        refused(call("GET", "/api/admin/audit", person["cookie"]))
        refused(call("GET", "/admin/audit", person["cookie"]), 404)
    expected = {
        "role": (editor["nickname"], lambda row: row["detail"] == "quest_editor" and row["actorName"] == boss["nickname"]),
        "enrollment": (reviewer["nickname"], lambda row: row["actorName"] == boss["nickname"]),
        "candidate": (place["nickname"], lambda row: row["subject"] == "인수 시험 소공원" and row["reason"] == "12월 6일 현장 확인"),
        "place": (place["nickname"], lambda row: row["reason"] == "인수 시험 공사 끝"),
        "publish": (publisher["nickname"], lambda row: row["subject"] == "인수 시험 코스"),
        "course": (publisher["nickname"], lambda row: row["reason"] == "인수 시험 점검 끝"),
        "photo": (reviewer["nickname"], lambda row: row["reason"] == review["reason"]),
        "access": (editor["nickname"], lambda row: row["subject"].startswith("/admin/quests")),
        "failure": (place["nickname"], lambda row: row["detail"] == "password"),
    }
    for kind, (who, matches) in expected.items():
        rows = audit(f"?kind={kind}&who={quote(who)}")
        assert any(matches(row) for row in rows), (kind, rows[:3])
    assert "인수 시험 점검 끝" in call("GET", "/admin/audit?kind=course", boss["cookie"])[1]
    steps.append("변경·접속 기록 9종에서 위 단계 확인")

    # 10. The operations switch: a super administrator stops every new mission with a reason; received missions continue.
    def switch(person, revision, reason, **values):
        current = {"issuancePaused": False, "reportsPaused": False, "autoApprove": True, **values}
        return call("PATCH", "/api/admin/settings", person["cookie"], {"revision": revision, "reason": reason, **current})

    revision = int(query("SELECT revision FROM operations_settings"))
    for person in (place, editor, publisher, reviewer, player):
        refused(switch(person, revision, "권한 없는 정지", issuancePaused=True))
    assert answer(switch(boss, revision, "인수 시험 전체 정지", issuancePaused=True), 200)["outcome"] == "changed"
    next_offer = answer(call("GET", gameplay, player["cookie"]), 200)
    assert next_offer["outcome"] == "offer", next_offer
    paused = call("POST", gameplay, player["cookie"], {"offerToken": next_offer["offer"]["offerToken"]}, **{"Idempotency-Key": "acceptance-next"})
    assert paused[0] == 409 and json.loads(paused[1])["code"] == "ISSUANCE_PAUSED", paused[:2]
    assert answer(call("GET", path, player["cookie"]), 200)["state"] == "approved"
    assert "인수 시험 전체 정지" in call("GET", "/admin/settings", boss["cookie"])[1]
    answer(switch(boss, revision + 1, "인수 시험 정지 끝"), 200)
    answer(call("POST", gameplay, player["cookie"], {"offerToken": next_offer["offer"]["offerToken"]}, **{"Idempotency-Key": "acceptance-next"}), 201)
    steps.append("운영 스위치로 새 발급 중지와 다시 받기")

    # 11. The system check: names and formats of the server settings, never their values; the web login's database powers.
    for person in (place, editor, publisher, reviewer, player):
        refused(call("GET", "/admin/system", person["cookie"]), 404)

    def system():
        status, text, _ = call("GET", "/admin/system", boss["cookie"])
        assert status == 200, status
        return {label: (state, rest) for state, label, rest in
                re.findall(r'<span class="state[^"]*">([^<]+)</span><h2>([^<]+)</h2>(.*?)</li>', text.replace("<!-- -->", ""))}, text

    checks, text = system()
    assert len(checks) == 12, list(checks)
    for label in ("웹 DB 연결 DATABASE_URL", "DB 판본", "사진 저장소", "게임 주소 LOCATIONQUEST_WEB_ORIGIN",
                  "인증 앱 봉인 키 LOCATIONQUEST_OPERATOR_KEY", "미션 제안 서명 키 LOCATIONQUEST_OFFER_KEY", "SNS 로그인"):
        assert checks[label][0] == "정상", (label, checks[label])
    assert ORIGIN in checks["게임 주소 LOCATIONQUEST_WEB_ORIGIN"][1]
    for label, words in (("사진 검사 DB 연결 LOCATIONQUEST_EVIDENCE_DATABASE_URL", "없습니다"), ("매시 사진 재검사 CRON_SECRET", "없습니다"),
                         ("로컬 시험 전용 설정", "LOCATIONQUEST_LOCAL_SECRET")):
        assert checks[label][0] == "확인 필요" and words in checks[label][1], (label, checks[label])
    assert all(value and value not in text for value in hidden), "A setting's value is on the page"
    if worker_role:  # A web login that is a member of another role is reported, then the membership goes away again.
        query(f'GRANT "{worker_role}" TO "{web_role}"')
        try:
            state, rest = system()[0]["웹 DB 연결 DATABASE_URL"]
            assert state == "확인 필요" and "다른 역할의 멤버입니다" in rest, (state, rest)
        finally:
            query(f'REVOKE "{worker_role}" FROM "{web_role}"')
        assert system()[0]["웹 DB 연결 DATABASE_URL"][0] == "정상"
    steps.append("운영 점검의 설정 이름·형식과 웹 DB 연결 권한")

    accounts = "', '".join(person["account"] for person in operators)
    query(f"DELETE FROM account_roles WHERE account_id IN ('{accounts}')")
    print(f"CMS 인수 시험 {len(steps)}단계 통과: " + " → ".join(steps) + ".")
    return steps
