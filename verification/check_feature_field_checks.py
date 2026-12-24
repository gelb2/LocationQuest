"""Field checks of place features as SOURCE-PIPELINE-CANON.md#현장-확인 describes them: the place administrator's list of features to
check, by course and place with what to look for; a photo within 15 m of the photo point with one of three outcomes; the check row with
who, when, the photo's SHA-256 and the distance but no coordinates; and rule mission candidates that follow at once: left out before the
check, offered after a confirmation, and left out for good after a mismatch or an absence, which stays as a source difference."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import subprocess
from pathlib import Path
import uuid

from field_check import check_feature, photo

ROOT = Path(__file__).resolve().parents[1]
WAITING = "('unverified', 'location_matched', 'second_source')"


def check_feature_field_checks(request, query, origin, cookie, fixture_id, storage, psql, pg_env, web_role):
    player = fixture_id("player")
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()
    stored = lambda: sum(1 for path in storage.rglob("*") if path.is_file())
    checks = lambda: int(query("SELECT count(*) FROM place_feature_checks"))

    def page(path):
        status, _, body = request("GET", path, Cookie=cookie)
        return status, body.replace("<!-- -->", "")

    def call(method, path, data=None):
        status, _, body = request(method, path, body=json.dumps(data, ensure_ascii=False).encode() if data is not None else None,
                                  Origin=origin, Cookie=cookie, **{"Content-Type": "application/json"})
        return status, body.replace("<!-- -->", "")

    def pick(kind, status, skip=()):
        """A waiting feature of an active place of the recorded area with a reviewed entrance."""
        left_out = ",".join(f"'{place}'" for place in [*skip, uuid.UUID(int=0)])
        return query(f"""SELECT f.place_id || '|' || f.feature_id || '|' || f.revision || '|' || f.value
          FROM place_features f JOIN places p USING (place_id) JOIN place_versions v ON v.place_version_id = p.current_public_version_id
          WHERE f.kind = '{kind}' AND f.status = '{status}' AND p.status = 'active' AND v.area_code = 'gyeongan'
            AND EXISTS (SELECT 1 FROM place_entrance_versions e WHERE e.place_version_id = v.place_version_id AND e.verified_at <= now())
            AND f.place_id NOT IN ({left_out}) ORDER BY v.name, f.feature_id LIMIT 1""").split("|")

    def candidates(draft, places):
        status, body = call("POST", f"/api/admin/quest-drafts/{draft}/candidates", {"placeIds": places, "seed": "2026-12-06"})
        assert status == 200, body
        return json.loads(body)["places"]

    try:
        stop, stop_feature, stop_revision, number = pick("stop_number", "location_matched")
        bridge, stream_feature, stream_revision, stream = pick("stream", "second_source")
        gone, gone_feature, gone_revision, gone_number = pick("stop_number", "location_matched", [stop])
        both, both_feature, both_revision, _ = pick("stop_number", "location_matched", [stop, gone])
        places = [stop, bridge, gone, both]

        # Without the place administrator role the list is not there and a check is refused before the body is read.
        assert page("/admin/places/checks")[0] == 404
        assert check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision)[0] == 403
        query(f"INSERT INTO account_roles SELECT '{player}', role FROM unnest(ARRAY['place_admin', 'quest_editor', 'quest_publisher']) role")

        # Before the checks the rule candidates of the four places are the entrance signs; the features are left out as not checked yet.
        # A course of those signs is published so the four places are in an open course.
        program, course, draft = fixture_id("field check program"), str(uuid.uuid4()), str(uuid.uuid4())
        query(f"INSERT INTO programs (program_id) VALUES ('{program}')")
        for made in (course, draft):
            assert call("POST", "/api/admin/quest-drafts", {"id": made, "title": "현장 확인 코스", "programId": program, "areaCode": "gyeongan"})[0] == 201
        first = candidates(course, places)
        for place in first:
            assert [row["templateId"] for row in place["candidates"]] == ["sign/whole"], place
            assert {row["reason"] for row in place["unchecked"]} == {"현장 확인 전"} and place["unchecked"], place
        assert call("PATCH", f"/api/admin/quest-drafts/{course}", {"title": "현장 확인 코스", "revision": 1,
                                                                    "missions": [place["candidates"][0]["mission"] for place in first]})[0] == 200
        status, body = call("GET", f"/api/admin/quest-drafts/{course}/preview")
        assert status == 200, body
        assert call("POST", f"/api/admin/quest-drafts/{course}/publish", {"revision": 2, "digest": json.loads(body)["digest"]})[0] == 201

        # The list: features waiting for a field check by course, and what to look for at each photo point.
        waiting = int(query(f"SELECT count(*) FROM place_features f JOIN places p USING (place_id) WHERE p.status IN ('active', 'paused') AND f.status IN {WAITING}"))
        status, html = page("/admin/places/checks")
        assert status == 200 and f"현장 확인을 기다리는 특징 {waiting}개" in html and "현장 확인 코스" in html and "현장과 다르거나 현장에 없는 특징이 없습니다." in html, html[-2000:]
        home = page("/admin")[1]
        assert "현장 확인을 기다리는 장소 특징" in home and f"{waiting}개" in home and 'href="/admin/places/checks"' in home, home[-2000:]
        board = page("/admin/places/checks/" + course)[1]
        assert f"정류장 표지판의 번호가 {number}인가?" in board and f"다리 아래 하천 이름이 {stream}인가?" in board and "사진 찍고 확인하기" in board, board[-2000:]
        assert "정류장 표지 번호 · 위치 일치(값은 한 자료)" in board and "옆을 흐르는 하천 · 두 자료 일치" in board and "1. " in board and "4. " in board
        # On the field screen the question and its button come first; the status and the files fold under 근거 자료.
        asked = board.index(f"정류장 표지판의 번호가 {number}인가?")
        assert asked < board.index("사진 찍고 확인하기", asked) < board.index("<summary>근거 자료</summary>", asked) < board.index("SHA-256", asked), board[asked:asked + 2000]
        # A place with no recorded feature has nothing to check: it comes after every feature, on one line with its course number.
        course_run, bare = query("""SELECT s.run_id || '|' || v.name FROM course_slots s JOIN course_runs r USING (run_id) JOIN quest_definitions d USING (definition_id)
          JOIN places p ON p.place_id = d.place_id JOIN place_versions v ON v.place_version_id = p.current_public_version_id
          WHERE r.paused_at IS NULL AND p.status IN ('active', 'paused') AND NOT EXISTS (SELECT 1 FROM place_features f WHERE f.place_id = p.place_id)
            AND EXISTS (SELECT 1 FROM course_slots o JOIN quest_definitions od USING (definition_id) JOIN place_features f ON f.place_id = od.place_id WHERE o.run_id = s.run_id)
          ORDER BY s.run_id, s.position LIMIT 1""").split("|")
        mixed = page("/admin/places/checks/" + course_run)[1]
        tail = mixed.index("특징을 기록하지 않은 장소")
        assert mixed.rindex("<summary>근거 자료</summary>") < tail < mixed.index(bare, tail) and "기록한 특징이 없습니다." not in mixed, mixed[-2000:]
        assert page("/admin/places/checks/" + str(uuid.uuid4()))[0] == 404

        # Refused checks keep no photo and no row.
        files, rows = stored(), checks()
        refused = {
            "LOCATION_REQUIRED": check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, location=False),
            "TOO_FAR": check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, north_m=40),
            "LOCATION_INACCURATE": check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, accuracy=45),
            "BLANK_PHOTO": check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, image=photo(3, blank=True)),
            "UNSUPPORTED_MEDIA": check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, image=b"not a photo"),
            "PHOTO_REQUIRED": check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, image=None),
            "INVALID_FEATURE_CHECK": check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, outcome="mismatch", note="번호가 다름"),
            "FEATURE_CHANGED": check_feature(request, query, origin, cookie, stop, stop_feature, int(stop_revision) + 5),
        }
        for code, (status, body) in refused.items():
            assert body.get("code") == code, (code, status, body)
        assert refused["TOO_FAR"][0] == 409 and 39 <= refused["TOO_FAR"][1]["distanceM"] <= 41, refused["TOO_FAR"]
        assert check_feature(request, query, origin, cookie, gone, gone_feature, gone_revision, outcome="absent")[1]["code"] == "INVALID_FEATURE_CHECK"
        assert check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, site="http://outside.invalid")[0] == 403
        assert (stored(), checks()) == (files, rows)

        # Confirmed: the check row keeps who, when, the photo's SHA-256 and the distance, never the coordinates.
        image = photo(11)
        status, confirmed = check_feature(request, query, origin, cookie, stop, stop_feature, stop_revision, note="표지판 번호를 봄", image=image)
        assert status == 200 and confirmed["outcome"] == "confirmed" and confirmed["distanceM"] <= 4, confirmed
        assert query(f"""SELECT checked_by || ' ' || encode(photo_sha256, 'hex') || ' ' || photo_bytes || ' ' || accuracy_m || ' ' || (checked_at <= now())
                         FROM place_feature_checks WHERE check_id = '{confirmed['id']}'""") == f"{player} {hashlib.sha256(image).hexdigest()} {len(image)} 8 true"
        assert query(f"SELECT status || ' ' || checked_by || ' ' || check_note FROM place_features WHERE feature_id = '{stop_feature}'") == f"field_check {player} 표지판 번호를 봄"
        columns = query("SELECT string_agg(column_name, ',') FROM information_schema.columns WHERE table_name = 'place_feature_checks'")
        assert "latitude" not in columns and "longitude" not in columns, columns
        assert stored() == files + 2  # the photo and its preview
        status, headers, body = request("GET", f"/api/admin/feature-checks/{confirmed['id']}/photo", raw=True, Cookie=cookie)
        headers = {name.lower(): value for name, value in headers.items()}
        assert status == 200 and headers["content-type"] == "image/jpeg" and body[:3] == b"\xff\xd8\xff" and headers["cache-control"] == "private, no-store", headers
        status, headers, body = request("GET", f"/api/admin/feature-checks/{confirmed['id']}/photo?size=small", raw=True, Cookie=cookie)
        assert status == 200 and body[8:12] == b"WEBP"

        # Mismatch with the value seen, and absent: both are decided for good, even through the note-only check of earlier code.
        status, mismatch = check_feature(request, query, origin, cookie, bridge, stream_feature, stream_revision, outcome="mismatch", seen="다른천",
                                         note="다리 이름판에 다른천")
        assert status == 200 and mismatch["outcome"] == "mismatch", mismatch
        status, absent = check_feature(request, query, origin, cookie, gone, gone_feature, gone_revision, outcome="absent", note="정류장 표지판이 없음")
        assert status == 200 and absent["outcome"] == "absent", absent
        assert check_feature(request, query, origin, cookie, bridge, stream_feature, int(stream_revision) + 1, outcome="confirmed") == (409, {"code": "FEATURE_DECIDED"})
        assert query(f"SELECT check_place_feature('{player}', '{stream_feature}', {int(stream_revision) + 1}, '이전 화면')") == "unchanged"
        assert query(f"SELECT string_agg(status, ',' ORDER BY status) FROM place_features WHERE feature_id IN ('{stream_feature}', '{gone_feature}')") == "absent,mismatch"

        # The candidates follow at once: the confirmed number is offered, the mismatch and the absence are left out with their reason.
        after = candidates(draft, [stop, bridge, gone])
        assert "sign/number" in [row["templateId"] for row in after[0]["candidates"]] and after[0]["unchecked"] == [], after[0]
        assert [(row["templateId"], row["status"], row["reason"]) for row in after[1]["unchecked"]] == [("pair/bridge-stream", "현장과 다름", "현장과 다름")], after[1]
        assert [row["templateId"] for row in after[1]["candidates"]] == ["sign/whole"]
        assert [(row["status"], row["reason"]) for row in after[2]["unchecked"]] == [("현장에 없음", "현장에 없음")], after[2]
        forced = {**after[1]["candidates"][0]["mission"], "kind": "feature", "templateId": "pair/bridge-stream", "templateVersion": 2, "featureId": stream_feature}
        assert call("PATCH", f"/api/admin/quest-drafts/{draft}", {"title": "현장 확인 코스", "revision": 1, "missions": [forced]})[0] == 200
        status, body = call("GET", f"/api/admin/quest-drafts/{draft}/preview")
        assert status == 409 and "현장에서 확인하지 않은 특징입니다." in body, body

        # The source differences and the place screen show what was decided; the list counts one feature fewer for each check.
        status, html = page("/admin/places/checks/differences")
        assert status == 200 and "원천 차이 2건" in html and "현장 값 다른천" in html and "사유 다리 이름판에 다른천" in html and "사유 정류장 표지판이 없음" in html, html[-2500:]
        assert "광주시_하천(공간정보)" in html and "현장과 다름" in html and "현장에 없음" in html
        html = page("/admin/places/checks")[1]
        assert f"현장 확인을 기다리는 특징 {waiting - 3}개" in html and "현장과 다르거나 현장에 없는 특징 2개" in html, html[-2000:]
        status, html = page("/admin/places/" + stop)
        assert "표지판 번호를 봄" in html and f"사진 SHA-256 {hashlib.sha256(image).hexdigest()[:12]}" in html and "촬영 지점 3m" in html, html[-2500:]

        # Two place administrators at once: one check and one photo are kept.
        files, rows = stored(), checks()
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda tone: check_feature(request, query, origin, cookie, both, both_feature, both_revision, image=photo(tone)), [21, 22]))
        assert sorted(status for status, _ in results) == [200, 409] and (stored(), checks()) == (files + 2, rows + 1), results

        # The super administrator's audit list has each check with the outcome, the photo's SHA-256, the value seen and why.
        query(f"INSERT INTO account_roles VALUES ('{player}', 'super_admin')")
        audit = query(f"""SELECT string_agg(detail || ' ' || coalesce(reason, ''), ' | ' ORDER BY occurred_at)
                          FROM list_operator_audit('{player}', 'feature', NULL, NULL, NULL, NULL, NULL, NULL, 50) WHERE target_id IN ('{stop}', '{bridge}', '{gone}')""")
        sha = lambda check: query(f"SELECT encode(photo_sha256, 'hex') FROM place_feature_checks WHERE check_id = '{check}'")
        assert audit == (f"confirmed {sha(confirmed['id'])} 표지판 번호를 봄 | mismatch {sha(mismatch['id'])} 다른천 · 다리 이름판에 다른천 | "
                         f"absent {sha(absent['id'])} 정류장 표지판이 없음"), audit
        html = page("/admin/audit?kind=feature")[1]
        assert f"현장 확인 맞음 · 사진 SHA-256 {sha(confirmed['id'])[:12]}" in html and "현장 확인 현장에 없음" in html, html[-2500:]

        # The web login reads the checks and writes them only through the functions.
        for statement in ("INSERT INTO place_feature_checks SELECT * FROM place_feature_checks LIMIT 0", "DELETE FROM place_feature_checks",
                          "UPDATE place_features SET status = 'mismatch'"):
            denied = subprocess.run([*psql, "-U", web_role, "-c", statement], env=pg_env, text=True, capture_output=True)
            assert denied.returncode != 0 and "permission denied" in denied.stderr, (statement, denied.stderr)
        # The note-only functions of 047 are no longer the web login's (053). The migration takes them from a role that still has them.
        # An actor without a role, so a call that is let through answers `forbidden` and writes nothing.
        nobody = uuid.UUID(int=0)
        retired = [f"SELECT check_place_feature('{nobody}', '{both_feature}', 1, '메모')", f"SELECT add_place_feature('{nobody}', '{stop}', 'facility', '시험 정자', '메모')"]
        signatures = "check_place_feature(uuid,uuid,integer,text), add_place_feature(uuid,uuid,text,text,text)"

        def refused_to_web():
            return [("permission denied for function" in subprocess.run([*psql, "-U", web_role, "-c", statement], env=pg_env, text=True,
                                                                         capture_output=True).stderr) for statement in retired]

        assert refused_to_web() == [True, True]
        query(f'GRANT EXECUTE ON FUNCTION {signatures} TO "{web_role}"')
        assert refused_to_web() == [False, False]
        migration = next(ROOT.glob("db/migrations/*_retire_memo_feature_checks.sql")).read_text()
        query(migration[migration.index("DO $$"):migration.index("$$;", migration.index("BEGIN")) + 3])
        assert refused_to_web() == [True, True] and query("SELECT count(*) FROM place_features WHERE value = '시험 정자'") == "0"
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}'")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print(f"현장 확인: 할 일 {waiting}개와 코스별 질문(‘정류장 표지판의 번호가 {number}인가?’, ‘다리 아래 하천 이름이 {stream}인가?’), 위치 없음·40m·오차 45m·"
          f"가린 사진·사진 아닌 파일·사진 없음·다름의 현장 값 없음·없음의 사유 없음·판본 충돌·다른 출처를 사진과 행 없이 거절, 맞음 {confirmed['distanceM']}m는 "
          f"담당·사진 SHA-256·거리만 남김(좌표 열 없음), 다름·없음은 다시 확인과 이전 함수에도 그대로, 규칙 후보는 확인 전 제외 → 맞음 뒤 정류장 번호 후보 → "
          f"다름·없음은 이유와 함께 제외, 억지로 넣은 다른 하천 미션은 미리보기 409, 원천 차이 2건, 동시 확인 1건, 최고관리자 기록 3건.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
