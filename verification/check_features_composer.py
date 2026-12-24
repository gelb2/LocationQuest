"""Place features, action templates and the course composer as SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식 and #코스-조합기
describe them: facilities of approved candidates become features waiting for a field check (a second dataset listing the same facility
for the same place makes it a second-source feature with both file hashes), a place administrator records the check with a photo at the photo point,
and the composer makes the same course for the same request within the time and the bus stop share, then saves it as a draft."""
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess
import uuid

from field_check import add_feature, check_feature, located, photo, send


def check_features_composer(request, query, origin, cookie, fixture_id, psql, pg_env, web_role):
    player = fixture_id("player")
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()

    def post(path, data, site=origin):
        status, _, body = request("POST", path, body=json.dumps(data, ensure_ascii=False).encode(), Origin=site, Cookie=cookie,
                                  **{"Content-Type": "application/json"})
        return status, json.loads(body)

    try:
        # Published candidates of the source check gave their facilities; only a field-checked label counts as checked.
        assert query("SELECT count(*) FROM (SELECT DISTINCT ON (template_id) active FROM action_templates ORDER BY template_id, version DESC) latest WHERE active") == "4"
        place, feature, revision = query("""SELECT place_id, feature_id, revision FROM place_features WHERE kind = 'facility' AND status = 'second_source'
                                            ORDER BY created_at, feature_id LIMIT 1""").split("|")
        assert query(f"SELECT source LIKE '%std-park/%' AND candidate_id IS NOT NULL FROM place_features WHERE feature_id = '{feature}'") == "t"
        # The standard park file and the city's park points both list it for the same park: both files and their hashes are kept.
        assert query(f"""SELECT string_agg(source.dataset || ' ' || (source.sha256 = snapshot.content_sha256) || ' ' || (source.record = candidate.record), ',' ORDER BY position)
                         FROM place_feature_sources source JOIN source_snapshots snapshot ON snapshot.dataset = source.dataset AND snapshot.content_sha256 = source.sha256
                         JOIN place_candidates candidate ON candidate.snapshot_id = snapshot.snapshot_id AND candidate.record = source.record
                         WHERE source.feature_id = '{feature}'""") == "15012890 true true,15120882 true true"
        assert check_feature(request, query, origin, cookie, place, feature, revision)[0] == 403
        query(f"INSERT INTO account_roles VALUES ('{player}', 'place_admin')")
        html = request("GET", "/admin/places/" + place, Cookie=cookie)[2]
        assert "장소 특징" in html and "시설 · 두 자료 일치" in html and "<summary>근거 자료</summary>" in html and "SHA-256 " in html and "사진 찍고 확인하기" in html, html[-1500:]
        assert check_feature(request, query, origin, cookie, place, feature, revision, site="http://outside.invalid")[0] == 403
        assert send(request, f"/api/admin/places/{uuid.uuid4()}/features/{feature}", {"revision": revision, "outcome": "confirmed", **located(query, place)},
                    origin, cookie, photo())[0] == 404
        # Two place administrators at once: one check is saved.
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda note: check_feature(request, query, origin, cookie, place, feature, revision, note=note), ["가 확인", "나 확인"]))
        assert sorted(answer.get("outcome", answer.get("code")) for _, answer in results) in (["FEATURE_CHANGED", "confirmed"], ["FEATURE_DECIDED", "confirmed"]), results
        assert query(f"SELECT status, checked_by, revision FROM place_features WHERE feature_id = '{feature}'") == f"field_check|{player}|{int(revision) + 1}"
        assert query(f"SELECT count(*) FROM place_feature_checks WHERE feature_id = '{feature}'") == "1"
        status, added = add_feature(request, query, origin, cookie, place, "stream", "경안천", note="다리 위에서 봄")
        assert status == 200 and added["outcome"] == "added", added
        assert add_feature(request, query, origin, cookie, place, "stream", "경안천") == (409, {"code": "FEATURE_EXISTS"})
        assert add_feature(request, query, origin, cookie, place, "sunset", "서쪽 하늘")[1]["code"] == "INVALID_FEATURE_CHECK"
        assert query(f"SELECT status, source FROM place_features WHERE place_id = '{place}' AND kind = 'stream'") == "field_check|현장 확인"
        for statement in ("UPDATE place_features SET status = 'field_check'", "INSERT INTO action_templates SELECT * FROM action_templates LIMIT 0",
                          "DELETE FROM place_features", "DELETE FROM place_feature_checks"):
            denied = subprocess.run([*psql, "-U", web_role, "-c", statement], env=pg_env, text=True, capture_output=True)
            assert denied.returncode != 0 and "permission denied" in denied.stderr, (statement, denied.stderr)
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'place_admin'")

        # The composer: the area with the most public places.
        area = query("""SELECT version.area_code FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
                        WHERE place.status = 'active' GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1""")
        ask = {"areaCode": area, "minutes": 60, "kinds": [], "stopShare": 0.5, "seed": "check-1"}
        assert post("/api/admin/sources/compose", ask)[0] == 403
        query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_editor')")
        assert request("GET", "/admin/quests/compose", Cookie=cookie)[0] == 200
        drafts = query("SELECT count(*) FROM quest_course_drafts")
        status, first = post("/api/admin/sources/compose", ask)
        assert status == 200 and len(first["stops"]) >= 2 and first["minutes"] <= 65, first
        kinds = [stop["kind"] for stop in first["stops"]]
        assert kinds.count("버스정류장") * 2 <= len(kinds) and kinds[0] != "버스정류장"
        assert len({stop["placeId"] for stop in first["stops"]}) == len(first["stops"])
        assert post("/api/admin/sources/compose", ask)[1]["digest"] == first["digest"]
        no_stops = post("/api/admin/sources/compose", {**ask, "stopShare": 0})[1]
        assert "버스정류장" not in [stop["kind"] for stop in no_stops["stops"]]
        one_kind = kinds[0]
        assert {stop["kind"] for stop in post("/api/admin/sources/compose", {**ask, "kinds": [one_kind]})[1]["stops"]} == {one_kind}
        assert post("/api/admin/sources/compose", {**ask, "minutes": 5})[1]["code"] == "INVALID_COMPOSITION"
        assert query("SELECT count(*) FROM quest_course_drafts") == drafts
        program = query("SELECT program_id FROM programs ORDER BY program_id LIMIT 1")
        draft = str(uuid.uuid4())
        save = {**ask, "id": draft, "programId": program, "title": "규칙 조합 시험 코스", "digest": first["digest"]}
        assert post("/api/admin/sources/compose/draft", {**save, "digest": "0" * 64})[1]["code"] == "COMPOSITION_CHANGED"
        assert post("/api/admin/sources/compose/draft", save) == (201, {"draftId": draft})
        assert post("/api/admin/sources/compose/draft", save) == (200, {"draftId": draft})
        missions = json.loads(query(f"SELECT missions FROM quest_course_drafts WHERE draft_id = '{draft}'"))
        assert [mission["placeId"] for mission in missions] == [stop["placeId"] for stop in first["stops"]]
        assert [mission["durationSeconds"] for mission in missions] == [stop["durationSeconds"] for stop in first["stops"]]
        assert {mission["kind"] for mission in missions} == {"entrance-sign"}
        assert query(f"SELECT state, created_by, area_code, origin FROM quest_course_drafts WHERE draft_id = '{draft}'") == f"draft|{player}|{area}|rule"
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('place_admin', 'quest_editor')")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print(f"장소 특징·행동 양식·코스 조합기: 승인한 후보의 시설이 두 자료에 있으면 두 파일의 해시와 함께 두 자료 일치 특징이 됨, 동시 현장 확인 1건 반영, 현장 특징 추가와 중복, 웹 역할 직접 변경 거절, "
          f"{area} 지역에서 60분 예산 코스 {len(first['stops'])}곳(예상 {first['minutes']}분)이 같은 요청에 같은 결과, 정류장 비율과 종류 거르기, "
          "미리보기 쓰기 0건, 바뀐 미리보기 거절과 같은 장소·제한 시간의 초안 저장을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
