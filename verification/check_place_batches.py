"""Source version impact and pausing places together, as SOURCE-PIPELINE-CANON.md#새-판본의-영향과-일괄-새-발급-중지 describes it:
the version page shows the courses and open missions of each dropped public place, a batch either pauses every chosen place or
none, and pausing one place cancels its open missions in the same transaction."""
import json


def check_place_batches(request, query, origin, cookie, fixture_id):
    player, admin = fixture_id("player"), fixture_id("batch place admin")
    # Roles left by earlier checks are set aside and given back at the end.
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()
    batch = "/api/admin/places/availability-batch"

    def post(path, data, site=origin, method="POST"):
        status, _, body = request(method, path, body=json.dumps(data), Origin=site, Cookie=cookie, **{"Content-Type": "application/json"})
        return status, json.loads(body)

    def place(name):
        proposal = {"operation": "create", "details": {"name": name, "kind": "park", "areaCode": "batch", "address": "시험 주소",
                    "source": {"provider": "합성 표본", "reuseScope": "로컬 시험"},
                    "entrances": [{"label": "정문", "latitude": 37.402, "longitude": 127.262}], "items": []}}
        report = query(f"""SELECT submission_id FROM submit_place('{admin}', 'batch {name}', NULL, NULL, '{json.dumps(proposal, ensure_ascii=False)}'::jsonb, '직접 확인')""")
        return query(f"""SELECT place.place_id || '|' || place.current_public_version_id FROM place_submissions report
                         JOIN places place USING (place_id) WHERE report.submission_id = '{report}'""").split("|")

    query(f"INSERT INTO accounts VALUES ('{admin}'); INSERT INTO account_roles VALUES ('{admin}', 'place_admin')")
    first, second = place("일괄 시험 공원 가"), place("일괄 시험 공원 나")
    # The source version whose file dropped a public park, from the source pipeline check.
    snapshot = query("SELECT snapshot_id FROM source_snapshots WHERE area_code = 'test' AND dataset = '15012890' ORDER BY received_at DESC LIMIT 1")
    dropped = query("SELECT report.place_id FROM place_candidates c JOIN place_submissions report USING (submission_id) WHERE c.record = 'std-park/41610-90001'")
    chosen = [{"placeId": first[0], "versionId": first[1]}, {"placeId": second[0], "versionId": second[1]}]

    assert post(batch, {"places": chosen, "reason": "새 판본에서 빠짐"})[0] == 403
    assert "고른 장소 새 발급 중지" not in request("GET", "/admin/sources/" + snapshot, Cookie=cookie)[2]
    query(f"INSERT INTO account_roles VALUES ('{player}', 'place_admin')")
    try:
        assert post(batch, {"places": chosen, "reason": "새 판본에서 빠짐"}, site="http://outside.invalid")[0] == 403
        html = request("GET", "/admin/sources/" + snapshot, Cookie=cookie)[2]
        assert "공개 장소에 미치는 영향" in html and "고른 장소 새 발급 중지" in html and "진행 중 미션 0개" in html, html[-2000:]
        assert post(batch, {"places": [], "reason": "새 판본에서 빠짐"})[1]["code"] == "INVALID_PLACE_REASON"
        assert post(batch, {"places": chosen, "reason": " "})[1]["code"] == "INVALID_PLACE_REASON"
        assert post(batch, {"places": [chosen[0]] * 51, "reason": "많음"})[1]["code"] == "INVALID_PLACE_REASON"
        # One place changed since the operator looked: nothing is paused.
        stale = post(batch, {"places": [chosen[0], {"placeId": second[0], "versionId": first[1]}], "reason": "새 판본에서 빠짐"})
        assert stale == (409, {"code": "STALE_PLACE_VERSION", "places": [second[0]]}), stale
        assert query(f"SELECT count(*) FROM places WHERE place_id IN ('{first[0]}', '{second[0]}') AND status = 'paused'") == "0"
        version = query(f"SELECT current_public_version_id FROM places WHERE place_id = '{dropped}'")
        done = post(batch, {"places": [*chosen, {"placeId": dropped, "versionId": version}], "reason": "새 판본에서 빠짐. 현장 확인 전까지"})
        assert done[0] == 200 and sorted(entry["outcome"] for entry in done[1]["places"]) == ["changed"] * 3, done
        assert query(f"""SELECT count(*) FROM place_availability_audit WHERE reason = '새 판본에서 빠짐. 현장 확인 전까지' AND paused
                         AND actor_id = '{player}'""") == "3"
        again = post(batch, {"places": chosen, "reason": "다시 보냄"})
        assert again[0] == 200 and {entry["outcome"] for entry in again[1]["places"]} == {"unchanged"}
        assert "이미 멈춤" in request("GET", "/admin/sources/" + snapshot, Cookie=cookie)[2]
        for target in (first[0], second[0], dropped):
            assert post(f"/api/admin/places/{target}/availability", {"paused": False, "reason": "시험 뒤 재개"}, method="PATCH")[0] == 200

        # An open mission at a place: pausing with its missions is one transaction, so a failure in cancelling leaves both as they were.
        walker = fixture_id("batch walker")
        query(f"""INSERT INTO accounts VALUES ('{walker}');
                  INSERT INTO program_participations (program_id, account_id) VALUES (md5('season one')::uuid, '{walker}')""")
        issue = query(f"SELECT issue_id FROM issue_next_quest('{walker}', md5('morning')::uuid, 'batch walk')")
        park = query(f"SELECT definition.place_id FROM quest_issues JOIN quest_definitions definition USING (definition_id) WHERE issue_id = '{issue}'")
        assert issue and park, (issue, park)
        query("""CREATE FUNCTION fail_batch_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'events unavailable'; END; $$;
                 CREATE TRIGGER fail_batch_event BEFORE INSERT ON quest_events FOR EACH ROW EXECUTE FUNCTION fail_batch_event();""")
        try:
            failed = post(f"/api/admin/places/{park}/availability", {"paused": True, "reason": "공사", "stopActive": True}, method="PATCH")
            assert failed[0] >= 500, failed
        finally:
            query("DROP TRIGGER fail_batch_event ON quest_events; DROP FUNCTION fail_batch_event();")
        assert query(f"SELECT status FROM places WHERE place_id = '{park}'") == "active"
        assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{issue}'") == "issued"
        # In a batch the open missions go with the place; rolled back so later checks keep the park.
        park_version = query(f"SELECT current_public_version_id FROM places WHERE place_id = '{park}'")
        result = json.loads(query(f"""BEGIN; SELECT pause_places('{admin}', ARRAY['{park}'::uuid], ARRAY['{park_version}'::uuid], '공사', true);
                                     SELECT state || '|' || cancel_reason FROM quest_issues WHERE issue_id = '{issue}'; ROLLBACK;""").splitlines()[0])
        assert result["outcome"] == "done" and result["places"][0]["stopped"] >= 1, result
    finally:
        query(f"DELETE FROM account_roles WHERE account_id IN ('{player}', '{admin}') AND role = 'place_admin'")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print("원천 판본 영향과 일괄 중지: 빠진 공개 장소의 열린 코스·진행 중 미션 표시, 바뀐 장소가 하나라도 있으면 전체 거절, 3곳 함께 중지와 기록, "
          "다시 보내면 그대로, 미션 취소 단계가 실패하면 장소 중지도 되돌림, 일괄 중지의 진행 중 미션 취소를 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
