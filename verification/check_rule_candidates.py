"""Rule mission candidates as SOURCE-PIPELINE-CANON.md#규칙-미션-후보 describes them: for the places an editor chooses, the entrance sign and
each feature checked on site in the templates it fits, in the SHA-256 order of the seed; a feature not checked on site is left out with
its reason and refused if put into the draft anyway; the chosen candidates publish through the usual checks and reach a participant."""
import hashlib
import json
import uuid

from field_check import check_feature


def check_rule_candidates(request, query, origin, cookie, fixture_id):
    player = fixture_id("player")
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()

    def call(method, path, data=None, site=origin, key="rule-candidates"):
        status, _, body = request(method, path, body=json.dumps(data, ensure_ascii=False).encode() if data is not None else None,
                                  Origin=site, Cookie=cookie, **{"Content-Type": "application/json", "Idempotency-Key": key})
        return status, body.replace("<!-- -->", "")

    def pick(kind, status):
        return query(f"""SELECT f.place_id || '|' || f.feature_id || '|' || f.revision || '|' || f.value FROM place_features f JOIN places p USING (place_id)
                         JOIN place_versions v ON v.place_version_id = p.current_public_version_id
                         WHERE f.kind = '{kind}' AND f.status = '{status}' AND p.status = 'active' AND v.area_code = 'gyeongan'
                         ORDER BY v.name, f.feature_id LIMIT 1""").split("|")

    try:
        stop, stop_feature, stop_revision, number = pick("stop_number", "location_matched")
        bridge, stream_feature, stream_revision, stream = pick("stream", "second_source")
        elsewhere = query("""SELECT p.place_id FROM places p JOIN place_versions v ON v.place_version_id = p.current_public_version_id
                             WHERE p.status = 'active' AND v.area_code <> 'gyeongan' ORDER BY p.place_id LIMIT 1""")
        program, draft = fixture_id("rule candidate program"), str(uuid.uuid4())
        query(f"INSERT INTO programs (program_id) VALUES ('{program}')")
        query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_publisher')")
        path = f"/api/admin/quest-drafts/{draft}/candidates"
        ask = {"placeIds": [stop, bridge, elsewhere], "seed": "2026-12-06"}
        assert call("POST", path, ask)[0] == 403  # a publisher does not make drafts
        query(f"INSERT INTO account_roles SELECT '{player}', role FROM unnest(ARRAY['quest_editor', 'place_admin']) role")
        assert call("POST", "/api/admin/quest-drafts", {"id": draft, "title": "규칙 후보 코스", "programId": program, "areaCode": "gyeongan"})[0] == 201
        assert call("POST", path, ask, site="http://outside.invalid")[0] == 403
        for bad in ({**ask, "placeIds": []}, {**ask, "placeIds": [str(uuid.uuid4()) for _ in range(11)]}, {**ask, "seed": "공백 있는 씨앗"},
                    {**ask, "placeIds": [stop, stop]}):
            status, body = call("POST", path, bad)
            assert status == 400 and json.loads(body)["code"] == "INVALID_CANDIDATE_REQUEST", (bad, body)

        # Before the field checks: only the entrance signs; the stop number and the stream are listed as not checked.
        status, body = call("POST", path, ask)
        assert status == 200, body
        first = json.loads(body)["places"]
        assert [place["placeId"] for place in first] == [stop, bridge, elsewhere]
        assert first[2]["reason"] == "코스 지역과 다른 지역의 장소입니다." and first[2]["candidates"] == []
        for place, template, value, status_label in ((first[0], "sign/number", number, "위치 일치"), (first[1], "pair/bridge-stream", stream, "두 자료 일치")):
            assert [candidate["templateId"] for candidate in place["candidates"]] == ["sign/whole"], place
            assert {"templateId": template, "value": value, "status": status_label, "reason": "현장 확인 전"} in [
                {key: row[key] for key in ("templateId", "value", "status", "reason")} for row in place["unchecked"]], place
        assert first[0]["candidates"][0]["mission"]["durationSeconds"] == 780 and first[1]["candidates"][0]["mission"]["durationSeconds"] >= 600

        # A candidate on a feature not checked on site, put into the draft anyway, is refused by the checklist and the preview.
        sign = first[0]["candidates"][0]["mission"]
        forced = {**sign, "kind": "feature", "templateId": "sign/number", "templateVersion": 2, "featureId": stop_feature}
        assert call("PATCH", f"/api/admin/quest-drafts/{draft}", {"title": "규칙 후보 코스", "revision": 1, "missions": [forced]})[0] == 200
        status, body = call("GET", f"/api/admin/quest-drafts/{draft}/preview")
        assert status == 409 and "현장에서 확인하지 않은 특징입니다." in body, body

        # Field checks open both, and the same request gives the same list in the seed's order.
        for place, feature, revision in ((stop, stop_feature, stop_revision), (bridge, stream_feature, stream_revision)):
            assert check_feature(request, query, origin, cookie, place, feature, revision)[0] == 200
        status, body = call("POST", path, ask)
        assert status == 200 and call("POST", path, ask)[1] == body
        checked = json.loads(body)["places"]
        for place, target in ((checked[0], stop_feature), (checked[1], stream_feature)):
            entrance = place["candidates"][0]["mission"]["entranceId"]
            pairs = [("sign/whole", entrance)] + [(row["templateId"], row["mission"]["featureId"]) for row in place["candidates"] if row["templateId"] != "sign/whole"]
            expected = sorted(pairs, key=lambda pair: hashlib.sha256(f"2026-12-06:{place['placeId']}:{pair[0]}:{pair[1]}".encode()).hexdigest())
            assert [(row["templateId"], row["mission"].get("featureId") or row["mission"]["entranceId"]) for row in place["candidates"]] == expected, place
            assert target in [row["mission"].get("featureId") for row in place["candidates"]] and place["unchecked"] == [], place
        other = json.loads(call("POST", path, {**ask, "seed": "another-seed"})[1])["places"]
        assert [sorted(json.dumps(row, sort_keys=True) for row in place["candidates"]) for place in other] == \
            [sorted(json.dumps(row, sort_keys=True) for row in place["candidates"]) for place in checked]
        stop_mission = next(row for row in checked[0]["candidates"] if row["templateId"] == "sign/number")
        bridge_mission = next(row for row in checked[1]["candidates"] if row["templateId"] == "pair/bridge-stream")
        name = query(f"SELECT v.name FROM places p JOIN place_versions v ON v.place_version_id = p.current_public_version_id WHERE p.place_id = '{stop}'")
        assert stop_mission["action"] == f"{name} 표지판에 적힌 {number}번이 보이게 찍으세요." and stop_mission["feature"]["status"] == "현장 확인"
        assert bridge_mission["action"].endswith(f"다리와 {stream}{'이' if (ord(stream[-1]) - 0xAC00) % 28 else '가'} 함께 보이게 찍으세요."), bridge_mission
        assert [source["record"].split("/")[0] for source in bridge_mission["feature"]["sources"]] in (["bridge", "river", "way"], ["bridge", "river", "relation"])

        # The editor puts both into the draft, the publisher publishes, and a participant of the program is offered the first one.
        missions = [stop_mission["mission"], bridge_mission["mission"]]
        assert all(mission["origin"] == "rule" for mission in missions)
        status, body = call("PATCH", f"/api/admin/quest-drafts/{draft}", {"title": "규칙 후보 코스", "revision": 2, "missions": missions})
        assert status == 200, body
        page = call("GET", "/admin/quests/" + draft)[1]
        assert "게시 준비 완료" in page and "규칙으로 미션 후보 만들기" in page and "미션 2 · 규칙 후보" in page, page[-2000:]
        status, body = call("GET", f"/api/admin/quest-drafts/{draft}/preview")
        assert status == 200, body
        preview = json.loads(body)
        assert [mission["action"] for mission in preview["missions"]] == [stop_mission["action"], bridge_mission["action"]]
        assert call("POST", f"/api/admin/quest-drafts/{draft}/publish", {"revision": 3, "digest": preview["digest"]})[0] == 201
        assert [mission.get("origin") for mission in json.loads(query(f"SELECT missions FROM quest_course_drafts WHERE draft_id = '{draft}'"))] == ["rule", "rule"]
        query(f"INSERT INTO program_participations (program_id, account_id) VALUES ('{program}', '{player}') ON CONFLICT DO NOTHING")
        status, body = call("GET", f"/api/runs/{draft}/quests")
        offered = json.loads(body)
        assert status == 200 and offered["outcome"] == "offer" and offered["offer"]["action"] == stop_mission["action"], body
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}'")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print(f"규칙 미션 후보: 정류장·다리·다른 지역 장소를 고르면 현장 확인 전에는 입구 표지만 후보이고 정류장 번호·하천은 이유와 함께 빠짐, 억지로 넣은 "
          f"확인 전 특징은 미리보기 409, 현장 확인 뒤 같은 요청에 같은 목록(씨앗의 SHA-256 순서), 씨앗을 바꿔도 같은 후보, "
          f"고른 후보 2개를 규칙 출처로 게시하고 참가자가 첫 미션 '{stop_mission['action']}'를 제안받았습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
