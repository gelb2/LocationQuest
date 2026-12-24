"""Operations switches as OPERATOR-SECURITY-CANON.md#운영-스위치 describes them: a super administrator saves them with a reason and
the revision; new missions, place reports and automatic approval follow them; missions already received keep going."""
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess
import time


def check_operations_settings(request, query, origin, cookie, fixture_id, create_inspection_fixture, psql, env, web_role):
    player = fixture_id("player")
    # Roles left by earlier checks are set aside and given back at the end.
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()
    program, run = fixture_id("switch program"), fixture_id("switch run")
    settings, gameplay = "/api/admin/settings", f"/api/runs/{run}/quests"

    def call(method, path, data=None, key=None, site=origin):
        headers = {"Content-Type": "application/json", "Origin": site, "Cookie": cookie, **({"Idempotency-Key": key} if key else {})}
        status, _, body = request(method, path, body=None if data is None else json.dumps(data), **headers)
        return status, json.loads(body) if body.startswith("{") else body

    def save(revision, reason="현장 사고 대응", site=origin, **values):
        current = {"issuancePaused": False, "reportsPaused": False, "autoApprove": True, **values}
        return call("PATCH", settings, {"revision": revision, "reason": reason, **current}, site=site)

    assert save(1)[0] == 403
    assert request("GET", "/admin/settings", Cookie=cookie)[0] == 404
    query(f"INSERT INTO account_roles VALUES ('{player}', 'super_admin')")
    try:
        assert save(1, site="http://outside.invalid")[0] == 403
        assert save(1, reason=" ")[1]["code"] == "INVALID_SETTINGS"
        assert save(1) == (200, {"outcome": "unchanged", "revision": 1})
        html = request("GET", "/admin/settings", Cookie=cookie)[2]
        assert "모든 기능이 평소대로 동작합니다." in html and "운영 스위치 · 판본 1" in html and 'href="/admin/settings"' in html

        # The participant has a mission offered in a fresh program.
        query(f"""INSERT INTO programs VALUES ('{program}');
                  INSERT INTO program_participations (program_id, account_id) VALUES ('{program}', '{player}');
                  INSERT INTO course_runs (run_id, program_id, course_version) VALUES ('{run}', '{program}', 1);
                  INSERT INTO course_slots VALUES ('{run}', 1, md5('definition market')::uuid), ('{run}', 2, md5('definition park')::uuid);""")
        offer = call("GET", gameplay)[1]["offer"]["offerToken"]

        # Two super administrators with the same revision: one change is saved.
        with ThreadPoolExecutor(2) as pool:
            first, second = pool.map(lambda reason: save(1, reason=reason, issuancePaused=True), ["사고 대응 가", "사고 대응 나"])
        assert sorted([first[0], second[0]]) == [200, 409], (first, second)
        assert {first[1].get("code"), second[1].get("code")} == {None, "SETTINGS_CHANGED"}
        assert query("SELECT issuance_paused, revision, updated_by FROM operations_settings") == f"t|2|{player}"
        assert query("SELECT revision, issuance_paused, reports_paused, auto_approve, actor_id, reason FROM operations_settings_audit") in (
            f"2|t|f|t|{player}|사고 대응 가", f"2|t|f|t|{player}|사고 대응 나")
        html = request("GET", "/admin/settings", Cookie=cookie)[2]
        assert "지금 새 미션 발급 중지" in html and "판본 2" in html

        # Stopped: no new mission; the same key after the stop is still free to use.
        stopped = call("POST", gameplay, {"offerToken": offer}, "switch-accept")
        assert stopped == (409, {"code": "ISSUANCE_PAUSED"}), stopped
        assert query(f"SELECT count(*) FROM quest_issues WHERE run_id = '{run}'") == "0"
        assert save(2, reason="사고 처리 끝") == (200, {"outcome": "changed", "revision": 3})
        accepted = call("POST", gameplay, {"offerToken": offer}, "switch-accept")
        assert accepted[0] == 201, accepted
        issue = accepted[1]["quest"]["issueId"]
        # Stopped again: the mission received opens, the request sent again gets its receipt, a photo can still be taken.
        assert save(3, issuancePaused=True)[0] == 200
        assert call("POST", gameplay, {"offerToken": offer}, "switch-accept")[0] == 200
        assert call("GET", "/api/quests/" + issue)[1]["state"] == "issued"
        assert call("GET", gameplay)[1]["outcome"] == "open"
        assert call("POST", f"/api/quests/{issue}/capture-sessions", None, "switch-capture")[0] == 201

        # A stop waits for an acceptance already holding the issuance lock.
        holder = subprocess.Popen([*psql, "-c",
                                   "BEGIN; SELECT pg_advisory_xact_lock_shared(710113628); SELECT pg_sleep(2); COMMIT;"],
                                  env=env, stdout=subprocess.DEVNULL)
        try:
            time.sleep(0.7)
            waited = query(f"""SET lock_timeout = '300ms'; SET client_min_messages = warning; DO $$ BEGIN
                                 PERFORM change_operations_settings('{player}', 4, false, false, true, '잠금 시험');
                                 RAISE EXCEPTION 'not blocked';
                               EXCEPTION WHEN lock_not_available THEN RAISE NOTICE 'blocked'; END $$; SELECT revision FROM operations_settings""")
            assert waited == "4", waited
        finally:
            holder.wait(timeout=10)

        # Place reports stop; a place administrator still publishes.
        report = {"operation": "create", "details": {"name": "스위치 시험 상점", "kind": "shop", "areaCode": "test", "address": "시험 주소",
                  "source": {"provider": "합성 표본", "reuseScope": "로컬 시험"},
                  "entrances": [{"label": "정문", "latitude": 37.401, "longitude": 127.261}], "items": []}}
        assert call("POST", "/api/place-submissions", report, "switch-report-before")[0] == 201
        assert save(4, reportsPaused=True, issuancePaused=True)[0] == 200
        assert call("POST", "/api/place-submissions", report, "switch-report-before")[0] == 200
        assert call("POST", "/api/place-submissions", report, "switch-report") == (409, {"code": "REPORTS_PAUSED"})
        query(f"INSERT INTO account_roles VALUES ('{player}', 'place_admin')")
        published = call("POST", "/api/place-submissions", {**report, "publishReason": "현장 확인"}, "switch-publish")
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'place_admin'")
        assert published[0] == 201, published

        # Automatic approval off: a photo within 15 m waits for an operator; on again, the next run approves it.
        assert save(5, reason="제보와 발급 다시 받음")[0] == 200
        _, receipt, job = create_inspection_fixture(query, "switch photographer", photo="switch photo")
        query(f"""UPDATE evidence_jobs SET state = 'done' WHERE job_id = '{job}';
                  UPDATE evidence_files SET inspection_state = 'ready', preview_version = 'switch-preview' WHERE submission_id = '{receipt}';
                  UPDATE capture_sessions SET distance_m = 4, accuracy_m = 6 FROM quest_submissions photo
                  WHERE photo.submission_id = '{receipt}' AND capture_sessions.capture_session_id = photo.capture_session_id;""")
        assert save(6, autoApprove=False)[0] == 200
        assert query("SELECT approve_located_evidence(100)") == "0"
        assert query(f"SELECT status FROM quest_submissions WHERE submission_id = '{receipt}'") == "pending"
        assert save(7, reason="자동 승인 다시 켬")[0] == 200
        assert int(query("SELECT approve_located_evidence(100)")) >= 1
        assert query(f"SELECT status FROM quest_submissions WHERE submission_id = '{receipt}'") == "approved"

        # Only the function changes the switches and their record.
        for statement in ("UPDATE operations_settings SET issuance_paused = true", "INSERT INTO operations_settings_audit SELECT * FROM operations_settings_audit LIMIT 0",
                          "DELETE FROM operations_settings_audit"):
            denied = subprocess.run([*psql, "-U", web_role, "-c", statement], env=env, text=True, capture_output=True)
            assert denied.returncode != 0 and "permission denied" in denied.stderr, (statement, denied.stderr)
        assert query("SELECT count(*), max(revision) FROM operations_settings_audit") == "7|8"
        assert query("SELECT issuance_paused, reports_paused, auto_approve FROM operations_settings") == "f|f|t"
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('super_admin', 'place_admin')")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print("운영 스위치: 같은 판본 동시 저장 1건만 반영, 사유·출처 거절, 새 발급 중지 중 수락 거절과 받은 미션의 촬영·재전송 유지, "
          "진행 중 수락을 기다리는 잠금, 장소 제보 중지와 관리자 공개 유지, 자동 승인 끄기와 다시 켜기, 웹 역할의 직접 변경 거절을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
