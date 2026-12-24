"""Place publication scenarios exercised by the loopback Next.js test."""
from concurrent.futures import ThreadPoolExecutor
import json


def check_places(request, query, origin, cookie, fixture_id, issue):
    reports = "/api/place-submissions"
    admin = "/api/admin/place-submissions"
    details = {
        "name": "시험 상점",
        "kind": "shop",
        "areaCode": "test",
        "address": "시험 주소",
        "source": {"provider": "합성 표본", "reuseScope": "로컬 시험"},
        "entrances": [{"label": "정문", "latitude": 37.40, "longitude": 127.26}],
        "items": [{"name": "물", "unit": "1병", "priceKrw": 1200,
                   "observedAt": "2026-12-01T10:00:00Z", "validUntil": "2099-12-02T10:00:00Z"}],
    }
    proposal = {"operation": "create", "details": details}

    def post(path, key, value, session=cookie):
        headers = {"Content-Type": "application/json", "Idempotency-Key": key, "Origin": origin}
        if session:
            headers["Cookie"] = session
        status, _, body = request("POST", path, json.dumps(value), **headers)
        return status, json.loads(body)

    def get(path, session=cookie):
        status, _, body = request("GET", path, **({"Cookie": session} if session else {}))
        return status, json.loads(body)

    def review(report_id, key, decision="published", reason="입구와 상품을 확인함"):
        return post(f"{admin}/{report_id}/review", key, {"decision": decision, "reason": reason})

    assert post(reports, "anon", proposal, None)[0] == 401
    assert post(reports, "invalid", {"operation": "create", "details": {}})[0] == 400
    assert post(reports, "direct", {**proposal, "publishReason": "직접 확인"})[0] == 403
    assert get(admin)[0] == 403
    status, submitted = post(reports, "report", proposal)
    assert status == 201, submitted
    report = submitted["submissionId"]
    assert post(reports, "report", proposal) == (200, submitted)
    assert post(reports, "report", {**proposal, "details": {**details, "name": "변경"}})[0] == 409
    assert get(reports + "/" + report)[1]["state"] == "submitted"
    assert review(report, "review")[0] == 403
    other = query("""
        SELECT submission_id FROM submit_place(md5('visitor')::uuid, 'other', NULL, NULL,
          '{"operation":"create"}'::jsonb, NULL);
    """)
    assert get(reports + "/" + other)[0] == 404
    assert query("SELECT count(*) FROM places") == "2"
    assert request("GET", "/admin/places", Cookie=cookie)[0] == 404
    assert "검수 대기" in request("GET", "/places/report", Cookie=cookie)[2]

    query("INSERT INTO account_roles VALUES (md5('player')::uuid, 'place_admin')")
    assert {entry["submissionId"] for entry in get(admin)[1]} == {report, other}
    assert get(reports + "/" + other)[0] == 200
    assert review(other, "reject", "rejected")[0] == 201
    assert review(report, "revision", "revision_requested")[0] == 201
    assert review(report, "revision", "revision_requested")[0] == 200
    assert review(report, "revision", "rejected")[0] == 409

    status, corrected = post(reports, "corrected", proposal)
    assert status == 201, corrected
    assert review(corrected["submissionId"], "publish")[0] == 201
    published = get(reports + "/" + corrected["submissionId"])[1]
    place_path = "/api/places/" + published["placeId"]
    status, public = get(place_path, None)
    assert status == 200 and public["versionId"] == published["publishedVersionId"]
    assert public["entrances"][0]["label"] == "정문" and public["items"][0]["priceKrw"] == 1200
    assert public["sources"][0]["id"] == public["items"][0]["sourceId"]
    assert "submittedBy" not in public
    assert fixture_id("player") not in json.dumps(published), "a report names the operator's account"

    for page, text in (("/admin/places", "시험 상점"), ("/admin/places/" + public["placeId"], "장소 수정"),
                       ("/admin/place-submissions/" + report, "보완 요청"), ("/places/report", "고쳐서 다시 제보"),
                       ("/places/report?place=" + public["placeId"], "장소 수정 제보"), ("/admin", "장소 관리")):
        status, _, html = request("GET", page, Cookie=cookie)
        assert status == 200 and text in html, page

    def available(paused, reason="출입 공사", expected=200):
        status, _, body = request("PATCH", "/api/admin/places/" + public["placeId"] + "/availability",
                                  json.dumps({"paused": paused, "reason": reason}), Cookie=cookie, Origin=origin,
                                  **{"Content-Type": "application/json"})
        assert status == expected, body

    # Everyone reads a public place from one shared copy, and each change empties it, so the next request already sees the change.
    # [공개 코스 자료](../INFRASTRUCTURE-MIGRATION-CANON.md#공개-코스-자료)
    assert get(place_path, None)[0] == 200
    available(True, " ", 400)
    assert get(place_path, None)[0] == 200
    available(True)
    available(True)
    assert get(place_path, None)[0] == 404
    assert "새 발급 중지" in request("GET", "/admin/places", Cookie=cookie)[2]
    available(False)
    assert get(place_path, None)[0] == 200
    assert query("SELECT string_agg(paused::text, ',' ORDER BY changed_at) FROM place_availability_audit") == "true,false"

    direct = {**proposal, "publishReason": "직접 확인"}
    with ThreadPoolExecutor(2) as pool:
        direct_results = list(pool.map(lambda _: post(reports, "direct", direct), range(2)))
    assert sorted(status for status, _ in direct_results) == [200, 201], direct_results
    assert direct_results[0][1] == direct_results[1][1]
    assert get(reports + "/" + direct_results[0][1]["submissionId"])[1]["state"] == "published"

    update_details = {
        **details,
        "entrances": [{**details["entrances"][0], "id": public["entrances"][0]["id"]}],
        "items": [{**details["items"][0], "id": public["items"][0]["id"], "priceKrw": 1400}],
    }
    update = {"operation": "update", "placeId": public["placeId"], "baseVersionId": public["versionId"],
              "details": update_details}
    reports_to_review = []
    for key in ("update-a", "update-b"):
        status, result = post(reports, key, update)
        assert status == 201, result
        reports_to_review.append(result["submissionId"])
    with ThreadPoolExecutor(2) as pool:
        reviewed = list(pool.map(lambda id: review(id, "publish-update"), reports_to_review))
    assert sorted(status for status, _ in reviewed) == [201, 409], reviewed
    assert (409, {"code": "STALE_PLACE_VERSION"}) in reviewed
    current = get(place_path, None)[1]
    assert current["versionNo"] == 2 and current["items"][0]["priceKrw"] == 1400
    assert current["items"][0]["id"] == public["items"][0]["id"]
    assert query("SELECT count(*) FROM place_observations WHERE value_krw = 1200") == "2"

    park = fixture_id("park")
    assert get("/api/places/" + park, None)[0] == 200
    closure = {"operation": "close", "placeId": park, "baseVersionId": fixture_id("park v1"),
               "publishReason": "폐점 확인"}
    assert post(reports, "close-park", closure)[0] == 201
    assert get("/api/places/" + park, None)[0] == 404
    # The second season uses the same place, with no prior issue to suppress the result.
    status, _, body = request("GET", f'/api/runs/{fixture_id("later season")}/quests', Cookie=cookie)
    assert status == 200 and json.loads(body)["outcome"] == "no_candidate"
    assert query(f"""
        SELECT definition.place_version_id FROM quest_issues issue
        JOIN quest_definitions definition USING (definition_id) WHERE issue.issue_id = '{issue}'
    """) == fixture_id("park v1")
    print("장소 HTTP 검사 통과. 제보·반려·보완·직접 공개·동시 수정·공개 조회·폐점·이전 발급 참조를 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
