"""Verify the source pipeline: upload, hash, rule mapping, second sources, new files of a dataset, review, publication and a course
draft. SOURCE-PIPELINE-CANON.md"""
import hashlib
import json
import re
from urllib.parse import quote

from source_files import plane, shapefile_zip

PARKS = "15012890"
LIBRARIES = "15013109"
BRIDGES = "15028196"
CITY_PARKS = "15120882"
CITY_BRIDGES = "15120675"
PARK_FIELDS = [("PARK_IDN", 10), ("PARK_NAM", 50), ("PARK_POS", 80), ("PARK_FAC", 254), ("PNU", 19)]
BRIDGE_FIELDS = [("FTR_IDN", 10), ("BRG_NAM", 30), ("ABR_DES", 100), ("UBD_WID", 13)]


def park(number, name, kind="소공원", latitude="37.4101", longitude="127.2501", facilities="벤치+정자+화장실"):
    city = "경기도 광주시" if number.startswith("41610") else "경기도 성남시"
    return {"관리번호": number, "공원명": name, "공원구분": kind, "위도": latitude, "경도": longitude,
            "소재지도로명주소": city + " 시험로 1", "공원보유시설(편익시설)": facilities, "데이터기준일자": "2026-11-09"}


def check_source_pipeline(request, query, origin, cookie, fixture_id, web_role):
    player = fixture_id("player")
    program = fixture_id("source program")
    parks = json.dumps([
        park("41610-90001", "시험 소공원"),
        park("41610-90002", "시험 어린이공원", kind="어린이공원"),
        park("41133-90003", "다른 시 공원"),
        park("41610-90001", "시험 소공원 중복"),
        park("41610-90004", "먼 근린공원", kind="근린공원", latitude="37.4300", longitude="127.2800", facilities="운동기구"),
    ], ensure_ascii=False).encode()

    def upload(data, expected, dataset=PARKS, key="first", site=origin, name="std-test.json", area="test"):
        kind = "application/json" if name.endswith(".json") else "application/zip"
        status, _, body = request("POST", f"/api/admin/sources?id={fixture_id('source ' + key)}&dataset={dataset}&area={area}&name={quote(name)}",
                                  body=data, Origin=site, Cookie=cookie, **{"Content-Type": kind})
        assert status == expected, (status, body)
        return json.loads(body)

    def decide(candidate, data, expected):
        status, _, body = request("POST", "/api/admin/source-candidates/" + candidate, body=json.dumps(data, ensure_ascii=False).encode(),
                                  Origin=origin, Cookie=cookie, **{"Content-Type": "application/json"})
        assert status == expected, (status, body)
        return json.loads(body)

    def candidate(record, snapshot):
        found = query(f"SELECT candidate_id || '|' || state_version FROM place_candidates WHERE record = '{record}' AND snapshot_id = '{snapshot}'")
        identifier, version = found.split("|")
        return identifier, int(version)

    query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('place_admin', 'quest_editor')")
    upload(parks, 403)
    assert request("GET", "/admin/sources", Cookie=cookie)[0] == 404
    query(f"INSERT INTO account_roles VALUES ('{player}', 'place_admin')")
    upload(parks, 403, site="http://outside.invalid")
    assert upload(b'[{"x": 1}]', 400)["code"] == "SOURCE_MISSING_COLUMNS"
    assert upload(b"not json", 400)["code"] == "SOURCE_NOT_JSON"
    assert upload(parks, 400, name="공원 자료.json")["code"] == "INVALID_SOURCE"
    assert upload(json.dumps([park("41133-1", "다른 시")], ensure_ascii=False).encode(), 400)["code"] == "SOURCE_NO_CANDIDATES"
    assert query("SELECT count(*) FROM source_snapshots") == "0"

    snapshot = upload(parks, 201)["snapshotId"]
    assert upload(parks, 200, key="again")["snapshotId"] == snapshot
    stored = query(f"SELECT content_sha256 || '|' || byte_size || '|' || excluded::text || '|' || to_char(data_date, 'YYYY-MM-DD') || '|' || archive_path FROM source_snapshots WHERE snapshot_id = '{snapshot}'")
    sha, size, excluded, date, archive = stored.split("|")
    assert sha == hashlib.sha256(parks).hexdigest() and int(size) == len(parks) and date == "2026-11-09" and archive == "public-data/world2/std-test.json"
    assert query("SELECT count(*) FROM information_schema.columns WHERE table_name = 'source_snapshots' AND data_type IN ('text', 'bytea', 'jsonb') AND column_name NOT IN ('dataset', 'title', 'provider', 'url', 'reuse_scope', 'area_code', 'file_name', 'archive_path', 'content_sha256', 'parser_version', 'excluded')") == "0"
    assert query("SELECT source_row->>'공원명' FROM place_candidates WHERE record = 'std-park/41610-90004'") == "먼 근린공원"
    assert json.loads(excluded) == {"뺄 시설": 1, "광주시 밖": 1, "중복": 1}
    assert query(f"SELECT string_agg(record, ',' ORDER BY row_no) FROM place_candidates WHERE snapshot_id = '{snapshot}'") == \
        "std-park/41610-90001,std-park/41610-90004"
    assert query(f"SELECT array_to_string(labels, ',') FROM place_candidates WHERE record = 'std-park/41610-90001'") == \
        "안에서 벤치가 보이게,안에서 정자가 보이게,앞에서 공원 안쪽이 보이게"
    for statement in ("INSERT INTO source_snapshots SELECT * FROM source_snapshots LIMIT 0",
                      "UPDATE place_candidates SET state = state"):
        try:
            query(f'SET ROLE "{web_role}"; {statement}')
        except Exception:
            continue
        raise AssertionError("The web role wrote source records directly: " + statement)

    near, version = candidate("std-park/41610-90001", snapshot)
    far, far_version = candidate("std-park/41610-90004", snapshot)
    publish = {"version": far_version, "decision": "published", "basis": "second_source", "label": "안에서 운동기구가 보이게", "reason": "시험"}
    assert decide(far, publish, 409)["code"] == "NO_SECOND_SOURCE"
    decide(near, {**publish, "version": version, "label": "안에서 화장실이 보이게"}, 400)

    library = json.dumps([{"도서관명": "시험 작은도서관", "도서관유형": "작은도서관", "시군구명": "광주시", "시도명": "경기도",
                           "위도": "37.41015", "경도": "127.25012", "소재지도로명주소": "경기도 광주시 시험로 2"}], ensure_ascii=False).encode()
    libraries = upload(library, 201, dataset=LIBRARIES, key="library")
    approval = {**publish, "version": version, "label": "안에서 정자가 보이게", "reason": "두 자료가 6m 안"}
    assert decide(near, approval, 409)["code"] == "NO_SECOND_SOURCE"  # a library 6 m away is another kind of place

    # The city's park points: the same park 6 m away under the name written without a space, another name 3 m from the far park.
    city = shapefile_zip("LIFE_PARK_PS", PARK_FIELDS, [
        ({"PARK_IDN": 1, "PARK_NAM": "시험소공원", "PARK_POS": "경안동 1-1", "PARK_FAC": "벤치, 정자 등", "PNU": "4161010100100010001"}, plane(37.4101, 127.25017)),
        ({"PARK_IDN": 2, "PARK_NAM": "먼 공원", "PARK_POS": "경안동 2-1", "PARK_FAC": "운동기구", "PNU": "4161010100100020001"}, plane(37.43, 127.28003)),
        ({"PARK_IDN": 3, "PARK_NAM": "시험 어린이공원", "PARK_POS": "경안동 3-1", "PARK_FAC": "놀이터", "PNU": "4161010100100030001"}, plane(37.42, 127.26)),
    ])
    assert upload(b"PK not a zip", 400, dataset=CITY_PARKS, key="broken zip", name="15120882.bin")["code"] == "SOURCE_NOT_ZIP"
    city_snapshot = upload(city, 201, dataset=CITY_PARKS, key="city parks", name="15120882.bin")["snapshotId"]
    assert query(f"SELECT excluded::text || '|' || parser_version FROM source_snapshots WHERE snapshot_id = '{city_snapshot}'") == '{"뺄 시설": 1}|city-shp-v1'
    assert query("SELECT array_to_string(labels, ',') || '|' || address FROM place_candidates WHERE record = 'park/4161010100100010001'") == \
        "안에서 벤치가 보이게,안에서 정자가 보이게,앞에서 공원 안쪽이 보이게|경기도 광주시 경안동 1-1"
    page = request("GET", f"/admin/sources/candidates/{near}", Cookie=cookie)[2]
    assert "경기도 광주시 공원(공간정보)" in page and "시험 작은도서관" not in page and "공원명" in page and "승인하고 공개" in page
    assert decide(far, publish, 409)["code"] == "NO_SECOND_SOURCE"  # 먼 공원 is 3 m away under another name
    assert decide(near, approval, 200)["outcome"] == "published"
    assert decide(near, approval, 409)["code"] == "SOURCE_CHANGED"
    assert decide(near, {**approval, "version": version + 1}, 409)["code"] == "CANDIDATE_DECIDED"
    assert query("""SELECT version.name || '|' || entrance.label || '|' || source.external_id || '|' || place.status
                    FROM place_candidates candidate JOIN place_submissions report USING (submission_id)
                    JOIN places place ON place.place_id = report.place_id
                    JOIN place_versions version ON version.place_version_id = place.current_public_version_id
                    JOIN place_entrance_versions entrance ON entrance.place_version_id = version.place_version_id
                    JOIN place_version_sources link ON link.place_version_id = version.place_version_id AND link.field = 'name'
                    JOIN place_sources source ON source.source_id = link.source_id
                    WHERE candidate.record = 'std-park/41610-90001'""") == "시험 소공원|안에서 정자가 보이게|std-park/41610-90001|active"

    # A bridge is its line from start to end. The city's outline starts 26 m east of the start but the line runs through it.
    bridge = json.dumps([{"교량명": "시험교", "도로종류": "04", "소재지지번주소": "경기도 광주시 시험동 1", "교량보도폭": "0",
                          "교량시작점위도": "37.4000", "교량시작점경도": "127.2500", "교량종료점위도": "37.4000", "교량종료점경도": "127.2507"}],
                        ensure_ascii=False).encode()
    bridges = upload(bridge, 201, dataset=BRIDGES, key="bridge")["snapshotId"]
    west, east = plane(37.4, 127.2503), plane(37.4, 127.2510)
    outline = [(west[0], west[1] - 5), (east[0], east[1] - 5), (east[0], east[1] + 5), (west[0], west[1] + 5), (west[0], west[1] - 5)]
    upload(shapefile_zip("RDL_BRDG_AS", BRIDGE_FIELDS, [({"FTR_IDN": 7, "BRG_NAM": "시험교", "ABR_DES": "경안동", "UBD_WID": "0.00000e+00"}, [outline]),
                                                       ({"FTR_IDN": 8, "BRG_NAM": "무명교", "ABR_DES": "경안동", "UBD_WID": "0"}, [outline])]),
           201, dataset=CITY_BRIDGES, key="city bridges", name="15120675.bin")
    assert query("SELECT (source_distance_m(latitude, longitude, 37.4, 127.25) > 15) || '|' || jsonb_array_length(shape->'rings'->0) FROM place_candidates WHERE record = 'bridge/7'") == "true|5"
    crossing, crossing_version = candidate("std-bridge/시험교/37.4,127.25", bridges)
    assert decide(crossing, {"version": crossing_version, "decision": "published", "basis": "second_source", "label": "앞에서 다리가 보이게",
                             "reason": "광주시 교량 도형을 지나는 선"}, 200)["outcome"] == "published"

    library_candidate, library_version = candidate("std-library/시험 작은도서관", libraries["snapshotId"])
    assert decide(library_candidate, {"version": library_version, "decision": "published", "basis": "field_check",
                                      "label": "앞에서 건물이 보이게", "reason": "12월 5일 현장 확인"}, 200)["outcome"] == "published"
    assert decide(far, {"version": far_version, "decision": "rejected", "reason": "공사 중"}, 200)["outcome"] == "rejected"

    renewed = json.dumps([park("41610-90001", "시험 소공원", facilities="벤치"),
                          park("41610-90005", "시험 소공원", latitude="37.4103")], ensure_ascii=False).encode()
    second = upload(renewed, 201, key="renewed")["snapshotId"]
    again, again_version = candidate("std-park/41610-90001", second)
    twin, twin_version = candidate("std-park/41610-90005", second)
    field = {"decision": "published", "basis": "field_check", "label": "안에서 벤치가 보이게", "reason": "현장 확인"}
    assert decide(again, {**field, "version": again_version}, 409)["code"] == "CANDIDATE_ALREADY_PUBLISHED"
    assert decide(twin, {**field, "version": twin_version}, 409)["code"] == "PLACE_ALREADY_PUBLIC"
    assert snapshot != second
    # A new file of the dataset is compared with the one before it by record number.
    assert query(f"SELECT previous_snapshot_id FROM source_snapshots WHERE snapshot_id = '{second}'") == snapshot
    html = request("GET", "/admin/sources/" + second, Cookie=cookie)[2]
    assert "직전 판본과 비교" in html and "추가 1 · 없어짐 1 · 바뀜 1" in html and "찍을 것" in html and "공개 장소" in html, html[-3000:]
    third = upload(json.dumps([park("41610-90005", "시험 소공원", latitude="37.4103"), park("41610-90006", "새 소공원", latitude="37.4110")],
                              ensure_ascii=False).encode(), 201, key="third")["snapshotId"]
    place_id = query("SELECT report.place_id FROM place_candidates c JOIN place_submissions report USING (submission_id) WHERE c.record = 'std-park/41610-90001'")
    assert "공개한 장소 1곳이 이 판본에 없습니다" in request("GET", "/admin/sources/" + third, Cookie=cookie)[2]
    assert "공개한 장소 1곳이 없음" in request("GET", "/admin/sources", Cookie=cookie)[2]
    assert re.search(r'>새 판본에 없는 공개 장소</a>(?:<small>[^<]*</small>)?</span><strong>1곳</strong>', request("GET", "/admin", Cookie=cookie)[2])  # Today's tasks
    assert "원본 번호가 없습니다" in request("GET", "/admin/places/" + place_id, Cookie=cookie)[2]
    assert query(f"SELECT status FROM places WHERE place_id = '{place_id}'") == "active"  # nothing is taken down by itself
    # A file with fewer than half of the last one's candidates (at least 10) is refused as cut short.
    many = lambda count: json.dumps([park(f"41610-92{index:03d}", f"줄어든 {index}호 공원", latitude=str(37.40 + index / 1000)) for index in range(count)],
                                    ensure_ascii=False).encode()
    upload(many(12), 201, key="twelve", area="shrink")
    assert upload(many(5), 400, key="five", area="shrink")["code"] == "SOURCE_SHRUNK"
    upload(many(6), 201, key="six", area="shrink")
    assert query("SELECT count(*) FROM source_snapshots WHERE area_code = 'shrink'") == "2"

    drafts = "/api/admin/source-candidates/draft"
    plan = {"id": fixture_id("source draft"), "programId": program, "title": "원천 자료 코스", "candidates": [near, library_candidate]}

    def draft(data, expected):
        status, _, body = request("POST", drafts, body=json.dumps(data, ensure_ascii=False).encode(), Origin=origin, Cookie=cookie,
                                  **{"Content-Type": "application/json"})
        assert status == expected, (status, body)
        return json.loads(body)

    assert draft(plan, 403)["code"] == "SOURCE_OPERATOR_REQUIRED"
    query(f"INSERT INTO programs VALUES ('{program}'); INSERT INTO account_roles VALUES ('{player}', 'quest_editor')")
    assert draft({**plan, "id": fixture_id("source draft far"), "candidates": [near, far]}, 409)["code"] == "CANDIDATE_NOT_PUBLIC"
    created = draft(plan, 201)["draftId"]
    assert draft(plan, 200)["draftId"] == created
    status, _, body = request("GET", "/api/admin/quest-drafts/" + created, Cookie=cookie)
    missions = json.loads(body)["missions"]
    assert status == 200 and [mission["durationSeconds"] for mission in missions] == [780, 600] and len(missions) == 2
    assert (json.loads(body)["origin"], json.loads(body)["originClient"]) == ("rule", None)  # Made by the source rules
    html = request("GET", "/admin/sources/" + snapshot, Cookie=cookie)[2]
    assert sha in html and "코스 초안 만들기" in html and "뺄 시설 1" in html
    query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('place_admin', 'quest_editor')")
    assert request("GET", "/admin/sources/" + snapshot, Cookie=cookie)[0] == 404
    print("원천 자료의 역할·출처 거절, 파일을 저장하지 않은 판본 기록과 같은 해시의 재사용, 후보별 원래 행, 제외 사유, 광주시 공간정보 ZIP, "
          "종류·이름·도형으로 맞춘 두 번째 자료와 현장 확인 승인, 중복 승인 거절, 판본 충돌, 직전 판본 비교와 없어진 공개 장소 표시, "
          "후보가 절반 넘게 준 파일 거절, 편집자의 코스 초안을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
