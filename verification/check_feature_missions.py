"""Feature missions as SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식 describes them: registered bus stops get their sign number (place
confirmed by two files, number from one) and registered city bridges the stream two sources name, each with its file hashes; a draft
mission on a feature not checked on site is refused by the checklist, the preview and the publish, and after the field check it
publishes with the template's wording and identity and comes back in a new edition."""
import json
import uuid

from field_check import check_feature

NATIONAL = "ed0d652469aa0983241a2fff73237b1aa4893955bbfe09511b8f1399d1d8f5ba"
CITY = "37f3fa54c0b811afe1d9a466fd2531ebaa9bd0a2a302358912067bef844d3bac"
BRIDGES, RIVERS = "09ad16bdbd3d7f1f87f6815cb1e4775b8af91e8fa9e53dff938995c7a9e0b028", "aad0206350e3afb65397d070c8cdb9a10389bc1166680d5977ca6938c363866d"
WATER = "c09ef5c170b9e81e9dd753a7729b74e3ff9138eb754d219dc9b40cfdc1413c12"


def registered(query, pattern):
    return int(query(f"""SELECT count(DISTINCT place.place_id) FROM places place JOIN place_version_sources link ON link.place_version_id = place.current_public_version_id
                         JOIN place_sources source USING (source_id) WHERE place.status IN ('active', 'paused') AND source.external_id ~ '{pattern}'"""))


def check_feature_missions(request, query, origin, cookie, fixture_id):
    player = fixture_id("player")
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()

    def call(method, path, data=None, key="feature-mission"):
        status, _, body = request(method, path, body=json.dumps(data, ensure_ascii=False).encode() if data is not None else None,
                                  Origin=origin, Cookie=cookie, **{"Content-Type": "application/json", "Idempotency-Key": key})
        return status, body.replace("<!-- -->", "")

    try:
        # The templates in use: the highest version of each active one.
        assert query("""SELECT string_agg(template_id || ' ' || version || ' ' || judging || ' ' || field_check, ',' ORDER BY template_id) FROM (
                          SELECT DISTINCT ON (template_id) * FROM action_templates ORDER BY template_id, version DESC) latest WHERE active""") == \
            ("facility/inside 2 location_or_operator true,pair/bridge-stream 2 location_or_operator true,"
             "sign/number 2 location_or_operator true,sign/whole 1 location_or_operator false")

        # Registered stops get their sign number: the place from two files, the number from the national list. Registered city bridges get
        # the stream that the city river polygons and OpenStreetMap both name. Each keeps its files and hashes. Running again adds none.
        stops, bridges = registered(query, "^bus/[0-9]+$"), registered(query, "^bridge/[0-9]+$")
        assert stops >= 40 and bridges >= 15, (stops, bridges)
        query("SELECT public_source_features()")
        assert query("SELECT public_source_features()") == "0"
        def sources(kind, status):
            return query(f"""SELECT string_agg(DISTINCT files, ' | ') FROM (SELECT f.feature_id, string_agg(dataset || ' ' || sha256, ',' ORDER BY position) AS files
                             FROM place_features f JOIN place_feature_sources USING (feature_id) WHERE kind = '{kind}' AND status = '{status}' GROUP BY 1) listed""")
        assert int(query("SELECT count(*) FROM place_features WHERE kind = 'stop_number' AND status = 'location_matched'")) == stops
        assert sources("stop_number", "location_matched") == f"15067528 {NATIONAL},15120724 {CITY}"
        streams = int(query("SELECT count(DISTINCT place_id) FROM place_features WHERE kind = 'stream' AND status = 'second_source'"))
        # A bridge whose two sources name no common stream within 15 m has none (장지교, registered with the 2026-12-07 courses).
        unnamed = query("""SELECT string_agg(DISTINCT version.name, ',') FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
                           JOIN place_version_sources link ON link.place_version_id = place.current_public_version_id JOIN place_sources source USING (source_id)
                           WHERE place.status IN ('active', 'paused') AND source.external_id ~ '^bridge/[0-9]+$'
                             AND NOT EXISTS (SELECT 1 FROM bridge_streams stream WHERE stream.bridge_record = source.external_id)""")
        assert streams == bridges - len(unnamed.split(",")) and unnamed == "장지교", (streams, bridges, unnamed)
        assert sources("stream", "second_source") == f"15120675 {BRIDGES},15120865 {RIVERS},osm {WATER}"
        # 오리교: the city's polygons give 우산천 and 경안천, OpenStreetMap only 우산천, so only 우산천 is kept.
        assert query("""SELECT string_agg(f.value, ',') FROM place_features f JOIN place_versions v ON v.place_id = f.place_id
                        JOIN places p ON p.current_public_version_id = v.place_version_id WHERE v.name = '오리교' AND f.kind = 'stream'""") == "우산천"

        stop, version, entrance, number, feature, revision, area = query("""
          SELECT place.place_id, place.current_public_version_id, entrance.entrance_id, f.value, f.feature_id, f.revision, version.area_code
          FROM place_features f JOIN places place USING (place_id) JOIN place_versions version ON version.place_version_id = place.current_public_version_id
          JOIN LATERAL (SELECT entrance_id FROM place_entrance_versions WHERE place_version_id = version.place_version_id ORDER BY entrance_id LIMIT 1) entrance ON true
          WHERE f.kind = 'stop_number' AND place.status = 'active' ORDER BY version.name, place.place_id LIMIT 1""").split("|")
        other = query(f"SELECT feature_id FROM place_features WHERE kind = 'stop_number' AND place_id <> '{stop}' ORDER BY feature_id LIMIT 1")
        assert query(f"SELECT entrance.label FROM place_entrance_versions entrance WHERE entrance_id = '{entrance}' AND place_version_id = '{version}'") == number + "번 승차장"

        # A draft with the stop's number mission, first unchecked.
        query(f"INSERT INTO account_roles SELECT '{player}', role FROM unnest(ARRAY['quest_editor', 'quest_publisher', 'place_admin']) role")
        program, draft = fixture_id("feature mission program"), str(uuid.uuid4())
        query(f"INSERT INTO programs (program_id) VALUES ('{program}')")
        status, body = call("POST", "/api/admin/quest-drafts", {"id": draft, "title": "정류장 번호 코스", "programId": program, "areaCode": area})
        assert status == 201, body
        mission = {"kind": "feature", "placeId": stop, "placeVersionId": version, "entranceId": entrance, "durationSeconds": 780,
                   "templateId": "sign/number", "templateVersion": 2, "featureId": feature, "origin": "rule"}

        def save(missions, revision_now):
            status, body = call("PATCH", "/api/admin/quest-drafts/" + draft, {"title": "정류장 번호 코스", "revision": revision_now, "missions": missions})
            assert status == 200, body
            return json.loads(body)["revision"]

        def refused(reason):
            status, body = call("GET", f"/api/admin/quest-drafts/{draft}/preview")
            assert status == 409 and json.loads(body)["code"] == "COURSE_INPUT_REJECTED" and reason in body, (status, body)
            page = call("GET", "/admin/quests/" + draft)[1]
            assert "보완할 것 1개" in page and reason in page, page[-2000:]

        assert call("PATCH", "/api/admin/quest-drafts/" + draft, {"title": "정류장 번호 코스", "revision": 1,
                    "missions": [{**mission, "featureId": "not-a-feature"}]})[0] == 400
        drafted = save([mission], 1)
        refused("현장에서 확인하지 않은 특징입니다.")
        bridge, bridge_version, bridge_entrance, stream = query("""
          SELECT place.place_id, place.current_public_version_id, (SELECT entrance_id FROM place_entrance_versions WHERE place_version_id = place.current_public_version_id
            ORDER BY entrance_id LIMIT 1), f.feature_id
          FROM place_features f JOIN places place USING (place_id) WHERE f.kind = 'stream' AND f.status = 'second_source' AND place.status = 'active'
          ORDER BY f.value, f.feature_id LIMIT 1""").split("|")
        drafted = save([{**mission, "placeId": bridge, "placeVersionId": bridge_version, "entranceId": bridge_entrance,
                         "templateId": "pair/bridge-stream", "featureId": stream}], drafted)
        refused("현장에서 확인하지 않은 특징입니다.")  # two sources name the stream, but nobody has looked from the photo point
        drafted = save([{**mission, "templateVersion": 1}], drafted)
        refused("행동 양식이 바뀌었거나 이 특징에 맞지 않습니다.")
        drafted = save([{**mission, "templateId": "facility/inside"}], drafted)
        refused("행동 양식이 바뀌었거나 이 특징에 맞지 않습니다.")
        drafted = save([{**mission, "featureId": other}], drafted)
        refused("이 장소에 그 특징이 없습니다.")

        # The field check opens it: the wording comes from the template and the number.
        status, body = check_feature(request, query, origin, cookie, stop, feature, revision, note="표지 번호를 봄")
        assert status == 200 and body["outcome"] == "confirmed", body
        drafted = save([mission, mission], drafted)
        status, body = call("GET", f"/api/admin/quest-drafts/{draft}/preview")
        assert status == 409 and "앞 미션과 같은 미션입니다." in body, body
        drafted = save([mission], drafted)
        status, body = call("GET", f"/api/admin/quest-drafts/{draft}/preview")
        assert status == 200, body
        preview = json.loads(body)
        name = query(f"SELECT name FROM place_versions WHERE place_version_id = '{version}'")
        assert preview["missions"][0]["action"] == f"{name} 표지판에 적힌 {number}번이 보이게 찍으세요.", preview
        page = call("GET", "/admin/quests/" + draft)[1]
        assert "게시 준비 완료" in page and "규칙 후보" in page and f"정류장 표지 번호 · {number}" in page, page[-2000:]
        status, body = call("POST", f"/api/admin/quest-drafts/{draft}/publish", {"revision": drafted, "digest": preview["digest"]})
        assert status == 201, body
        assert query(f"""SELECT identity.action_family_id || ' ' || identity.criteria_family_id || ' ' || (identity.target_id = '{feature}') || ' '
                           || copy.template_version || ' ' || definition.evidence_policy_version || ' ' || (definition.entrance_id = '{entrance}')
                         FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN quest_identities identity USING (quest_identity_id)
                         JOIN quest_copy_variants copy USING (copy_id) WHERE slot.run_id = '{draft}'""") == "sign number true sign/number.ko.v2 1 true"

        # The stop's photo point moves: the course opens again with the same feature mission in a new edition.
        current = json.loads(query(f"""SELECT jsonb_build_object('name', v.name, 'kind', v.kind, 'areaCode', v.area_code, 'address', v.address,
                                           'label', e.label, 'latitude', e.latitude, 'longitude', e.longitude)
                                         FROM place_versions v JOIN place_entrance_versions e USING (place_version_id) WHERE v.place_version_id = '{version}'"""))
        edit = {"operation": "update", "placeId": stop, "baseVersionId": version, "publishReason": "촬영 지점 이동", "details": {
            "name": current["name"], "kind": current["kind"], "areaCode": current["areaCode"], "address": current["address"], "items": [],
            "source": {"provider": "현장 확인", "reuseScope": "직접 확인한 정보"},
            "entrances": [{"id": entrance, "label": current["label"], "latitude": current["latitude"] + 0.00005, "longitude": current["longitude"]}]}}
        status, body = call("POST", "/api/place-submissions", edit, key="feature-mission-place")
        assert status in (200, 201), body
        status, body = call("POST", f"/api/admin/quest-courses/{draft}/edition", key="feature-mission-edition")
        assert status == 201, body
        edition = json.loads(body)["runId"]
        assert query(f"""SELECT identity.action_family_id || ' ' || (identity.target_id = '{feature}') || ' ' || copy.template_version
                         FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN quest_identities identity USING (quest_identity_id)
                         JOIN quest_copy_variants copy USING (copy_id) WHERE slot.run_id = '{edition}'""") == "sign true sign/number.ko.v2"
        saved = json.loads(query(f"SELECT missions FROM quest_course_drafts WHERE draft_id = '{edition}'"))
        assert saved[0]["kind"] == "feature" and saved[0]["featureId"] == feature and saved[0]["templateId"] == "sign/number", saved
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}'")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print(f"특징 미션: 정류장 {stops}곳의 표지 번호(위치 두 자료, 번호 한 자료)와 다리 {bridges}곳의 하천(두 자료, 해시 3개)을 기록, 현장 확인 전·옛 양식·다른 양식·다른 장소의 특징·같은 미션을 초안 화면과 "
          f"미리보기에서 거절, 현장 확인 뒤 '{preview['missions'][0]['action']}'로 게시하고 촬영 지점을 옮긴 새 판본에도 같은 미션이 남았습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
