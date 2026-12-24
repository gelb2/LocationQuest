"""New editions of a source dataset and the place features read from the edition before, as SOURCE-PIPELINE-CANON.md#새-판본이-바꾼-장소-특징
describes it: the city's rows of the national bus stop list are uploaded twice with one stop number changed, and a city bridge file twice
with one bridge renumbered and one moved. The version page names the registered places and the features each change touches with the
open courses that use them; a place administrator puts the chosen features back to waiting for a field check with one reason, the
field check list and the rule candidates follow, and the super administrator's audit list keeps it."""
import json
import subprocess
from urllib.parse import quote
import uuid

from field_check import check_feature
from source_files import plane, shapefile_zip

STOPS, CITY_BRIDGES = "15067528", "15120675"
HEADER = '"정류장번호","정류장명","위도","경도","정보수집일","모바일단축번호","도시코드","도시명","관리도시명"'
BRIDGE_FIELDS = [("FTR_IDN", 10), ("BRG_NAM", 30), ("ABR_DES", 100), ("UBD_WID", 13)]


def registered(query, scheme, dataset):
    """Records of the dataset that public places of the recorded area point at, through their source or a feature read from it:
    record, place name and first entrance. A place edited by earlier checks keeps its features but not always its source."""
    rows = query(f"""SELECT DISTINCT ON (linked.record) linked.record, version.name, entrance.latitude, entrance.longitude, place.place_id
      FROM (SELECT link.place_version_id, NULL::uuid AS place_id, source.external_id AS record, 0 AS rank FROM place_version_sources link
              JOIN place_sources source USING (source_id) WHERE source.url LIKE '%/data/{dataset}/%'
            UNION ALL
            SELECT NULL, f.place_id, file.record, 1 FROM place_features f JOIN place_feature_sources file USING (feature_id) WHERE file.dataset = '{dataset}') linked
      JOIN places place ON place.current_public_version_id = linked.place_version_id OR place.place_id = linked.place_id
      JOIN place_versions version ON version.place_version_id = place.current_public_version_id
      JOIN LATERAL (SELECT latitude, longitude FROM place_entrance_versions WHERE place_version_id = version.place_version_id
        ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true
      WHERE place.status IN ('active', 'paused') AND version.area_code = 'gyeongan' AND linked.record ~ '^{scheme}/[0-9]+$'
      ORDER BY linked.record, linked.rank, place.place_id""")
    return [dict(zip(("record", "name", "latitude", "longitude", "place"), row.split("|"))) for row in rows.splitlines()]


def stop_file(stops, date, extra, encoding):
    """The national list's columns with the registered stops, `extra` made-up stops and one row for each exclusion."""
    line = lambda code, name, latitude, longitude, number, city="경기도 광주시": \
        f'{code},{name},{latitude},{longitude},"{date}","{number}","31250",{city},경기BIS'
    rows = [line(f"GGB{index:09d}", stop["name"].removesuffix(" 정류장"), stop["latitude"], stop["longitude"], stop["record"][4:])
            for index, stop in enumerate(stops)]
    rows += [line(f"GGB9{index:08d}", f"시험 정류장 {index}", 37.35 + index / 2000, 127.30, 97000 + index) for index in range(extra)]
    rows += [line("GGB999999991", "다른 시 정류장", 37.41, 127.25, 96001, city="경기도 성남시"),
             line("GGB999999992", "번호 없는 정류장", 37.41, 127.25, 0), line("GGB999999993", "광주초교", 37.41, 127.25, 96003),
             line("GGB999999994", "먼 정류장", 35.16, 126.88, 96004)]
    return ("\r\n".join([HEADER, *rows]) + "\r\n").encode(encoding)


def outline(latitude, longitude, north_m=0.0):
    """A bridge outline 24 m east–west and 6 m north–south whose west end is the entrance."""
    west, east = plane(float(latitude) + north_m / 111_195, float(longitude)), plane(float(latitude) + north_m / 111_195, float(longitude) + 0.00027)
    return [(west[0], west[1] - 3), (east[0], east[1] - 3), (east[0], east[1] + 3), (west[0], west[1] + 3), (west[0], west[1] - 3)]


def check_source_editions(request, query, origin, cookie, fixture_id, psql, pg_env, web_role):
    player = fixture_id("player")
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()

    def page(path):
        status, _, body = request("GET", path, Cookie=cookie)
        return status, body.replace("<!-- -->", "")

    def upload(data, dataset, key, name, kind, expected=201):
        status, _, body = request("POST", f"/api/admin/sources?id={fixture_id('edition ' + key)}&dataset={dataset}&area=gyeongan&name={quote(name)}",
                                  body=data, Origin=origin, Cookie=cookie, **{"Content-Type": kind})
        assert status == expected, (status, body)
        return json.loads(body)

    def recheck(snapshot, features, reason="새 판본에서 번호가 바뀜", site=origin):
        status, _, body = request("POST", f"/api/admin/sources/{snapshot}/rechecks", body=json.dumps({"features": features, "reason": reason}, ensure_ascii=False).encode(),
                                  Origin=site, Cookie=cookie, **{"Content-Type": "application/json"})
        return status, json.loads(body)

    try:
        stops = registered(query, "bus", STOPS)
        bridges = registered(query, "bridge", CITY_BRIDGES)
        assert len(stops) >= 2 and len(bridges) >= 2, (len(stops), len(bridges))
        # The stop whose number changes: its sign number waits for a field check and it is in an open course.
        target = query(f"""SELECT f.place_id || '|' || f.feature_id || '|' || f.revision || '|' || f.value FROM place_features f
          WHERE f.kind = 'stop_number' AND f.status = 'location_matched' AND f.place_id IN ({','.join(f"'{stop['place']}'" for stop in stops)})
            AND EXISTS (SELECT 1 FROM places pl JOIN place_version_sources link ON link.place_version_id = pl.current_public_version_id
              JOIN place_sources source USING (source_id) WHERE pl.place_id = f.place_id AND source.external_id = 'bus/' || f.value
                AND source.url LIKE '%/data/{STOPS}/%')
            AND EXISTS (SELECT 1 FROM course_runs r JOIN course_slots s USING (run_id) JOIN quest_definitions d USING (definition_id)
              WHERE r.paused_at IS NULL AND d.place_id = f.place_id)
          ORDER BY f.place_id LIMIT 1""")
        place, feature, revision, number = target.split("|")
        stop = next(entry for entry in stops if entry["place"] == place)
        assert stop["record"] == "bus/" + number, (stop, number)
        changed = str(99000 + int(number) % 1000)
        renumbered = [dict(entry, record="bus/" + changed) if entry["place"] == place else entry for entry in stops]

        # Without the place administrator role the file is refused; with it, the old edition in CP949 as the national list comes.
        first_file = stop_file(stops, "2026-11-09", 110, "cp949")
        assert upload(first_file, STOPS, "stops old", "bus-stops-41610-20261109.csv", "text/csv", 403)["code"] == "SOURCE_OPERATOR_REQUIRED"
        query(f"INSERT INTO account_roles VALUES ('{player}', 'place_admin')")
        old = upload(first_file, STOPS, "stops old", "bus-stops-41610-20261109.csv", "text/csv")["snapshotId"]
        stored = json.loads(query(f"""SELECT json_build_object('excluded', excluded, 'date', data_date, 'parser', parser_version, 'candidates',
          (SELECT count(*) FROM place_candidates WHERE snapshot_id = '{old}')) FROM source_snapshots WHERE snapshot_id = '{old}'"""))
        assert stored == {"excluded": {"광주시 밖": 1, "번호 없음": 1, "뺄 시설": 1, "좌표 없음": 1}, "date": "2026-11-09", "parser": "stops-csv-v1",
                          "candidates": len(stops) + 110}, stored
        assert query(f"SELECT name || '|' || kind || '|' || array_to_string(labels, ',') FROM place_candidates WHERE snapshot_id = '{old}' AND record = '{stop['record']}'") == \
            f"{stop['name']}|버스정류장|{number}번 승차장"
        # The first edition is the one the features were read from: nothing is missing and no feature is touched.
        html = page("/admin/sources/" + old)[1]
        assert "장소 특징에 미치는 영향" not in html and "직전 판본과 비교" not in html, html[html.find("장소 특징에 미치는"):][:2000]
        # A hundred candidates at a time with the total, and a name search.
        total = len(stops) + 110
        assert f"장소 후보 {total}곳" in html and "1–100번째" in html and "다음 후보" in html, html[-1500:]
        after = query(f"SELECT row_no FROM place_candidates WHERE snapshot_id = '{old}' ORDER BY row_no OFFSET 99 LIMIT 1")
        second_page = page(f"/admin/sources/{old}?after={after}")[1]
        assert f"101–{total}번째" in second_page and "처음부터" in second_page and "다음 후보" not in second_page
        assert "‘시험 정류장 10’ 후보" in page(f"/admin/sources/{old}?q={quote('시험 정류장 10')}")[1]

        # The new edition in UTF-8: one stop number changed. The registered stop is a public place that is gone from the file.
        new = upload(stop_file(renumbered, "2026-12-01", 110, "utf-8-sig"), STOPS, "stops new", "bus-stops-41610-20261201.csv", "text/csv")["snapshotId"]
        assert query(f"SELECT previous_snapshot_id FROM source_snapshots WHERE snapshot_id = '{new}'") == old
        html = page("/admin/sources/" + new)[1]
        # The stop is gone under its old number and back under a new one at the same place: offered to pause as changed, not chosen.
        assert "추가 1 · 없어짐 1 · 바뀜 0" in html and f"같은 자리의 새 원본 번호 bus/{changed}" in html and "이 판본에 없습니다" not in html, html[-3000:]
        assert "공개 장소에 미치는 영향" in html and f"<strong>{stop['name']}</strong> · 바뀜" in html, html[-3000:]
        assert f"번호 {number} → {changed}" in html and "장소 특징에 미치는 영향 1개" in html and "이 값을 미션에 쓰는 열린 코스" in html, html[-3000:]
        assert "고른 특징 현장 확인 전으로 돌리기" in html
        courses = query(f"""SELECT string_agg(DISTINCT coalesce(draft.title, program.name), ',') FROM course_runs r JOIN programs program USING (program_id)
          LEFT JOIN quest_course_drafts draft ON draft.published_run_id = r.run_id JOIN course_slots s USING (run_id) JOIN quest_definitions d USING (definition_id)
          JOIN place_entrance_versions e ON e.place_version_id = d.place_version_id AND e.entrance_id = d.entrance_id
          WHERE r.paused_at IS NULL AND d.place_id = '{place}' AND e.label LIKE '{number}번%'""")
        assert courses and all(course in html for course in courses.split(",")), (courses, html[-3000:])
        assert "원본 번호가 없습니다" in page("/admin/places/" + place)[1]
        assert query(f"SELECT status FROM places WHERE place_id = '{place}'") == "active"  # nothing is taken down by itself

        # Confirmed on site before the new edition came: the check is what the recheck takes back.
        status, confirmed = check_feature(request, query, origin, cookie, place, feature, revision, note="표지판 번호를 봄")
        assert status == 200 and confirmed["outcome"] == "confirmed", confirmed
        revision = query(f"SELECT revision FROM place_features WHERE feature_id = '{feature}'")
        chosen = [{"featureId": feature, "revision": int(revision)}]

        # Refusals: another site, no reason or no feature, a feature this file did not change, a revision that moved on. Nothing changes.
        rows = lambda: query(f"SELECT count(*) FROM place_feature_rechecks WHERE feature_id = '{feature}'")
        assert recheck(new, chosen, site="http://outside.invalid")[0] == 403
        assert recheck(new, chosen, reason=" ") == (400, {"code": "INVALID_RECHECK"})
        assert recheck(new, []) == (400, {"code": "INVALID_RECHECK"})
        stranger = query(f"SELECT feature_id FROM place_features WHERE feature_id <> '{feature}' ORDER BY feature_id LIMIT 1")
        assert recheck(new, [*chosen, {"featureId": stranger, "revision": 1}]) == (409, {"code": "STALE_FEATURE", "features": [stranger]})
        assert recheck(new, [{"featureId": feature, "revision": int(revision) - 1}]) == (409, {"code": "STALE_FEATURE", "features": [feature]})
        assert recheck(old, chosen) == (409, {"code": "STALE_FEATURE", "features": [feature]})  # the first edition changed nothing
        assert rows() == "0" and query(f"SELECT status FROM place_features WHERE feature_id = '{feature}'") == "field_check"

        # Put back: the feature waits for a field check again, the recheck keeps the snapshot, the change, the status before and who.
        assert recheck(new, chosen) == (200, {"features": [{"featureId": feature, "outcome": "reset"}]})
        assert query(f"""SELECT f.status || '|' || (f.checked_at IS NULL) || '|' || f.revision || '|' || r.change || '|' || r.previous_status || '|' || r.decided_by || '|' || r.reason
          FROM place_features f JOIN place_feature_rechecks r USING (feature_id) WHERE f.feature_id = '{feature}' AND r.snapshot_id = '{new}'""") == \
            f"unverified|true|{int(revision) + 1}|번호 {number} → {changed}|field_check|{player}|새 판본에서 번호가 바뀜"
        # Sent again after a lost answer: the same request gives the same answer and writes nothing.
        assert recheck(new, chosen) == (200, {"features": [{"featureId": feature, "outcome": "unchanged"}]}) and rows() == "1"
        html = page("/admin/sources/" + new)[1]
        assert "현장 확인 전으로 돌림 · " in html and "고른 특징 현장 확인 전으로 돌리기" not in html, html[-2000:]

        # The field check list asks again and says what the new file changed; the rule candidates leave the number out again.
        course = query(f"""SELECT r.run_id FROM course_runs r JOIN course_slots s USING (run_id) JOIN quest_definitions d USING (definition_id)
          WHERE r.paused_at IS NULL AND d.place_id = '{place}' ORDER BY r.run_id LIMIT 1""")
        board = page("/admin/places/checks/" + course)[1]
        asked = board.index(f"정류장 표지판의 번호가 {number}인가?")
        assert board.index(f"새 판본 2026-12-01: 번호 {number} → {changed}", asked) < board.index("사진 찍고 확인하기", asked), board[asked:asked + 1500]
        query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_editor')")
        program, draft = fixture_id("edition program"), str(uuid.uuid4())
        query(f"INSERT INTO programs (program_id) VALUES ('{program}') ON CONFLICT DO NOTHING")
        status, _, body = request("POST", "/api/admin/quest-drafts", body=json.dumps({"id": draft, "title": "새 판본 코스", "programId": program, "areaCode": "gyeongan"}),
                                  Origin=origin, Cookie=cookie, **{"Content-Type": "application/json"})
        assert status == 201, body
        status, _, body = request("POST", f"/api/admin/quest-drafts/{draft}/candidates", body=json.dumps({"placeIds": [place], "seed": "2026-12-06"}),
                                  Origin=origin, Cookie=cookie, **{"Content-Type": "application/json"})
        offered = json.loads(body)["places"][0]
        assert status == 200 and "sign/number" not in [row["templateId"] for row in offered["candidates"]], offered
        assert [(row["templateId"], row["reason"]) for row in offered["unchecked"] if row["templateId"] == "sign/number"] == [("sign/number", "현장 확인 전")], offered

        # A city bridge file twice: one bridge renumbered (its outline is where it was) and one bridge drawn 30 m north.
        streams = query(f"""SELECT string_agg(f.place_id || ':' || f.feature_id || ':' || f.value, ',' ORDER BY f.place_id) FROM place_features f
          WHERE f.kind = 'stream' AND f.status NOT IN ('mismatch', 'absent') AND f.place_id IN ({','.join(f"'{bridge['place']}'" for bridge in bridges)})""")
        stream = {entry.split(":")[0]: entry.split(":")[2] for entry in streams.split(",")}
        moved_bridge, kept_bridge = [bridge for bridge in bridges if bridge["place"] in stream][:2]
        record = lambda bridge, north_m=0.0, number=None: ({"FTR_IDN": number or bridge["record"][7:], "BRG_NAM": bridge["name"], "ABR_DES": "경안동",
                                                           "UBD_WID": "0"}, [outline(bridge["latitude"], bridge["longitude"], north_m)])
        upload(shapefile_zip("RDL_BRDG_AS", BRIDGE_FIELDS, [record(bridge) for bridge in bridges]), CITY_BRIDGES, "bridges old", "15120675.bin", "application/zip")
        renamed = str(int(kept_bridge["record"][7:]) + 90000000)
        bridge_new = upload(shapefile_zip("RDL_BRDG_AS", BRIDGE_FIELDS, [
            record(bridge, 30 if bridge is moved_bridge else 0, renamed if bridge is kept_bridge else None) for bridge in bridges]),
            CITY_BRIDGES, "bridges new", "15120675-20261201.bin", "application/zip")["snapshotId"]
        html = page("/admin/sources/" + bridge_new)[1]
        assert f"원본 번호 {kept_bridge['record']} → bridge/{renamed}" in html and "위치 3" in html and "m 이동" in html, html[-3000:]
        assert f"같은 자리의 새 원본 번호 bridge/{renamed}" in html and "좌표 3" in html, html[-3000:]
        assert f"옆을 흐르는 하천 {stream[moved_bridge['place']]}" in html and "장소 특징에 미치는 영향 2개" in html, html[-3000:]

        # A park's facility the new standard file no longer lists, from the source pipeline check's files.
        second = query("""SELECT snapshot_id FROM source_snapshots WHERE area_code = 'test' AND dataset = '15012890'
          AND previous_snapshot_id IS NOT NULL ORDER BY received_at LIMIT 1""")
        assert "시설 목록에서 정자 빠짐" in page("/admin/sources/" + second)[1]

        # The super administrator's audit list, and the web login writes rechecks only through the function.
        query(f"INSERT INTO account_roles VALUES ('{player}', 'super_admin')")
        audit = query(f"""SELECT detail || ' ' || reason FROM list_operator_audit('{player}', 'feature', NULL, NULL, NULL, NULL, NULL, NULL, 50)
          WHERE row_key LIKE 'recheck:%' AND target_id = '{place}'""")
        assert audit == f"recheck field_check 번호 {number} → {changed} · 새 판본에서 번호가 바뀜", audit
        assert "현장 확인 전으로 돌림 · 이전 상태 현장 확인" in page("/admin/audit?kind=feature")[1]
        for statement in ("INSERT INTO place_feature_rechecks SELECT * FROM place_feature_rechecks LIMIT 0", "DELETE FROM place_feature_rechecks"):
            denied = subprocess.run([*psql, "-U", web_role, "-c", statement], env=pg_env, text=True, capture_output=True)
            assert denied.returncode != 0 and "permission denied" in denied.stderr, (statement, denied.stderr)
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}'")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print(f"원천 새 판본: 정류장 {len(stops)}곳에 시험 정류장 110곳을 더한 CP949 파일과 번호 하나({number} → {changed})를 바꾼 UTF-8 파일, "
          f"교량 {len(bridges)}곳 파일과 번호 하나·위치 30m를 바꾼 파일. 판본 화면이 공개 장소와 특징(번호 바뀜·원본 번호 바뀜·위치 이동·시설 빠짐), "
          "그 값을 쓰는 열린 코스를 보여 주고, 다른 출처·사유 없음·바뀌지 않은 특징·지난 판본 거절, 현장 확인한 번호를 현장 확인 전으로 돌림과 "
          "같은 요청 재전송, 현장 확인 할 일의 새 판본 줄, 규칙 후보 제외, 후보 100곳씩 넘기기, 최고관리자 기록을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
