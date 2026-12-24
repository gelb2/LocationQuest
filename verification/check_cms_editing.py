"""Pre-publish checklist, place version history with refill and course draft revisions, as OPERATOR-SECURITY-CANON.md
describes them. Called from check_operator_roles with its verified operator sessions."""
import json
import re
import uuid


def check_cms_editing(call, query, fixture_id, people, roles, web_may, suffix=""):
    EDIT, PUBLISH, PLACE = roles
    editor, publisher, place = people[EDIT], people[PUBLISH], people[PLACE]

    def code(response):
        return json.loads(response[1]).get("code")

    # Pre-publish checklist: one line for each reason the publish transaction refuses, and the publish refuses with the same.
    good = query("""SELECT place.place_id || ' ' || place.current_public_version_id || ' ' || entrance.entrance_id
                    FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
                    JOIN place_entrance_versions entrance ON entrance.place_version_id = version.place_version_id
                    WHERE place.status = 'active' AND version.area_code = 'gyeongan' AND entrance.verified_at <= now()
                      AND NOT EXISTS (SELECT 1 FROM quest_definitions d JOIN quest_identities i USING (quest_identity_id)
                        LEFT JOIN quest_identity_aliases a ON a.alias_id = i.quest_identity_id
                        WHERE d.place_id = place.place_id AND d.entrance_id = entrance.entrance_id GROUP BY d.place_id
                        HAVING count(DISTINCT coalesce(a.canonical_id, i.quest_identity_id)) > 1)
                    ORDER BY place.place_id LIMIT 2""").splitlines()
    other = query("""SELECT place.place_id || ' ' || place.current_public_version_id || ' ' || entrance.entrance_id
                     FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
                     JOIN place_entrance_versions entrance ON entrance.place_version_id = version.place_version_id
                     WHERE place.status = 'active' AND version.area_code <> 'gyeongan' LIMIT 1""")
    assert len(good) == 2 and other, (good, other)
    first, second = ([dict(zip(("placeId", "placeVersionId", "entranceId"), row.split())) for row in good])
    elsewhere = dict(zip(("placeId", "placeVersionId", "entranceId"), other.split()))
    sign = lambda mission, **changed: {"kind": "entrance-sign", "durationSeconds": 600, **mission, **changed}
    program = query("SELECT program_id FROM course_runs LIMIT 1")

    def draft(name, missions):
        draft_id = fixture_id(f"checklist {name}{suffix}")
        query(f"""INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, created_by, updated_by)
                  VALUES ('{draft_id}', '{program}', '확인 목록 {name}', 'gyeongan', '{json.dumps(missions)}', '{editor["account"]}',
                          '{editor["account"]}')""")
        return draft_id

    status, text, _ = call("PATCH", f"/api/admin/places/{second['placeId']}/availability", place["cookie"],
                           {"paused": True, "reason": "확인 목록 시험"})
    assert status == 200, text
    try:
        cases = {
            "paused": ([sign(second)], "장소의 새 발급이 중지돼 있습니다."),
            "stale": ([sign(first, placeVersionId=str(uuid.uuid4()))], "장소 정보가 바뀌었습니다."),
            "area": ([sign(elsewhere)], "코스 지역과 다른 지역의 장소입니다."),
            "entrance": ([sign(first, entranceId=str(uuid.uuid4()))], "검수한 입구를 고르세요."),
            "price": ([{**first, "kind": "product-price", "durationSeconds": 600, "itemId": str(uuid.uuid4()),
                        "observationId": str(uuid.uuid4())}], "상품 가격 관측이 없거나 유효 기한이 지났습니다."),
            "duplicate": ([sign(first), sign(first)], "앞 미션과 같은 미션입니다."),
        }
        for name, (missions, reason) in cases.items():
            draft_id = draft(name, missions)
            page = call("GET", f"/admin/quests/{draft_id}", publisher["cookie"])[1].replace("<!-- -->", "")
            assert "보완할 것 1개" in page and reason in page, (name, re.findall(r"보완할 것[^<]*", page))
            status, text, _ = call("GET", f"/api/admin/quest-drafts/{draft_id}/preview", publisher["cookie"])
            answer = json.loads(text)
            assert status == 409 and answer["code"] == "COURSE_INPUT_REJECTED", (name, text)
            assert [blocker["reason"] for blocker in answer["blockers"]][:1] and reason in answer["blockers"][0]["reason"], (name, answer)
            assert answer["blockers"][0]["mission"] == len(missions), (name, answer)
            refused = call("POST", f"/api/admin/quest-drafts/{draft_id}/publish", publisher["cookie"], {"revision": 1, "digest": "0" * 64})
            assert refused[0] == 409 and code(refused) == "COURSE_INPUT_REJECTED", (name, refused[:2])
        ready = draft("ready", [sign(first)])
        page = call("GET", f"/admin/quests/{ready}", publisher["cookie"])[1]
        assert "게시 준비 완료" in page and "보완할 것" not in page
        status, text, _ = call("GET", f"/api/admin/quest-drafts/{ready}/preview", publisher["cookie"])
        assert status == 200 and json.loads(text)["blockers"] == [], text
    finally:
        call("PATCH", f"/api/admin/places/{second['placeId']}/availability", place["cookie"], {"paused": False, "reason": "확인 목록 시험 끝"})

    # The origin of a draft: the CMS form, the source rules (check_source_pipeline) or an AI host through the operator MCP.
    made = str(uuid.uuid4())
    status, text, _ = call("POST", "/api/admin/quest-drafts", editor["cookie"], {"id": made, "title": "출처 시험", "programId": program,
                                                                                 "areaCode": "gyeongan"})
    assert status == 201 and (json.loads(text)["origin"], json.loads(text)["originClient"]) == ("manual", None), text
    assert "출처 직접 작성" in call("GET", f"/admin/quests/{made}", editor["cookie"])[1]
    assisted = fixture_id("origin assist" + suffix)
    query(f"""INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, created_by, updated_by, origin, origin_client)
              VALUES ('{assisted}', '{program}', 'AI 보조 시험', 'gyeongan', '[]', '{editor["account"]}', '{editor["account"]}',
                      'assist-mcp', 'Claude')""")
    shown = call("GET", f"/admin/quests/{assisted}", editor["cookie"])[1].replace("<!-- -->", "")
    # Inserted here without a save_draft record, so the screen names the app and says the record is missing.
    assert "출처 AI 보조(운영 MCP)" in shown and "앱 Claude" in shown and "운영 MCP 저장 기록이 없습니다." in shown, shown[-2000:]
    refuses = query("""SET client_min_messages = warning; DO $$ BEGIN
        INSERT INTO quest_course_drafts (draft_id, program_id, title, area_code, missions, created_by, updated_by, origin, origin_client)
        SELECT gen_random_uuid(), program_id, 'x', 'x', '[]', created_by, created_by, 'manual', 'Claude' FROM quest_course_drafts LIMIT 1;
        RAISE EXCEPTION 'accepted'; EXCEPTION WHEN check_violation THEN RETURN; END $$""")  # A client name only with assist-mcp
    assert not web_may("has_column_privilege('{role}', 'quest_course_drafts', 'origin', 'UPDATE')")

    # Course draft revisions: every save, the archive and the first insert are kept with who and when.
    revisions = f"/api/admin/quest-drafts/{ready}/revisions"
    for title in ("확인 목록 첫 저장", "확인 목록 둘째 저장"):
        current = json.loads(call("GET", f"/api/admin/quest-drafts/{ready}", editor["cookie"])[1])
        status, text, _ = call("PATCH", f"/api/admin/quest-drafts/{ready}", editor["cookie"],
                               {"title": title, "missions": current["missions"], "revision": current["revision"]})
        assert status == 200, text
    listed = json.loads(call("GET", revisions, publisher["cookie"])[1])["revisions"]
    assert [(row["revision"], row["title"], row["state"]) for row in listed] == [
        (3, "확인 목록 둘째 저장", "draft"), (2, "확인 목록 첫 저장", "draft"), (1, "확인 목록 ready", "draft")], listed
    assert listed[0]["actorName"] == editor["nickname"] and listed[0]["missions"] == 1
    assert "확인 목록 첫 저장" in call("GET", f"/admin/quests/{ready}", editor["cookie"])[1]
    assert call("DELETE", f"/api/admin/quest-drafts/{ready}", editor["cookie"], {"revision": 3})[0] == 200
    assert json.loads(call("GET", revisions, editor["cookie"])[1])["revisions"][0]["state"] == "archived"
    assert call("GET", revisions, place["cookie"])[0] == 403
    assert query("SELECT count(*) FROM quest_course_draft_revisions r JOIN quest_course_drafts d USING (draft_id, revision)") == \
        query("SELECT count(*) FROM quest_course_drafts")  # The current revision of every draft is kept

    # Place versions: each published version with who, why and what changed; a past version refills the form, and publishing
    # it makes a new version on top of the current one. Earlier versions and missions stay.
    def publish(details, reason, target=None):
        status, text, _ = call("POST", "/api/place-submissions", place["cookie"],
                               {"operation": "update" if target else "create", **(target or {}), "publishReason": reason, "details": details},
                               **{"Idempotency-Key": str(uuid.uuid4())})
        return status, json.loads(text)

    base = {"name": "판본 시험 쉼터" + suffix, "kind": "쉼터", "address": "경기도 광주시", "areaCode": "gyeongan",
            "source": {"provider": "현장 확인", "reuseScope": "직접 확인한 정보"},
            "entrances": [{"label": "정문", "latitude": 37.41, "longitude": 127.26}], "items": []}
    status, made = publish(base, "판본 시험 공개")
    assert status in (200, 201), made
    place_id = query(f"SELECT place_id FROM place_versions WHERE name = '{base['name']}' LIMIT 1")
    versions = lambda: query(f"SELECT place_version_id FROM place_versions WHERE place_id = '{place_id}' ORDER BY version_no").splitlines()
    first_version = versions()[0]
    entrance = query(f"SELECT entrance_id FROM place_entrance_versions WHERE place_version_id = '{first_version}'")
    renamed = {**base, "name": base["name"] + " 새 이름", "entrances": [{"id": entrance, "label": "정문", "latitude": 37.41, "longitude": 127.26}]}
    assert publish(renamed, "이름을 고침", {"placeId": place_id, "baseVersionId": first_version})[0] in (200, 201)
    second_version = versions()[1]
    page = call("GET", f"/admin/places/{place_id}", place["cookie"])[1].replace("<!-- -->", "")
    assert "판본 이력" in page and "바뀐 항목 이름" in page and "이름을 고침" in page and f"담당 {place['nickname']}" in page
    assert f"?from={first_version}" in page and f"?from={second_version}" not in page  # The current version has no refill link
    filled = call("GET", f"/admin/places/{place_id}?from={first_version}", place["cookie"])[1].replace("<!-- -->", "")
    assert f'value="{base["name"]}"' in filled and "판본 1의 값을 양식에 채웠습니다" in filled
    stale = publish({**base, "entrances": renamed["entrances"]}, "이전 판본으로", {"placeId": place_id, "baseVersionId": first_version})
    assert stale[0] == 409 and stale[1]["code"] == "STALE_PLACE_VERSION", stale
    restored = publish({**base, "entrances": renamed["entrances"]}, "이전 판본으로", {"placeId": place_id, "baseVersionId": second_version})
    assert restored[0] in (200, 201), restored
    assert len(versions()) == 3 and query(f"SELECT name FROM place_versions WHERE place_version_id = '{versions()[2]}'") == base["name"]
    assert query(f"SELECT string_agg(name, '|' ORDER BY version_no) FROM place_versions WHERE place_id = '{place_id}'") == \
        f"{base['name']}|{renamed['name']}|{base['name']}"
    assert call("GET", f"/admin/places/{place_id}?from={uuid.uuid4()}", place["cookie"])[0] == 404
    return len(cases)


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
